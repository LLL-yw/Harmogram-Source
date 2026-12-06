import { asObject, decodeMessage, numberValue, textValue, applyMessageContent } from './Models';
import type { MessageSummary, TdObject } from './Models';
import type { TdClient } from './TdClient';
import { isScheduledMessage } from './MessageSchedule';
import { emptySearchOptions, searchFilter, searchChatFilter, searchSender, searchForumTopic, validateSearchOptions } from './SearchOptions';
import type { SearchOptions } from './SearchOptions';
import { decodeReactions } from './ReactionModels';
import type { ReactionState } from './ReactionModels';
import { PollCache } from './PollModels';

export interface SearchSnapshot {
  query: string; chatId: number; busy: boolean; started: boolean; exhausted: boolean; limited: boolean;
  total: number; results: MessageSummary[]; error: string; options: SearchOptions;
}

export class MessageSearch {
  private polls: PollCache = new PollCache();
  private client: TdClient;
  private listeners: Set<() => void> = new Set<() => void>();
  private unsubscribe: () => void;
  private epoch: number = 0;
  private stopped: boolean = false;
  private query: string = '';
  private chatId: number = 0;
  private options: SearchOptions = emptySearchOptions();
  private busy: boolean = false;
  private started: boolean = false;
  private exhausted: boolean = false;
  private total: number = 0;
  private error: string = '';
  private results: MessageSummary[] = [];
  private cursor: string = '';
  private fromId: number = 0;
  private changes: Map<string, TdObject | null> = new Map<string, TdObject | null>();
  private pinChanges = new Map<string, boolean>();
  private reactionChanges = new Map<string, ReactionState>();
  constructor(client: TdClient, polls?: PollCache) { this.client = client; if (polls) this.polls = polls; this.unsubscribe = client.subscribe(update => this.update(update)); }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): SearchSnapshot {
    return { query: this.query, chatId: this.chatId, busy: this.busy, started: this.started, exhausted: this.exhausted,
      limited: this.results.length >= 200 && !this.exhausted, total: this.total, results: this.results.map(value =>
        this.polls.message(JSON.parse(JSON.stringify(value)) as MessageSummary)), error: this.error, options: { kind: this.options.kind,
          chatType: this.options.chatType, minDate: this.options.minDate, maxDate: this.options.maxDate, ...(this.options.sender ? { sender: { ...this.options.sender } } : {}), ...(this.options.forumTopicId !== undefined ? { forumTopicId: this.options.forumTopicId } : {}) } };
  }
  async search(query: string, chatId: number = 0, options: SearchOptions = emptySearchOptions()): Promise<void> {
    if (this.stopped) throw new Error('连接已关闭');
    const value = query.trim();
    const validated = validateSearchOptions(options, chatId);
    if ((!value && validated.kind === 'all' && !validated.sender) || value.length > 256 || /[\u0000-\u001f\u007f]/.test(value) || !Number.isSafeInteger(chatId)) {
      throw new Error('请输入 1–256 字的搜索词，或选择消息类型');
    }
    ++this.epoch; this.query = value; this.chatId = chatId; this.options = validated; this.started = true; this.busy = false;
    this.results = []; this.changes.clear(); this.pinChanges.clear(); this.reactionChanges.clear(); this.cursor = ''; this.fromId = 0; this.exhausted = false; this.error = ''; this.total = 0;
    await this.more();
  }
  async more(): Promise<void> {
    if (this.stopped || this.busy || !this.started || this.exhausted || this.results.length >= 200) return;
    const epoch = this.epoch, cursor = this.cursor, fromId = this.fromId;
    this.busy = true; this.error = ''; this.changed();
    try {
      const response = this.chatId ? await this.client.request('searchChatMessages', {
        chat_id: this.chatId, topic_id: searchForumTopic(this.options.forumTopicId), query: this.query, sender_id: searchSender(this.options.sender), from_message_id: fromId, offset: 0, limit: 40, filter: searchFilter(this.options.kind)
      }) : await this.client.request('searchMessages', {
        chat_list: null, query: this.query, offset: cursor, limit: 40, filter: searchFilter(this.options.kind),
        chat_type_filter: searchChatFilter(this.options.chatType), min_date: this.options.minDate, max_date: this.options.maxDate
      });
      if (epoch !== this.epoch || this.stopped) return;
      const expected = this.chatId ? 'foundChatMessages' : 'foundMessages';
      if (response['@type'] !== expected || !Array.isArray(response.messages)) throw new Error('搜索结果格式无效');
      if (response.messages.some(isScheduledMessage)) throw new Error('定时消息不能混入普通搜索');
      this.total = Math.max(0, numberValue(response.total_count));
      const seen = new Set(this.results.map(value => `${value.chatId}:${value.id}`));
      for (const raw of response.messages) {
        const message = decodeMessage(raw), key = `${message.chatId}:${message.id}`;
        if (!message.id || !message.chatId || (this.chatId && message.chatId !== this.chatId) || seen.has(key) || this.changes.get(key) === null) continue;
        const rawSender = asObject(asObject(raw).sender_id), expectedSender = searchSender(this.options.sender);
        if (this.options.sender && (rawSender['@type'] !== expectedSender?.['@type'] || message.senderKind !== this.options.sender.kind || message.senderId !== this.options.sender.id)) continue;
        const rawTopic = asObject(asObject(raw).topic_id);
        if (this.options.forumTopicId !== undefined && (rawTopic['@type'] !== 'messageTopicForum' || rawTopic.forum_topic_id !== this.options.forumTopicId)) continue;
        if (this.pinChanges.has(key)) message.isPinned = this.pinChanges.get(key);
        if (this.reactionChanges.has(key)) message.reactions = this.reactionChanges.get(key);
        if (this.options.kind === 'pinned' && !message.isPinned) continue;
        this.applyEdit(message, this.changes.get(key)); this.results.push(message); seen.add(key);
        if (this.results.length >= 200) break;
      }
      const nextId = Math.max(0, numberValue(response.next_from_message_id)), next = textValue(response.next_offset);
      if (this.chatId) {
        this.exhausted = nextId === 0;
        if (!this.exhausted && nextId === fromId) throw new Error('搜索游标没有推进，请重新搜索');
        this.fromId = nextId;
      } else {
        this.exhausted = !next;
        if (!this.exhausted && next === cursor) throw new Error('搜索游标没有推进，请重新搜索');
        this.cursor = next;
      }
    } catch (error) {
      if (epoch === this.epoch && !this.stopped) this.error = error instanceof Error && error.message === '搜索游标没有推进，请重新搜索' ? error.message : '搜索失败，请检查连接后重试';
    } finally { if (epoch === this.epoch && !this.stopped) { this.busy = false; this.changed(); } }
  }
  clear(): void {
    ++this.epoch; this.results = []; this.changes.clear(); this.pinChanges.clear(); this.reactionChanges.clear(); this.query = ''; this.busy = false; this.started = false; this.error = '';
    this.total = 0; this.exhausted = false; this.cursor = ''; this.fromId = 0; this.options = emptySearchOptions(); this.changed();
  }
  stop(): void { this.stopped = true; this.unsubscribe(); this.clear(); this.polls.clear(); this.listeners.clear(); }
  private applyEdit(message: MessageSummary, content?: TdObject | null): void {
    if (!content) return;
    applyMessageContent(message, content); message.edited = true;
  }
  private update(update: TdObject): void {
    if (!this.stopped && update['@type'] === 'updatePoll') { const poll = this.polls.receive(update.poll); if (poll && this.started && this.results.some(message => message.poll?.id === poll.id)) this.changed(); return; }
    if (this.stopped || !this.started || (this.chatId && numberValue(update.chat_id) !== this.chatId)) return;
    const chatId = numberValue(update.chat_id);
    if (update['@type'] === 'updateMessageInteractionInfo') {
      const key = `${chatId}:${numberValue(update.message_id)}`, reactions = decodeReactions(asObject(update.interaction_info).reactions);
      this.reactionChanges.set(key, reactions); this.results.forEach(message => { if (`${message.chatId}:${message.id}` === key) message.reactions = reactions; });
    } else if (update['@type'] === 'updateMessageIsPinned') {
      const key = `${chatId}:${numberValue(update.message_id)}`; this.pinChanges.set(key, update.is_pinned === true);
      this.results.forEach(message => { if (`${message.chatId}:${message.id}` === key) message.isPinned = update.is_pinned === true; });
      if (this.options.kind === 'pinned') this.results = this.results.filter(message => message.isPinned);
    } else if (update['@type'] === 'updateMessageContent') {
      const key = `${chatId}:${numberValue(update.message_id)}`;
      if (this.changes.get(key) !== null) this.changes.set(key, asObject(update.new_content));
      this.results.forEach(message => { if (`${message.chatId}:${message.id}` === key && this.changes.get(key) !== null) this.applyEdit(message, asObject(update.new_content)); });
    } else if (update['@type'] === 'updateDeleteMessages' && update.is_permanent === true && Array.isArray(update.message_ids)) {
      for (const id of update.message_ids) this.changes.set(`${chatId}:${numberValue(id)}`, null);
      this.results = this.results.filter(message => this.changes.get(`${message.chatId}:${message.id}`) !== null);
    } else return;
    if (this.changes.size + this.pinChanges.size + this.reactionChanges.size > 1000) { this.clear(); this.error = '消息更新较多，请重新搜索'; }
    this.changed();
  }
  private changed(): void { this.listeners.forEach(listener => listener()); }
}
