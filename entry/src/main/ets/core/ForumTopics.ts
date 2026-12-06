import { ChatStore, compareOrder } from './ChatStore';
import { TdClient } from './TdClient';
import { asObject, messageText } from './Models';
import type { TdObject } from './Models';
import { displayUserText } from './UserIdentity';
export interface TopicRow { id: number; name: string; order: string; pinned: boolean; closed: boolean; hidden: boolean; unread: number; preview: string; lastMessageId: number; requiresPrivacy?: boolean; }
export interface TopicsSnapshot { scope: number; chatId: number; query: string; rows: TopicRow[]; busy: boolean; loaded: boolean; exhausted: boolean; limited: boolean; stale: boolean; error: string; }
interface TopicCursor { date: number; messageId: number; topicId: number; }
export function emptyTopics(scope: number = 0): TopicsSnapshot { return { scope, chatId: 0, query: '', rows: [], busy: false, loaded: false, exhausted: false, limited: false, stale: false, error: '' }; }
export function isForumChat(store: ChatStore, chatId: number): boolean {
  const chat = store.getChat(chatId), group = store.getGroupBase(chatId);
  return Number.isSafeInteger(chatId) && chatId !== 0 && chat?.kind === 'supergroup' && group['@type'] === 'supergroup' && group.id === chat.peerId && group.is_channel === false && group.is_forum === true;
}
function integer(value: unknown, max: number, zero: boolean = true): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < (zero ? 0 : 1) || value > max) throw new Error('话题数据无效'); return value;
}
function cursorKey(cursor: TopicCursor): string { return `${cursor.date}:${cursor.messageId}:${cursor.topicId}`; }
export class ForumTopics {
  private client: TdClient; private store: ChatStore; private allowed: () => boolean;
  private state: TopicsSnapshot = emptyTopics(); private stopped: boolean = false; private revision: number = 0;
  private cursor: TopicCursor = { date: 0, messageId: 0, topicId: 0 }; private cursors = new Set<string>();
  private listeners = new Set<() => void>(); private unsubscribe: () => void;
  constructor(client: TdClient, store: ChatStore, allowed: () => boolean) {
    this.client = client; this.store = store; this.allowed = allowed;
    this.unsubscribe = client.subscribe(update => {
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') { this.close(this.state.scope); return; }
      if (!this.state.chatId) return;
      const sameChat = update.chat_id === this.state.chatId || asObject(update.info).chat_id === this.state.chatId || asObject(update.message).chat_id === this.state.chatId;
      if (!sameChat) return;
      if (update['@type'].startsWith('updateForumTopic') || update['@type'] === 'updateNewMessage' || update['@type'] === 'updateMessageContent' || update['@type'] === 'updateDeleteMessages') {
        ++this.revision; this.state.stale = true;
        if (update['@type'] === 'updateDeleteMessages' && Array.isArray(update.message_ids)) this.state.rows = this.state.rows.map(row => update.message_ids instanceof Array && update.message_ids.includes(row.lastMessageId) ? { ...row, preview: '原消息已删除', lastMessageId: 0 } : row);
        this.changed();
      }
    });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): TopicsSnapshot { return { ...this.state, rows: this.state.rows.map(row => ({ ...row })) }; }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  close(scope: number): void { if (scope === this.state.scope) { this.state = emptyTopics(scope + 1); this.cursors.clear(); this.changed(); } }
  stop(): void { this.close(this.state.scope); this.stopped = true; this.unsubscribe(); this.listeners.clear(); }
  private guard(scope: number, revision: number): void {
    if (this.stopped || !this.allowed() || scope !== this.state.scope || revision !== this.revision || !isForumChat(this.store, this.state.chatId)) throw new Error('话题列表已变化');
  }
  private row(raw: TdObject, chatId: number): TopicRow {
    const info = asObject(raw.info), topicId = integer(info.forum_topic_id, 2147483647, false);
    if (raw['@type'] !== 'forumTopic' || info['@type'] !== 'forumTopicInfo' || info.chat_id !== chatId || typeof raw.order !== 'string' || !/^(0|[1-9]\d{0,18})$/.test(raw.order) || raw.order.length === 19 && raw.order > '9223372036854775807') throw new Error('话题来源无效');
    const last = asObject(raw.last_message), topic = asObject(last.topic_id);
    if (raw.last_message != null && (last['@type'] !== 'message' || last.chat_id !== chatId || topic['@type'] !== 'messageTopicForum' || topic.forum_topic_id !== topicId)) throw new Error('话题原文来源无效');
    return { id: topicId, name: displayUserText(info.name, 80) || '未命名话题', order: raw.order, pinned: raw.is_pinned === true, closed: info.is_closed === true, hidden: info.is_hidden === true,
      unread: integer(raw.unread_count, 2147483647), preview: raw.last_message == null ? '暂无消息' : displayUserText(messageText(last.content), 120), requiresPrivacy: raw.last_message != null && (last.can_be_saved !== true || !!last.self_destruct_type || !!asObject(last.ephemeral_content)['@type']), lastMessageId: raw.last_message == null ? 0 : integer(last.id, Number.MAX_SAFE_INTEGER, false) };
  }
  private async page(scope: number, revision: number, cursor: TopicCursor): Promise<{ rows: TopicRow[]; next: TopicCursor }> {
    const chatId = this.state.chatId;
    const raw = await this.client.request('getForumTopics', { chat_id: chatId, query: this.state.query, offset_date: cursor.date, offset_message_id: cursor.messageId, offset_forum_topic_id: cursor.topicId, limit: 30 }); this.guard(scope, revision);
    if (raw['@type'] !== 'forumTopics' || !Array.isArray(raw.topics) || raw.topics.length > 100) throw new Error('话题列表不可用');
    return { rows: raw.topics.map(value => this.row(asObject(value), chatId)), next: { date: integer(raw.next_offset_date, 2147483647), messageId: integer(raw.next_offset_message_id, Number.MAX_SAFE_INTEGER), topicId: integer(raw.next_offset_forum_topic_id, 2147483647) } };
  }
  private apply(rows: TopicRow[], next: TopicCursor): void {
    const merged = new Map(this.state.rows.map(row => [row.id, row])); rows.forEach(row => merged.set(row.id, row));
    this.state.rows = Array.from(merged.values()).sort((a, b) => compareOrder(a.order, b.order) || a.id - b.id).slice(0, 200);
    this.state.limited = this.state.rows.length >= 200;
    const key = cursorKey(next); this.state.exhausted = key === '0:0:0' || this.cursors.has(key); this.cursors.add(key); this.cursor = next; this.state.loaded = true;
  }
  async open(chatId: number, query: string = ''): Promise<void> {
    if (this.stopped || !this.allowed() || !isForumChat(this.store, chatId) || query.length > 128 || /[\u0000-\u001f]/.test(query)) throw new Error('请从已确认的论坛群打开话题');
    const scope = this.state.scope + 1, revision = this.revision; this.cursor = { date: 0, messageId: 0, topicId: 0 }; this.cursors = new Set(['0:0:0']);
    this.state = { ...emptyTopics(scope), chatId, query: query.trim(), busy: true }; this.changed();
    try { const result = await this.page(scope, revision, this.cursor); this.guard(scope, revision); this.apply(result.rows, result.next); }
    catch (_) { if (!this.stopped && scope === this.state.scope) this.state.error = '无法读取话题目录，请刷新后重试'; }
    finally { if (!this.stopped && scope === this.state.scope) { this.state.busy = false; this.changed(); } }
  }
  async more(scope: number): Promise<void> {
    if (this.stopped || !this.allowed() || scope !== this.state.scope || this.state.busy || !this.state.loaded || this.state.exhausted || this.state.limited) return;
    const revision = this.revision; this.state.busy = true; this.state.error = ''; this.changed();
    try { const result = await this.page(scope, revision, this.cursor); this.guard(scope, revision); this.apply(result.rows, result.next); }
    catch (_) { if (!this.stopped && scope === this.state.scope) this.state.error = '更多话题读取失败，请重试'; }
    finally { if (!this.stopped && scope === this.state.scope) { this.state.busy = false; this.changed(); } }
  }
}
