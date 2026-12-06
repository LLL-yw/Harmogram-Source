import { asObject, numberValue, textValue } from './Models';
import type { TdObject } from './Models';
import type { TdClient } from './TdClient';

export interface HistoryActionPreview { id: number; chatId: number; title: string; canSelf: boolean; canAll: boolean; removeBlockedReason: string; }
interface HistoryPlan { preview: HistoryActionPreview; created: number; }
export class ChatHistoryActions {
  private client: TdClient;
  private busy: (chatId: number) => boolean;
  private removalBlocker: (chatId: number) => string;
  private stopped: boolean = false;
  private epoch: number = 0;
  private plan: HistoryPlan | undefined;
  private inspecting: { chatId: number; job: Promise<HistoryActionPreview> } | undefined;
  private flight: { id: number; intent: string; job: Promise<void> } | undefined;
  constructor(client: TdClient, busy: (chatId: number) => boolean = () => false, removalBlocker: (chatId: number) => string = () => '') {
    this.client = client; this.busy = busy; this.removalBlocker = removalBlocker;
  }
  inspect(chatId: number): Promise<HistoryActionPreview> {
    if (this.stopped) return Promise.reject(new Error('连接已关闭'));
    if (!Number.isSafeInteger(chatId) || !chatId) return Promise.reject(new Error('会话无效'));
    if (this.flight) return Promise.reject(new Error('历史操作正在提交'));
    if (this.busy(chatId)) return Promise.reject(new Error('此会话正在发送消息，请完成后再操作'));
    if (this.inspecting?.chatId === chatId) return this.inspecting.job;
    this.plan = undefined;
    const id = ++this.epoch;
    const job = this.client.request('getChat', { chat_id: chatId }).then(raw => {
      if (this.stopped || id !== this.epoch) throw new Error('准备已取消');
      const preview = this.decode(id, chatId, raw); this.plan = { preview, created: Date.now() }; return { ...preview };
    }).catch(() => { throw new Error(this.stopped ? '连接已关闭' : '无法读取最新历史权限，请检查连接后重试'); })
      .finally(() => { if (this.inspecting?.job === job) this.inspecting = undefined; });
    this.inspecting = { chatId, job }; return job;
  }
  private decode(id: number, chatId: number, raw: TdObject): HistoryActionPreview {
    if (raw['@type'] !== 'chat' || numberValue(raw.id) !== chatId || asObject(raw.type)['@type'] === 'chatTypeSecret') throw new Error('会话不支持');
    return { id, chatId, title: textValue(raw.title, '会话'), canSelf: raw.can_be_deleted_only_for_self === true, canAll: raw.can_be_deleted_for_all_users === true,
      removeBlockedReason: this.removalBlocker(chatId) || (asObject(raw.draft_message)['@type'] ? '请先清空 Telegram 草稿，再移除会话' : '') };
  }
  cancel(id: number): void { if (this.plan?.preview.id === id) this.plan = undefined; }
  confirm(id: number, remove: boolean, revoke: boolean): Promise<void> {
    if (this.stopped) return Promise.reject(new Error('连接已关闭'));
    const intent = `${remove}:${revoke}`;
    if (this.flight) return this.flight.id === id && this.flight.intent === intent ? this.flight.job : Promise.reject(new Error('历史操作正在提交'));
    const plan = this.plan;
    if (!plan || plan.preview.id !== id || Date.now() - plan.created > 300000 || Date.now() < plan.created) return Promise.reject(new Error('确认已过期，请重新查看'));
    if (typeof remove !== 'boolean' || typeof revoke !== 'boolean' || remove && revoke || !(revoke ? plan.preview.canAll : plan.preview.canSelf)) return Promise.reject(new Error('此操作不受支持'));
    if (remove && (plan.preview.removeBlockedReason || this.removalBlocker(plan.preview.chatId))) return Promise.reject(new Error(plan.preview.removeBlockedReason || this.removalBlocker(plan.preview.chatId)));
    if (this.busy(plan.preview.chatId)) return Promise.reject(new Error('此会话正在发送消息，请完成后再操作'));
    this.plan = undefined;
    const job = this.execute(plan.preview, remove, revoke)
      .catch(() => { throw new Error(this.stopped ? '连接已关闭' : '历史操作未完成，请检查同步结果后重新查看'); })
      .finally(() => { if (this.flight?.job === job) this.flight = undefined; });
    this.flight = { id, intent, job }; return job;
  }
  private async execute(preview: HistoryActionPreview, remove: boolean, revoke: boolean): Promise<void> {
    const raw = await this.client.request('getChat', { chat_id: preview.chatId });
    if (this.stopped) throw new Error('连接已关闭');
    const current = this.decode(preview.id, preview.chatId, raw);
    if (current.title !== preview.title || !(revoke ? current.canAll : current.canSelf) || this.busy(preview.chatId) || remove && current.removeBlockedReason) throw new Error('权限或状态已变更');
    await this.client.request('deleteChatHistory', { chat_id: preview.chatId, remove_from_chat_list: remove, revoke });
    if (this.stopped) throw new Error('连接已关闭');
  }
  stop(): void { this.stopped = true; ++this.epoch; this.plan = undefined; this.inspecting = undefined; this.flight = undefined; }
}
