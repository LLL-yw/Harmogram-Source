import { decodeMessage, numberValue } from './Models';
import type { MessageSummary, TdObject } from './Models';
import { TdError } from './TdClient';
import type { TdClient } from './TdClient';
import type { ChatStore } from './ChatStore';
import type { MessageActions } from './MessageActions';
import { MessageSearch } from './MessageSearch';
import type { SearchSnapshot } from './MessageSearch';
import { emptySearchOptions } from './SearchOptions';

export interface MessagePinSnapshot { chatId: number; busy: boolean; latest?: MessageSummary; error: string; }
export class MessagePins {
  private client: TdClient;
  private store: ChatStore;
  private actions: MessageActions;
  private search: MessageSearch;
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  private unsubscribeSearch: () => void;
  private stopped: boolean = false;
  private chatId: number = 0;
  private generation: number = 0;
  private revision: number = 0;
  private dirty: boolean = false;
  private busy: boolean = false;
  private latest: MessageSummary | undefined;
  private error: string = '';
  private refreshFlight: Promise<void> | undefined;
  private flights = new Map<string, { intent: string; job: Promise<void> }>();
  constructor(client: TdClient, store: ChatStore, actions: MessageActions) {
    this.client = client; this.store = store; this.actions = actions; this.search = new MessageSearch(client);
    this.unsubscribe = client.subscribe(update => this.update(update)); this.unsubscribeSearch = this.search.subscribe(() => this.changed());
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): MessagePinSnapshot { return { chatId: this.chatId, busy: this.busy, latest: this.latest ? JSON.parse(JSON.stringify(this.latest)) as MessageSummary : undefined, error: this.error }; }
  listSnapshot(): SearchSnapshot { return this.search.snapshot(); }
  openList(chatId: number): Promise<void> { return this.search.search('', chatId, { ...emptySearchOptions(), kind: 'pinned' }); }
  more(): Promise<void> { return this.search.more(); }
  clearList(): void { this.search.clear(); }
  watch(chatId: number): Promise<void> {
    if (this.stopped) return Promise.reject(new Error('连接已关闭'));
    if (!Number.isSafeInteger(chatId) || !chatId) return Promise.reject(new Error('会话无效'));
    this.close(); this.chatId = chatId; this.changed(); return this.refresh();
  }
  refresh(): Promise<void> {
    if (this.stopped || !this.chatId) return Promise.resolve();
    if (this.refreshFlight) return this.refreshFlight;
    const chatId = this.chatId, generation = this.generation, revision = this.revision;
    this.dirty = false; this.busy = true; this.error = ''; this.changed();
    const job = this.client.request('getChatPinnedMessage', { chat_id: chatId }).then(raw => {
      if (this.stopped || generation !== this.generation || revision !== this.revision) return;
      const message = decodeMessage(raw);
      if (raw['@type'] !== 'message' || message.chatId !== chatId || !message.id || !message.isPinned) throw new Error('置顶消息格式无效');
      this.latest = message;
    }).catch(error => {
      if (this.stopped || generation !== this.generation || revision !== this.revision) return;
      if (error instanceof TdError && error.code === 404) this.latest = undefined;
      else this.error = '无法读取最新置顶消息，请重试';
    }).finally(() => {
      if (this.refreshFlight === job) { this.refreshFlight = undefined; this.busy = false; this.changed();
        if (this.dirty && !this.stopped && generation === this.generation) this.refresh().catch(() => undefined); }
    });
    this.refreshFlight = job; return job;
  }
  set(chatId: number, messageId: number, pinned: boolean, notify: boolean = false, onlySelf: boolean = false): Promise<void> {
    if (this.stopped) return Promise.reject(new Error('连接已关闭'));
    if (!Number.isSafeInteger(chatId) || !chatId || !Number.isSafeInteger(messageId) || messageId <= 0 ||
      [pinned, notify, onlySelf].some(value => typeof value !== 'boolean')) return Promise.reject(new Error('消息或置顶选项无效'));
    const key = `${chatId}:${messageId}`, intent = `${pinned}:${notify}:${onlySelf}`, previous = this.flights.get(key);
    if (previous) return previous.intent === intent ? previous.job : Promise.reject(new Error('此消息正在更新置顶状态'));
    const job = this.change(chatId, messageId, pinned, notify, onlySelf)
      .catch(() => { throw new Error(this.stopped ? '连接已关闭' : '消息置顶更新失败，请检查权限和连接后重试'); })
      .finally(() => { if (this.flights.get(key)?.job === job) this.flights.delete(key); });
    this.flights.set(key, { intent, job }); return job;
  }
  private async change(chatId: number, messageId: number, pinned: boolean, notify: boolean, onlySelf: boolean): Promise<void> {
    const target = await this.actions.inspect(chatId, messageId), chat = this.store.getChat(chatId);
    if (this.stopped || !target.canPin || !chat) throw new Error('当前不能置顶');
    if (pinned) {
      if (onlySelf && chat.kind !== 'private' || notify && !['group', 'supergroup'].includes(chat.kind || '') || notify && onlySelf) throw new Error('置顶范围无效');
      await this.client.request('pinChatMessage', { chat_id: chatId, message_id: messageId, disable_notification: !notify, only_for_self: onlySelf });
    } else await this.client.request('unpinChatMessage', { chat_id: chatId, message_id: messageId });
    if (this.stopped) throw new Error('连接已关闭');
  }
  private update(update: TdObject): void {
    if (this.stopped || !this.chatId || numberValue(update.chat_id) !== this.chatId) return;
    const id = numberValue(update.message_id);
    const removed = update['@type'] === 'updateDeleteMessages' && update.is_permanent === true && Array.isArray(update.message_ids) && update.message_ids.includes(this.latest?.id);
    if (update['@type'] !== 'updateMessageIsPinned' && !(update['@type'] === 'updateMessageContent' && id === this.latest?.id) && !removed) return;
    ++this.revision; this.dirty = true;
    if (removed || update['@type'] === 'updateMessageIsPinned' && update.is_pinned === false && id === this.latest?.id) this.latest = undefined;
    this.changed(); this.refresh().catch(() => undefined);
  }
  close(): void { ++this.generation; this.chatId = 0; this.latest = undefined; this.refreshFlight = undefined; this.dirty = false; this.busy = false; this.error = ''; this.clearList(); this.changed(); }
  stop(): void { this.stopped = true; this.unsubscribe(); this.unsubscribeSearch(); this.search.stop(); this.close(); this.flights.clear(); this.listeners.clear(); }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
}
