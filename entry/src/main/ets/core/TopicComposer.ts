import { asObject } from './Models';
import type { MessageSummary } from './Models';
import { TdClient, TdError } from './TdClient';
import { ChatStore } from './ChatStore';
import { isForumChat } from './ForumTopics';
import { validateText } from './MessageActions';
import { verifyTopicReply, TopicReplyUnavailable } from './TopicReply';
import type { TopicReplyTarget } from './TopicReply';
import { validateAttachment } from './OutgoingAttachment';
import type { OutgoingAttachment, AttachmentStorage } from './OutgoingAttachment';
export interface TopicTextSender {
  sendTopicText(chatId: number, topicId: number, text: string, isCurrent: () => boolean, replyId?: number): Promise<MessageSummary>;
  sendTopicAttachment?(chatId: number, topicId: number, file: OutgoingAttachment, caption: string, replyId: number, isCurrent: () => boolean): Promise<MessageSummary>;
}
interface TopicDraft { text: string; reply?: TopicReplyTarget; replyInvalid: boolean; attachment?: OutgoingAttachment; busy: boolean; uncertain: boolean; notice: string; error: string; }
export interface TopicComposeSnapshot extends TopicDraft { scope: number; chatId: number; topicId: number; canSend: boolean; }
function emptyDraft(): TopicDraft { return { text: '', replyInvalid: false, busy: false, uncertain: false, notice: '', error: '' }; }
export function emptyTopicCompose(): TopicComposeSnapshot { return { ...emptyDraft(), scope: 0, chatId: 0, topicId: 0, canSend: false }; }
export class TopicComposer {
  hasDrafts(): boolean { return Array.from(this.drafts.values()).some(draft => !!draft.text || !!draft.reply || !!draft.attachment || draft.busy || draft.uncertain); }
  private client: TdClient; private store: ChatStore; private sender: TopicTextSender; private canSend: (chatId: number) => boolean; private allowed: () => boolean;
  private drafts = new Map<string, TopicDraft>(); private scope: number = 0; private chatId: number = 0; private topicId: number = 0;
  private stopped: boolean = false; private generation: number = 0; private revision: number = 0;
  private listeners = new Set<() => void>(); private unsubscribe: () => void; private unstore: () => void;
  private storage: AttachmentStorage | undefined; private mediaAllowed: (chatId: number, kind: string) => boolean;
  constructor(client: TdClient, store: ChatStore, sender: TopicTextSender, canSend: (chatId: number) => boolean, allowed: () => boolean, storage?: AttachmentStorage, mediaAllowed: (chatId: number, kind: string) => boolean = () => false) {
    this.client = client; this.store = store; this.sender = sender; this.canSend = canSend; this.allowed = allowed;
    this.storage = storage; this.mediaAllowed = mediaAllowed;
    this.unsubscribe = client.subscribe(update => {
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') { this.clear(); return; }
      if (update['@type'] === 'updateDeleteMessages' || update['@type'] === 'updateMessageContent') {
        this.drafts.forEach((draft, key) => {
          if (!draft.reply || !key.startsWith(`${update.chat_id}:`)) return;
          const affected = update['@type'] === 'updateDeleteMessages' ? Array.isArray(update.message_ids) && update.message_ids.includes(draft.reply.messageId) : update.message_id === draft.reply.messageId;
          if (affected) { draft.replyInvalid = true; draft.reply = { ...draft.reply, preview: '回复消息已变化，请取消或重新选择', requiresPrivacy: true }; }
        });
      }
      const type = update['@type'], info = asObject(update.info);
      const peerId = this.store.getChat(this.chatId)?.peerId;
      // Read counters, typing and other topics must not cancel an in-flight send.
      // Keep message mutations conservative: reply selection can still be in flight.
      const chatChanged = update.chat_id === this.chatId && [
        'updateChatPermissions', 'updateChatHasProtectedContent', 'updateChatBlockList',
        'updateChatMessageSender', 'updateChatMessageAutoDeleteTime',
        'updateDeleteMessages', 'updateMessageContent'
      ].includes(type);
      const groupChanged = peerId !== undefined && (
        type === 'updateSupergroup' && asObject(update.supergroup).id === peerId ||
        type === 'updateSupergroupFullInfo' && update.supergroup_id === peerId);
      const topicChanged = type === 'updateForumTopicInfo' && info.chat_id === this.chatId && info.forum_topic_id === this.topicId;
      const chatReplaced = type === 'updateNewChat' && asObject(update.chat).id === this.chatId;
      if (this.chatId && (chatChanged || groupChanged || topicChanged || chatReplaced)) { ++this.revision; this.changed(); }
    });
    this.unstore = store.subscribe(() => this.changed());
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  private key(chatId: number = this.chatId, topicId: number = this.topicId): string { return `${chatId}:${topicId}`; }
  snapshot(): TopicComposeSnapshot {
    const draft = this.drafts.get(this.key()) || emptyDraft();
    return { ...draft, reply: draft.reply ? { ...draft.reply } : undefined, attachment: draft.attachment ? { ...draft.attachment } : undefined, scope: this.scope, chatId: this.chatId, topicId: this.topicId,
      canSend: !this.stopped && this.allowed() && isForumChat(this.store, this.chatId) && this.canSend(this.chatId) };
  }
  open(chatId: number, topicId: number): number {
    if (this.stopped || !this.allowed() || !isForumChat(this.store, chatId) || !Number.isInteger(topicId) || topicId <= 0 || topicId > 2147483647) throw new Error('话题不可用');
    const key = this.key(chatId, topicId);
    if (!this.drafts.has(key)) {
      if (this.drafts.size >= 50) { const removable = Array.from(this.drafts).find(([, draft]) => !draft.text && !draft.reply && !draft.attachment && !draft.busy && !draft.uncertain); if (removable) this.drafts.delete(removable[0]); else throw new Error('话题草稿已达上限，请先处理已有草稿'); }
      this.drafts.set(key, emptyDraft());
    }
    this.chatId = chatId; this.topicId = topicId; ++this.scope; this.changed(); return this.scope;
  }
  close(scope: number): void { if (scope === this.scope) { this.chatId = 0; this.topicId = 0; ++this.scope; this.changed(); } }
  setText(scope: number, text: string): void {
    const draft = this.drafts.get(this.key());
    if (this.stopped || scope !== this.scope || !draft || draft.busy || draft.uncertain || text.length > (draft.attachment ? 1024 : 4096)) return;
    if (draft.text === text) return;
    draft.text = text; draft.error = ''; draft.notice = ''; this.changed();
  }
  attach(scope: number, file: OutgoingAttachment): void {
    const draft = this.drafts.get(this.key());
    if (this.stopped || scope !== this.scope || !draft || draft.busy || draft.uncertain || !this.snapshot().canSend || !this.mediaAllowed(this.chatId, file.kind)) throw new Error('当前话题不允许添加此附件');
    validateAttachment(file); if (draft.text.length > 1024) throw new Error('附件说明最长 1024 字，请先缩短文字');
    if (draft.attachment?.id === file.id && draft.attachment.path === file.path) return;
    if (Array.from(this.drafts.values()).some(value => value.attachment?.id === file.id || value.attachment?.path === file.path)) throw new Error('此附件已属于另一个草稿');
    if (!draft.attachment && Array.from(this.drafts.values()).filter(value => !!value.attachment).length >= 6) throw new Error('最多为 6 个话题保留附件，请先移除或发送');
    const previous = draft.attachment; draft.attachment = { ...file }; draft.error = ''; draft.notice = '';
    if (previous) this.storage?.release(previous).catch(() => undefined); this.changed();
  }
  removeAttachment(scope: number): void {
    const draft = this.drafts.get(this.key());
    if (this.stopped || scope !== this.scope || !draft || draft.busy || draft.uncertain) return;
    const file = draft.attachment; draft.attachment = undefined;
    if (file) this.storage?.release(file).catch(() => undefined); this.changed();
  }
  clearReply(scope: number): void {
    const draft = this.drafts.get(this.key());
    if (this.stopped || scope !== this.scope || !draft || draft.busy || draft.uncertain) return;
    draft.reply = undefined; draft.replyInvalid = false; draft.error = ''; this.changed();
  }
  async selectReply(scope: number, messageId: number): Promise<void> {
    const draft = this.drafts.get(this.key()), chatId = this.chatId, topicId = this.topicId, generation = this.generation, revision = this.revision;
    if (this.stopped || scope !== this.scope || !draft || draft.busy || draft.uncertain || !this.snapshot().canSend) throw new Error('当前不能回复');
    draft.busy = true; draft.error = ''; this.changed();
    const current = (): boolean => !this.stopped && this.allowed() && generation === this.generation && scope === this.scope && revision === this.revision && this.canSend(chatId) && isForumChat(this.store, chatId);
    try { const target = await verifyTopicReply(this.client, chatId, topicId, messageId, current); if (current()) { draft.reply = target; draft.replyInvalid = false; draft.notice = ''; } }
    catch (_) { if (!this.stopped && generation === this.generation) draft.error = '该消息暂不能回复，请刷新话题后重新选择'; }
    finally { if (!this.stopped && generation === this.generation) { draft.busy = false; this.changed(); } }
  }
  acknowledge(scope: number): void {
    const draft = this.drafts.get(this.key()); if (this.stopped || scope !== this.scope || !draft || draft.busy || !draft.uncertain) return;
    draft.uncertain = false; draft.error = ''; draft.notice = '请核对话题记录后再发送'; this.changed();
  }
  private clear(): void {
    ++this.generation; ++this.scope; this.chatId = 0; this.topicId = 0;
    this.drafts.forEach(draft => { if (draft.attachment && !draft.busy && !draft.uncertain) this.storage?.release(draft.attachment).catch(() => undefined); });
    this.drafts.clear(); this.changed();
  }
  stop(): void { if (!this.stopped) { this.stopped = true; this.unsubscribe(); this.unstore(); this.clear(); this.listeners.clear(); } }
  async send(scope: number): Promise<void> {
    const draft = this.drafts.get(this.key()), chatId = this.chatId, topicId = this.topicId;
    if (this.stopped || scope !== this.scope || !draft || draft.busy || draft.uncertain || draft.replyInvalid || !this.snapshot().canSend) throw new Error('当前不能发送话题消息');
    const file = draft.attachment ? { ...draft.attachment } : undefined;
    validateText(draft.text, [], file ? 1024 : 4096, !!file);
    if (file) { validateAttachment(file); if (!this.sender.sendTopicAttachment || !this.mediaAllowed(chatId, file.kind)) throw new Error('当前话题不能发送此附件'); }
    const text = draft.text, replyId = draft.reply?.messageId || 0, generation = this.generation, revision = this.revision;
    draft.busy = true; draft.error = ''; draft.notice = ''; this.changed(); let submitted = false;
    const current = (): boolean => !this.stopped && this.allowed() && generation === this.generation && scope === this.scope && chatId === this.chatId && topicId === this.topicId && revision === this.revision && !draft.replyInvalid && this.canSend(chatId) && isForumChat(this.store, chatId) && (!file || this.mediaAllowed(chatId, file.kind));
    try {
      const raw = await this.client.request('getForumTopic', { chat_id: chatId, forum_topic_id: topicId }), info = asObject(raw.info);
      if (!current() || revision !== this.revision || !isForumChat(this.store, chatId) || !this.canSend(chatId)) throw new Error('话题或权限已变化');
      if (raw['@type'] !== 'forumTopic' || info['@type'] !== 'forumTopicInfo' || info.chat_id !== chatId || info.forum_topic_id !== topicId || info.is_closed !== false || info.is_hidden !== false) throw new Error('话题不允许发送');
      submitted = true;
      if (file) await this.sender.sendTopicAttachment!(chatId, topicId, file, text, replyId, current);
      else await this.sender.sendTopicText(chatId, topicId, text, current, replyId || undefined);
      if (this.stopped || generation !== this.generation) return;
      if (draft.text === text) draft.text = '';
      if (file && draft.attachment?.id === file.id) draft.attachment = undefined;
      if (draft.reply?.messageId === replyId) { draft.reply = undefined; draft.replyInvalid = false; }
      draft.notice = '发送请求已提交';
    } catch (error) {
      if (this.stopped || generation !== this.generation) return;
      if (error instanceof TopicReplyUnavailable && draft.reply) { draft.replyInvalid = true; draft.reply = { ...draft.reply, preview: '回复目标需重新确认', requiresPrivacy: true }; }
      draft.uncertain = submitted && !(error instanceof TopicReplyUnavailable) && !(error instanceof TdError && error.code !== 408);
      draft.error = draft.uncertain ? '发送结果待确认，请先刷新查看话题记录，避免重复发送' : '暂时无法发送，请刷新话题并检查发送权限';
    } finally { if (!this.stopped && generation === this.generation) { draft.busy = false; this.changed(); } }
  }
}
