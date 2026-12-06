import type { TdClient } from './TdClient';
import type { ChatStore } from './ChatStore';

export interface BulkReadPreview { id: number; count: number; total: number; skipped: number; limited: boolean; }
export interface BulkReadResult { total: number; submitted: number; failed: number; skipped: number; }
interface ReadTarget { chatId: number; through: number; manual: boolean; manualRevision: number; }
interface ReadPlan { id: number; list: string; items: ReadTarget[]; }
export class ChatBulkRead {
  private client: TdClient;
  private store: ChatStore;
  private plan: ReadPlan | undefined;
  private flight: { id: number; job: Promise<BulkReadResult> } | undefined;
  private sequence: number = 0;
  private stopped: boolean = false;
  constructor(client: TdClient, store: ChatStore) { this.client = client; this.store = store; }
  prepare(list: string = 'main', query: string = ''): BulkReadPreview {
    if (this.stopped) throw new Error('连接已关闭');
    if (this.flight) throw new Error('批量已读正在提交');
    if (!['main', 'archive'].includes(list)) throw new Error('列表无效');
    const candidates = this.store.listChats(query, list).filter(chat => chat.unreadCount > 0 || chat.isMarkedAsUnread);
    const eligible = candidates.filter(chat => chat.unreadCount <= 0 || Number.isSafeInteger(chat.lastMessageId) && Number(chat.lastMessageId) > 0);
    const id = ++this.sequence;
    this.plan = { id, list, items: eligible.slice(0, 80).map(chat => ({ chatId: chat.id, through: chat.unreadCount > 0 ? chat.lastMessageId || 0 : 0,
      manual: chat.isMarkedAsUnread === true, manualRevision: chat.manualUnreadRevision || 0 })) };
    return { id, count: this.plan.items.length, total: candidates.length, skipped: candidates.length - eligible.length, limited: eligible.length > 80 };
  }
  cancel(id: number): void { if (this.plan?.id === id) this.plan = undefined; }
  confirm(id: number): Promise<BulkReadResult> {
    if (this.stopped) return Promise.reject(new Error('连接已关闭'));
    if (this.flight) return this.flight.id === id ? this.flight.job : Promise.reject(new Error('批量已读正在提交'));
    const plan = this.plan;
    if (!plan || plan.id !== id) return Promise.reject(new Error('确认已过期，请重新预览'));
    this.plan = undefined;
    const job = this.execute(plan).finally(() => { if (this.flight?.job === job) this.flight = undefined; });
    this.flight = { id, job }; return job;
  }
  private async execute(plan: ReadPlan): Promise<BulkReadResult> {
    const result: BulkReadResult = { total: plan.items.length, submitted: 0, failed: 0, skipped: 0 };
    let next = 0;
    const worker = async (): Promise<void> => {
      while (!this.stopped && next < plan.items.length) {
        const item = plan.items[next++], chat = this.store.getChat(item.chatId);
        if (!chat || (plan.list === 'archive' ? !chat.archiveOrder || chat.archiveOrder === '0' : chat.order === '0')) { ++result.skipped; continue; }
        try {
          let submitted = false;
          if (item.through) { await this.client.request('viewMessages', { chat_id: item.chatId, message_ids: [item.through], source: { '@type': 'messageSourceChatList' }, force_read: true }); submitted = true; }
          if (this.stopped) break;
          const current = this.store.getChat(item.chatId);
          // A new manual mark made after preview must survive this older confirmation.
          if (item.manual && current?.isMarkedAsUnread && current.manualUnreadRevision === item.manualRevision) {
            await this.client.request('toggleChatIsMarkedAsUnread', { chat_id: item.chatId, is_marked_as_unread: false });
            submitted = true;
          }
          if (!this.stopped) { if (submitted) ++result.submitted; else ++result.skipped; }
        } catch (_) { if (!this.stopped) ++result.failed; }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    if (this.stopped) throw new Error('连接已关闭');
    return result;
  }
  stop(): void { this.stopped = true; this.plan = undefined; this.flight = undefined; }
}
