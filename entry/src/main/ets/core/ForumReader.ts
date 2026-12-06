import { asObject, decodeMessage, applyMessageContent, decodeFile } from './Models';
import type { MessageSummary, TdObject } from './Models';
import { TdClient } from './TdClient';
import { ChatStore } from './ChatStore';
import { displayUserText } from './UserIdentity';
import { PollCache } from './PollModels';
import { isScheduledMessage } from './MessageSchedule';

export interface ForumSnapshot {
  scope: number; chatId: number; topicId: number; focusId: number; name: string; closed: boolean; hidden: boolean;
  busy: boolean; loaded: boolean; exhausted: boolean; limited: boolean; stale: boolean; messages: MessageSummary[]; error: string;
}
export function emptyForum(scope: number = 0): ForumSnapshot { return { scope, chatId: 0, topicId: 0, focusId: 0, name: '', closed: false, hidden: false, busy: false, loaded: false, exhausted: false, limited: false, stale: false, messages: [], error: '' }; }
export class ForumReader {
  private polls: PollCache = new PollCache();
  private client: TdClient;
  private store: ChatStore;
  private allowed: () => boolean;
  private state: ForumSnapshot = emptyForum();
  private stopped: boolean = false;
  private revision: number = 0;
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  constructor(client: TdClient, store: ChatStore, allowed: () => boolean) {
    this.client = client; this.store = store; this.allowed = allowed;
    this.polls = store.polls;
    this.unsubscribe = client.subscribe(update => {
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') { this.polls.clear(); this.close(this.state.scope); return; }
      if (update['@type'] === 'updatePoll') { const poll = this.polls.receive(update.poll); if (poll && this.state.messages.some(message => message.poll?.id === poll.id)) this.changed(); return; }
      if (!this.state.chatId) return;
      if (update['@type'] === 'updateMessageContentOpened' && update.chat_id === this.state.chatId) {
        const message = this.state.messages.find(item => item.id === update.message_id);
        if (message?.media?.kind === 'voice') { ++this.revision; message.media.listened = true; this.changed(); }
        return;
      }
      if (update['@type'] === 'updateFile') {
        const file = decodeFile(update.file); let affected = false;
        this.state.messages.forEach(message => { if (message.media?.file.id === file.id && file.id > 0) { message.media.file = { ...file }; affected = true; } });
        if (affected) this.changed();
      } else if (update['@type'] === 'updateMessageSendSucceeded' || update['@type'] === 'updateMessageSendFailed') {
        const raw = asObject(update.message), topic = asObject(raw.topic_id);
        if (isScheduledMessage(raw)) return;
        if (raw['@type'] !== 'message' || raw.chat_id !== this.state.chatId || topic['@type'] !== 'messageTopicForum' || topic.forum_topic_id !== this.state.topicId) return;
        const index = this.state.messages.findIndex(message => message.id === update.old_message_id);
        if (index >= 0) {
          const next = decodeMessage(raw); if (!Number.isSafeInteger(next.id) || next.id <= 0) return;
          const previous = this.state.messages[index];
          if (next.media && previous.media?.file.id === next.media.file.id && previous.media.file.uploadCompleted === true && next.media.file.uploadCompleted !== true) next.media.file = { ...previous.media.file };
          next.senderName = this.state.messages[index].senderName;
          this.state.messages = this.state.messages.filter(message => message.id !== update.old_message_id && message.id !== next.id).concat([next]).sort((a, b) => a.id - b.id);
          if (this.state.focusId === update.old_message_id) this.state.focusId = next.id;
          ++this.revision; this.changed();
        }
      } else if (update['@type'] === 'updateForumTopicInfo') {
        const info = asObject(update.info); if (info.chat_id === this.state.chatId && info.forum_topic_id === this.state.topicId) { ++this.revision; this.state.name = displayUserText(info.name); this.state.closed = info.is_closed === true; this.state.hidden = info.is_hidden === true; this.changed(); }
      } else if (update.chat_id === this.state.chatId) {
        if (update['@type'] === 'updateDeleteMessages' && Array.isArray(update.message_ids)) { ++this.revision; this.state.messages = this.state.messages.filter(m => !(update.message_ids as unknown[]).includes(m.id)); if (!this.state.messages.some(m => m.id === this.state.focusId)) this.state.focusId = 0; this.changed(); }
        if (update['@type'] === 'updateMessageContent') { ++this.revision; const message = this.state.messages.find(m => m.id === update.message_id); if (message) { applyMessageContent(message, update.new_content); this.changed(); } }
      } else if (update['@type'] === 'updateNewMessage') {
        const message = asObject(update.message), topic = asObject(message.topic_id);
        if (isScheduledMessage(message)) return;
        if (message.chat_id === this.state.chatId && topic['@type'] === 'messageTopicForum' && topic.forum_topic_id === this.state.topicId) { ++this.revision; this.state.stale = true; this.changed(); }
      }
    });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): ForumSnapshot { const state = JSON.parse(JSON.stringify(this.state)) as ForumSnapshot; state.messages = state.messages.map(message => this.polls.message(message)); return state; }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  close(scope: number): void { if (scope === this.state.scope) { this.state = emptyForum(scope + 1); this.changed(); } }
  stop(): void { this.close(this.state.scope); this.stopped = true; this.unsubscribe(); this.polls.clear(); this.listeners.clear(); }
  private guard(scope: number, revision: number): void { if (this.stopped || !this.allowed() || this.state.scope !== scope || revision !== this.revision) throw new Error('话题已变化，请刷新'); }
  private async page(scope: number, from: number, centered: boolean): Promise<MessageSummary[]> {
    const revision = this.revision, chatId = this.state.chatId, topicId = this.state.topicId;
    const raw = await this.client.request('getForumTopicHistory', { chat_id: chatId, forum_topic_id: topicId, from_message_id: from, offset: centered ? -15 : 0, limit: 30 }); this.guard(scope, revision);
    if (raw['@type'] !== 'messages' || !Array.isArray(raw.messages) || raw.messages.length > 100) throw new Error('话题历史不可用');
    const rows = new Map<number, MessageSummary>();
    for (const value of raw.messages) {
      const item = asObject(value), topic = asObject(item.topic_id);
      if (isScheduledMessage(item)) throw new Error('定时消息不能混入普通话题历史');
      if (item['@type'] !== 'message' || item.chat_id !== chatId || typeof item.id !== 'number' || !Number.isSafeInteger(item.id) || item.id <= 0 || topic['@type'] !== 'messageTopicForum' || topic.forum_topic_id !== topicId) throw new Error('话题消息来源不匹配');
      const message = decodeMessage(item); message.senderName = message.senderKind === 'user' ? this.store.getUser(message.senderId || 0)?.name || '聊天成员' : '频道发送者'; rows.set(message.id, message);
    }
    return Array.from(rows.values()).sort((a, b) => a.id - b.id);
  }
  async open(chatId: number, topicId: number, focusId: number = 0): Promise<void> {
    if (this.stopped || !this.allowed() || !Number.isSafeInteger(chatId) || chatId === 0 || !Number.isInteger(topicId) || topicId <= 0 || topicId > 2147483647 || !Number.isSafeInteger(focusId) || focusId < 0) throw new Error('话题目标无效');
    const scope = this.state.scope + 1, revision = this.revision;
    this.state = { ...emptyForum(scope), chatId, topicId, focusId, busy: true }; this.changed();
    try {
      const raw = await this.client.request('getForumTopic', { chat_id: chatId, forum_topic_id: topicId }); this.guard(scope, revision);
      const info = asObject(raw.info);
      if (raw['@type'] !== 'forumTopic' || info['@type'] !== 'forumTopicInfo' || info.chat_id !== chatId || info.forum_topic_id !== topicId) throw new Error('话题资料不可用');
      const messages = await this.page(scope, focusId, !!focusId); this.guard(scope, revision);
      if (focusId && !messages.some(m => m.id === focusId)) throw new Error('链接消息已经不可用');
      this.state = { ...this.state, name: displayUserText(info.name), closed: info.is_closed === true, hidden: info.is_hidden === true, loaded: true, messages, exhausted: messages.length === 0 };
    } catch (_) { if (!this.stopped && scope === this.state.scope) this.state.error = '无法读取该话题，可能已变化或无访问权限，请刷新'; }
    finally { if (!this.stopped && scope === this.state.scope) { this.state.busy = false; this.changed(); } }
  }
  async more(scope: number): Promise<void> {
    if (this.stopped || !this.allowed() || scope !== this.state.scope || this.state.busy || !this.state.loaded || this.state.exhausted || this.state.limited) return;
    const revision = this.revision, from = this.state.messages[0]?.id || 0; this.state.busy = true; this.state.error = ''; this.changed();
    try {
      const page = await this.page(scope, from, false); this.guard(scope, revision);
      const merged = new Map(this.state.messages.map(m => [m.id, m])); page.forEach(m => merged.set(m.id, m));
      this.state.messages = Array.from(merged.values()).sort((a, b) => a.id - b.id).slice(0, 120);
      this.state.exhausted = !page.length || page[0].id >= from; this.state.limited = this.state.messages.length >= 120;
      if (!this.state.messages.some(m => m.id === this.state.focusId)) this.state.focusId = 0;
    } catch (_) { if (!this.stopped && scope === this.state.scope) this.state.error = '较早消息未能读取，请刷新话题'; }
    finally { if (!this.stopped && scope === this.state.scope) { this.state.busy = false; this.changed(); } }
  }
}
