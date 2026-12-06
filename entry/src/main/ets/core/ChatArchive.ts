import { asObject } from './Models';
import type { TdClient } from './TdClient';
import { TdError } from './TdClient';
import type { ChatStore } from './ChatStore';

export class ChatArchive {
  private client: TdClient;
  private store: ChatStore;
  private changed: () => void;
  private stopped: boolean = false;
  private loadFlight: Promise<void> | undefined;
  private flights = new Map<number, { archived: boolean; job: Promise<void> }>();
  loading: boolean = false;
  exhausted: boolean = false;
  constructor(client: TdClient, store: ChatStore, changed: () => void = () => undefined) { this.client = client; this.store = store; this.changed = changed; }
  load(): Promise<void> {
    if (this.stopped) return Promise.reject(new Error('连接已关闭'));
    if (this.loadFlight) return this.loadFlight;
    if (this.exhausted) return Promise.resolve();
    this.loading = true; this.changed();
    const job = this.client.request('loadChats', { chat_list: { '@type': 'chatListArchive' }, limit: 40 })
      .then(() => { if (this.stopped) throw new Error('连接已关闭'); })
      .catch(error => { if (this.stopped) throw new Error('连接已关闭'); if (error instanceof TdError && error.code === 404) this.exhausted = true;
        else throw new Error('归档列表加载失败，请检查连接后重试'); })
      .finally(() => { if (this.loadFlight === job) { this.loadFlight = undefined; this.loading = false; if (!this.stopped) this.changed(); } });
    this.loadFlight = job; return job;
  }
  set(chatId: number, archived: boolean): Promise<void> {
    if (this.stopped) return Promise.reject(new Error('连接已关闭'));
    const chat = this.store.getChat(chatId);
    if (!Number.isSafeInteger(chatId) || !chatId || typeof archived !== 'boolean' || !chat || (chat.order === '0' && (!chat.archiveOrder || chat.archiveOrder === '0'))) return Promise.reject(new Error('此会话尚未加入列表'));
    const active = this.flights.get(chatId);
    if (active) return active.archived === archived ? active.job : Promise.reject(new Error('此会话正在移动'));
    if (archived ? !!chat.archiveOrder && chat.archiveOrder !== '0' : chat.order !== '0') return Promise.resolve();
    const target = archived ? 'chatListArchive' : 'chatListMain';
    const job = this.move(chatId, target).catch(() => { throw new Error(this.stopped ? '连接已关闭' : '会话移动失败，请检查连接或该会话是否允许归档'); })
      .finally(() => { if (this.flights.get(chatId)?.job === job) this.flights.delete(chatId); });
    this.flights.set(chatId, { archived, job }); return job;
  }
  private async move(chatId: number, target: string): Promise<void> {
    const allowed = await this.client.request('getChatListsToAddChat', { chat_id: chatId });
    if (this.stopped) throw new Error('连接已关闭');
    if (allowed['@type'] !== 'chatLists' || !Array.isArray(allowed.chat_lists) || !allowed.chat_lists.some(value => asObject(value)['@type'] === target)) throw new Error('不支持此列表');
    await this.client.request('addChatToList', { chat_id: chatId, chat_list: { '@type': target } });
    if (this.stopped) throw new Error('连接已关闭');
  }
  stop(): void { this.stopped = true; this.loading = false; this.loadFlight = undefined; this.flights.clear(); }
}
