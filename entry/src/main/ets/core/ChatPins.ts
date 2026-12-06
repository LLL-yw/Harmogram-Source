import type { TdClient } from './TdClient';
import type { ChatStore } from './ChatStore';

// Pin state/order come exclusively from TDLib positions; requests never reorder a local snapshot.
export class ChatPins {
  private client: TdClient;
  private store: ChatStore;
  private flights = new Map<number, { pinned: boolean; list: string; job: Promise<void> }>();
  private stopped: boolean = false;
  constructor(client: TdClient, store: ChatStore) { this.client = client; this.store = store; }
  set(chatId: number, pinned: boolean, list: string = 'main'): Promise<void> {
    if (this.stopped) return Promise.reject(new Error('连接已关闭'));
    const current = this.store.getChat(chatId);
    const order = list === 'archive' ? current?.archiveOrder || '0' : current?.order || '0';
    if (!['main', 'archive'].includes(list) || !Number.isSafeInteger(chatId) || !chatId || typeof pinned !== 'boolean' || !current || order === '0') return Promise.reject(new Error('此会话不在所选列表中'));
    const existing = this.flights.get(chatId);
    if (existing) return existing.pinned === pinned && existing.list === list ? existing.job : Promise.reject(new Error('此会话正在更新置顶状态'));
    if ((list === 'archive' ? current.archivePinned === true : current.isPinned) === pinned) return Promise.resolve();
    const job = this.client.request('toggleChatIsPinned', { chat_list: { '@type': list === 'archive' ? 'chatListArchive' : 'chatListMain' }, chat_id: chatId, is_pinned: pinned })
      .then(() => { if (this.stopped) throw new Error('连接已关闭'); })
      .catch(() => { throw new Error(this.stopped ? '连接已关闭' : '置顶更新失败，请检查连接或置顶数量限制后重试'); })
      .finally(() => { if (this.flights.get(chatId)?.job === job) this.flights.delete(chatId); });
    this.flights.set(chatId, { pinned, list, job }); return job;
  }
  stop(): void { this.stopped = true; this.flights.clear(); }
}
