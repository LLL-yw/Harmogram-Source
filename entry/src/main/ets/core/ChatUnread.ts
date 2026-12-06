import type { TdClient } from './TdClient';
import type { ChatStore } from './ChatStore';

export class ChatUnread {
  private client: TdClient;
  private store: ChatStore;
  private flights = new Map<number, { value: boolean; job: Promise<void> }>();
  private stopped: boolean = false;
  constructor(client: TdClient, store: ChatStore) { this.client = client; this.store = store; }
  set(chatId: number, unread: boolean): Promise<void> {
    const chat = this.store.getChat(chatId);
    if (this.stopped) return Promise.reject(new Error('连接已关闭'));
    if (!Number.isSafeInteger(chatId) || !chatId || typeof unread !== 'boolean' || !chat || (chat.order === '0' && (!chat.archiveOrder || chat.archiveOrder === '0'))) return Promise.reject(new Error('此会话不在聊天列表中'));
    const existing = this.flights.get(chatId);
    if (existing) return existing.value === unread ? existing.job : Promise.reject(new Error('未读标记正在同步'));
    if (!!chat.isMarkedAsUnread === unread) return Promise.resolve();
    const job = this.client.request('toggleChatIsMarkedAsUnread', { chat_id: chatId, is_marked_as_unread: unread })
      .then(() => { if (this.stopped) throw new Error('连接已关闭'); })
      .catch(() => { throw new Error(this.stopped ? '连接已关闭' : '未读标记更新失败，请检查连接后重试'); })
      .finally(() => { if (this.flights.get(chatId)?.job === job) this.flights.delete(chatId); });
    this.flights.set(chatId, { value: unread, job }); return job;
  }
  stop(): void { this.stopped = true; this.flights.clear(); }
}
