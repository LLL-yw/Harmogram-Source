import { asObject, decodeMessage } from './Models';
import type { MessageSummary, TdObject } from './Models';
import { isScheduledMessage } from './MessageSchedule';
import { TdClient } from './TdClient';
import { ChatStore } from './ChatStore';
import { SocialService } from './SocialService';
import { MessageSender } from './MessageSender';

export interface CommentsSnapshot {
  scope: number; channelId: number; postId: number; chatId: number; threadId: number;
  busy: boolean; loaded: boolean; stale: boolean; exhausted: boolean; canSend: boolean;
  messages: MessageSummary[]; text: string; error: string; notice: string;
}
export function emptyComments(scope: number = 0): CommentsSnapshot {
  return { scope, channelId: 0, postId: 0, chatId: 0, threadId: 0, busy: false, loaded: false, stale: false,
    exhausted: false, canSend: false, messages: [], text: '', error: '', notice: '' };
}
function positive(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0; }

export class ChannelComments {
  private state = emptyComments();
  private client: TdClient;
  private store: ChatStore;
  private social: SocialService;
  private sender: MessageSender;
  private allowed: () => boolean;
  private owner = 0;
  private generation = 0;
  private version = 0;
  private closed = false;
  private flight?: Promise<void>;
  private drafts = new Map<string, string>();
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  constructor(client: TdClient, store: ChatStore, social: SocialService, sender: MessageSender, allowed: () => boolean) {
    this.client = client; this.store = store; this.social = social; this.sender = sender; this.allowed = allowed;
    this.unsubscribe = client.subscribe(update => {
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') {
        this.drafts.clear(); this.owner = 0; this.close(); return;
      }
      if (update['@type'] === 'updateConnectionState' && asObject(update.state)['@type'] !== 'connectionStateReady') { this.close(); return; }
      if (!this.state.channelId) return;
      const message = asObject(update.message), topic = asObject(message.topic_id);
      const newComment = ['updateNewMessage', 'updateMessageSendSucceeded', 'updateMessageSendFailed'].includes(update['@type']) &&
        message.chat_id === this.state.chatId && topic['@type'] === 'messageTopicThread' && topic.message_thread_id === this.state.threadId;
      const sourceChanged = update.chat_id === this.state.channelId && (update['@type'] === 'updateMessageContent' && update.message_id === this.state.postId ||
        update['@type'] === 'updateDeleteMessages' && Array.isArray(update.message_ids) && update.message_ids.includes(this.state.postId));
      const relevant = [this.state.channelId, this.state.chatId];
      const accessChanged = ['updateSupergroup', 'updateSupergroupFullInfo'].includes(update['@type']) ? relevant.some(id => {
        const peer = this.store.getChat(id)?.peerId;
        return !!peer && (update.supergroup_id === peer || asObject(update.supergroup).id === peer);
      }) : ['updateChatPermissions', 'updateChatHasProtectedContent'].includes(update['@type']) && relevant.includes(Number(update.chat_id));
      if (newComment || sourceChanged || accessChanged || update.chat_id === this.state.chatId && ['updateMessageContent', 'updateDeleteMessages'].includes(update['@type'])) {
        ++this.version; this.state.stale = true; this.state.canSend = false;
        if (sourceChanged || accessChanged || update['@type'] === 'updateDeleteMessages' || update['@type'] === 'updateMessageContent') this.state.messages = [];
        this.changed();
      }
    });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  snapshot(): CommentsSnapshot { return JSON.parse(JSON.stringify(this.state)) as CommentsSnapshot; }
  hasDrafts(): boolean { return this.drafts.size > 0; }
  private key(): string { return `${this.owner}:${this.state.channelId}:${this.state.postId}`; }
  private guard(scope: number): void {
    if (this.closed || !this.allowed() || scope !== this.state.scope || !this.generation || this.generation !== this.client.connectionGeneration) throw new Error('评论查看已结束');
  }
  private async account(scope: number): Promise<void> {
    const user = await this.client.request('getMe'); this.guard(scope);
    if (user['@type'] !== 'user' || !positive(user.id) || this.owner && this.owner !== user.id) throw new Error('账号已变化');
    this.owner = user.id;
  }
  private async source(scope: number): Promise<{ chatId: number; threadId: number }> {
    await this.account(scope);
    const channel = await this.social.chat(this.state.channelId); this.guard(scope);
    if (channel.kind !== 'channel') throw new Error('请选择频道帖子');
    const original = await this.client.request('getMessage', { chat_id: this.state.channelId, message_id: this.state.postId }); this.guard(scope);
    if (original['@type'] !== 'message' || original.chat_id !== this.state.channelId || original.id !== this.state.postId || isScheduledMessage(original)) throw new Error('帖子来源已变化');
    const properties = await this.client.request('getMessageProperties', { chat_id: this.state.channelId, message_id: this.state.postId }); this.guard(scope);
    if (properties['@type'] !== 'messageProperties' || properties.can_get_message_thread !== true) throw new Error('此帖子尚未开放评论');
    const thread = await this.client.request('getMessageThread', { chat_id: this.state.channelId, message_id: this.state.postId }); this.guard(scope);
    if (thread['@type'] !== 'messageThreadInfo' || typeof thread.chat_id !== 'number' || !Number.isSafeInteger(thread.chat_id) ||
      thread.chat_id === 0 || !positive(thread.message_thread_id)) throw new Error('评论串信息无效');
    const group = await this.social.group(thread.chat_id); this.guard(scope);
    if (group.kind !== 'supergroup' || group.isForum || this.store.getGroup(thread.chat_id).linked_chat_id !== this.state.channelId) throw new Error('评论讨论组已变化');
    await this.account(scope);
    if (this.state.chatId && (thread.chat_id !== this.state.chatId || thread.message_thread_id !== this.state.threadId)) throw new Error('帖子的评论来源已变化');
    return { chatId: thread.chat_id, threadId: thread.message_thread_id };
  }
  private run(scope: number, action: () => Promise<void>): Promise<void> {
    this.state.busy = true; this.state.error = ''; this.state.notice = '';
    const job = action().catch(error => {
      if (scope === this.state.scope) {
        this.state.error = error instanceof Error ? error.message : '评论操作未完成'; this.state.canSend = false;
        this.state.loaded = false; this.state.stale = true; this.state.messages = [];
      }
      throw new Error('评论操作未完成，请刷新后核对');
    }).finally(() => { if (this.flight === job) { this.flight = undefined; this.state.busy = false; this.changed(); } });
    this.flight = job; this.changed(); return job;
  }
  open(channelId: number, postId: number): Promise<void> {
    if (!Number.isSafeInteger(channelId) || !channelId || !positive(postId) || this.closed || !this.allowed()) return Promise.reject(new Error('频道帖子不可用'));
    const scope = this.state.scope + 1;
    this.state = { ...emptyComments(scope), channelId, postId };
    this.generation = this.client.connectionGeneration;
    return this.run(scope, async () => {
      const source = await this.source(scope); this.guard(scope);
      this.state.chatId = source.chatId; this.state.threadId = source.threadId;
      this.state.text = this.drafts.get(this.key()) || '';
      await this.history(scope, 0);
    });
  }
  private async history(scope: number, from: number): Promise<void> {
    const version = this.version;
    const result = await this.client.request('getMessageThreadHistory', { chat_id: this.state.chatId, message_id: this.state.threadId,
      from_message_id: from, offset: 0, limit: 30 }); this.guard(scope);
    if (version !== this.version) throw new Error('评论已更新，请刷新后查看');
    if (result['@type'] !== 'messages' || !Array.isArray(result.messages) || result.messages.length > 30) throw new Error('评论列表格式无效');
    const rows: MessageSummary[] = [], ids = new Set<number>();
    for (const value of result.messages as unknown[]) {
      const raw = asObject(value), topic = asObject(raw.topic_id);
      if (raw['@type'] !== 'message' || raw.chat_id !== this.state.chatId || !positive(raw.id) || ids.has(raw.id) || isScheduledMessage(raw) ||
        raw.id !== this.state.threadId && (topic['@type'] !== 'messageTopicThread' || topic.message_thread_id !== this.state.threadId)) throw new Error('评论不属于当前帖子');
      ids.add(raw.id);
      if (from && raw.id >= from) continue;
      const row = decodeMessage(raw);
      row.senderName = row.senderKind === 'chat' ? this.store.getChat(row.senderId || 0)?.title || '会话身份' : this.store.getUser(row.senderId || 0)?.name || '群成员';
      rows.push(row);
    }
    await this.account(scope);
    if (version !== this.version) throw new Error('评论已更新，请刷新后查看');
    this.state.messages = rows.sort((a, b) => a.id - b.id);
    this.state.loaded = true; this.state.stale = false; this.state.exhausted = !rows.length || rows[0].id === this.state.threadId;
    this.state.canSend = this.social.canComment(this.state.chatId);
  }
  refresh(older: boolean = false): Promise<void> {
    if (this.flight || !this.state.chatId) return Promise.reject(new Error('请等待当前评论操作结束'));
    const scope = this.state.scope;
    const from = older ? this.state.messages[0]?.id || 0 : 0;
    return this.run(scope, async () => { await this.source(scope); await this.history(scope, from); });
  }
  changeText(text: string): void {
    if (!this.state.loaded || !this.allowed() || this.closed || text.length > 4096) return;
    this.state.text = text;
    const key = this.key();
    if (text) {
      this.drafts.delete(key); this.drafts.set(key, text);
      if (this.drafts.size > 20) this.drafts.delete(this.drafts.keys().next().value as string);
    } else this.drafts.delete(key);
    this.changed();
  }
  send(): Promise<void> {
    if (this.flight || !this.state.loaded || !this.state.canSend || !this.state.text.trim()) return Promise.reject(new Error('当前评论不可发送'));
    const scope = this.state.scope, key = this.key(), text = this.state.text;
    return this.run(scope, async () => {
      await this.sender.sendThreadText(this.state.chatId, this.state.threadId, text, () => {
        try { this.guard(scope); return true; } catch (_) { return false; }
      }, async () => { await this.source(scope); this.guard(scope); });
      if (this.drafts.get(key) === text) this.drafts.delete(key);
      this.guard(scope);
      if (this.state.text === text) this.state.text = '';
      await this.history(scope, 0);
      this.state.notice = '评论已发送';
    });
  }
  close(scope?: number): void {
    if (scope !== undefined && scope !== this.state.scope) return;
    this.state = emptyComments(this.state.scope + 1); ++this.version; this.changed();
  }
  stop(): void { this.closed = true; this.close(); this.drafts.clear(); this.unsubscribe(); this.listeners.clear(); }
}
