import { asObject } from './Models';
import type { TdObject } from './Models';
import { messageSchedule, isScheduledMessage } from './MessageSchedule';
import type { MessageSchedule } from './MessageSchedule';
import { scheduledPreview } from './ScheduledMessages';
import { TdClient } from './TdClient';

export interface ScheduledCancelSnapshot { scope: number; active: boolean; chatId: number; messageId: number; title: string; text: string; schedule?: MessageSchedule; sources: number[]; loading: boolean; busy: boolean; canCancel: boolean; status: string; error: string; }
export function emptyScheduledCancel(scope: number = 0): ScheduledCancelSnapshot { return { scope, active: false, chatId: 0, messageId: 0, title: '', text: '', sources: [], loading: false, busy: false, canCancel: false, status: 'idle', error: '' }; }
const exactId = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value !== 0;
function queueRows(page: TdObject, chatId: number): TdObject[] {
  if (page['@type'] !== 'messages' || !Array.isArray(page.messages) || page.messages.length > 1000 || typeof page.total_count !== 'number' || !Number.isInteger(page.total_count) || page.total_count < 0 || page.total_count > 2147483647) throw new Error('队列回读无法确认');
  let previous = Infinity; const rows: TdObject[] = [];
  for (const value of page.messages) { const raw = asObject(value); if (raw['@type'] !== 'message' || raw.chat_id !== chatId || !exactId(raw.id) || raw.id <= 0 || raw.id >= previous || !isScheduledMessage(raw)) throw new Error('队列回读来源无法确认'); previous = raw.id; rows.push(raw); }
  return rows;
}
interface CancelTarget { chat: TdObject; message: TdObject; permitted: boolean; identity: string; }
export class ScheduledCancellation {
  private state: ScheduledCancelSnapshot = emptyScheduledCancel();
  private owner: number = 0;
  private mode: boolean;
  private stopped: boolean = false;
  private mutating: boolean = false;
  private revision: number = 0;
  private reviewedAt: number = 0;
  private identity: string = '';
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  private client: TdClient;
  private allowed: () => boolean;
  private now: () => number;
  constructor(client: TdClient, allowed: () => boolean, now: () => number = Date.now) {
    this.client = client; this.allowed = allowed; this.mode = client.synthetic; this.now = now;
    this.unsubscribe = client.subscribe(update => {
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') { this.owner = 0; this.suspend(); return; }
      if (!this.state.active) return;
      const chatId = update.chat_id ?? asObject(update.message).chat_id ?? asObject(update.chat).id;
      if (chatId !== this.state.chatId) return;
      if (['updateNewChat','updateChatTitle','updateChatHasProtectedContent','updateChatHasScheduledMessages','updateNewMessage','updateMessageContent','updateMessageEdited','updateMessageSendSucceeded','updateMessageSendFailed','updateDeleteMessages'].includes(update['@type'])) {
        ++this.revision; this.state.canCancel = false;
        if (!this.state.busy) { this.state.title = ''; this.state.text = ''; this.state.schedule = undefined; this.state.sources = [0]; this.state.status = 'stale'; this.state.error = '消息或会话已变化，请重新核对'; this.changed(); }
      }
    });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  snapshot(): ScheduledCancelSnapshot { return { ...this.state, sources: this.state.sources.slice(), schedule: this.state.schedule ? { ...this.state.schedule } : undefined }; }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  private owns(scope: number): boolean { return !this.stopped && this.state.active && this.state.scope === scope; }
  private guard(scope: number): void { if (!this.owns(scope) || !this.allowed() || this.mode !== this.client.synthetic) throw new Error('页面或授权状态已变化'); }
  private async account(scope: number): Promise<void> {
    this.guard(scope); const user = await this.client.request('getMe'); this.guard(scope);
    if (user['@type'] !== 'user' || !exactId(user.id) || user.id <= 0 || this.owner && this.owner !== user.id) { this.owner = 0; this.close(scope); throw new Error('账号已变化'); }
    this.owner = user.id;
  }
  private async target(scope: number): Promise<CancelTarget> {
    this.guard(scope); await this.account(scope); const chatId = this.state.chatId, messageId = this.state.messageId;
    const [chat,message,properties] = await Promise.all([
      this.client.request('getChat', { chat_id: chatId }),
      this.client.request('getMessage', { chat_id: chatId, message_id: messageId }),
      this.client.request('getMessageProperties', { chat_id: chatId, message_id: messageId })
    ]); this.guard(scope);
    if (chat['@type'] !== 'chat' || chat.id !== chatId || typeof chat.title !== 'string' || !chat.title.trim() || chat.title.length > 512 || /[\u0000-\u001f\u007f]/.test(chat.title) || typeof chat.has_protected_content !== 'boolean' || !['chatTypePrivate','chatTypeBasicGroup','chatTypeSupergroup'].includes(asObject(chat.type)['@type'])) throw new Error('会话来源无法确认');
    if (message['@type'] !== 'message' || message.chat_id !== chatId || message.id !== messageId || message.is_outgoing !== true || message.sending_state != null || !messageSchedule(message).known || !isScheduledMessage(message) || message.self_destruct_type != null || message.ephemeral_content != null) throw new Error('原定时消息已变化或暂不支持取消');
    await this.account(scope); this.guard(scope);
    return { chat, message, permitted: properties['@type'] === 'messageProperties' && properties.can_be_deleted_for_all_users === true, identity: JSON.stringify([chat.id,chat.title,chat.has_protected_content,message.id,message.chat_id,message.scheduling_state,message.content,message.topic_id ?? null,message.media_album_id ?? '0',message.forward_info ?? null,message.can_be_saved]) };
  }
  async open(chatId: number, messageId: number): Promise<void> {
    if (this.stopped || this.mutating || !this.allowed() || !exactId(chatId) || !exactId(messageId) || messageId <= 0) throw new Error('当前无法核对取消定时消息');
    const scope = this.state.scope + 1; this.identity = ''; this.reviewedAt = 0;
    this.state = { ...emptyScheduledCancel(scope), active: true, chatId, messageId, sources: [0], loading: true }; this.changed(); const revision = this.revision;
    try {
      const target = await this.target(scope); this.guard(scope);
      if (revision !== this.revision) throw new Error('核对期间消息已变化');
      this.identity = target.identity; this.reviewedAt = this.now();
      this.state.title = String(target.chat.title); this.state.text = scheduledPreview(target.message).text; this.state.schedule = messageSchedule(target.message);
      this.state.sources = [target.chat.has_protected_content === false && target.message.can_be_saved === true ? chatId : 0]; this.state.canCancel = target.permitted; this.state.status = 'ready'; this.state.error = target.permitted ? '' : '当前没有取消此定时消息的权限';
    } catch (_) { if (this.owns(scope)) { this.state.title = ''; this.state.text = ''; this.state.schedule = undefined; this.state.sources = [0]; this.state.canCancel = false; this.state.status = 'stale'; this.state.error = '原消息、权限或账号无法确认，请重新核对'; } }
    finally { if (this.owns(scope)) { this.state.loading = false; this.changed(); } }
  }
  async confirm(scope: number): Promise<void> {
    this.guard(scope);
    if (!this.state.canCancel || this.state.loading || this.state.busy || this.mutating || this.state.status !== 'ready' || !this.identity) throw new Error('请重新核对当前定时消息');
    const chatId = this.state.chatId, messageId = this.state.messageId, identity = this.identity, revision = this.revision; let dispatched = false;
    this.state.busy = true; this.state.error = ''; this.mutating = true; this.changed();
    try {
      const target = await this.target(scope); this.guard(scope);
      if (!target.permitted || target.identity !== identity || revision !== this.revision || this.now() < this.reviewedAt || this.now() - this.reviewedAt > 60000) throw new Error('来源、状态、权限或确认时间已变化');
      this.state.canCancel = false; dispatched = true;
      const response = await this.client.request('deleteMessages', { chat_id: chatId, message_ids: [messageId], revoke: true }); this.guard(scope);
      if (response['@type'] !== 'ok') throw new Error('取消请求回执无法确认');
      await this.account(scope); const readRevision = this.revision;
      const rows = queueRows(await this.client.request('getChatScheduledMessages', { chat_id: chatId }), chatId); this.guard(scope); await this.account(scope);
      if (readRevision !== this.revision || rows.some(row => row.id === messageId)) throw new Error('消息仍在队列或回读已变化');
      this.state.status = 'removed'; this.state.error = '';
    } catch (_) { if (this.owns(scope)) { this.state.canCancel = false; this.state.status = dispatched ? 'unconfirmed' : 'stale'; this.state.error = dispatched ? '取消请求可能已提交，队列结果未确认。请返回队列刷新检查，不会自动重试。' : '消息、权限或确认时间已变化，请重新核对'; } }
    finally { this.mutating = false; if (this.owns(scope)) { this.state.busy = false; this.changed(); } }
  }
  close(scope: number): void { if (scope === this.state.scope) { this.state = emptyScheduledCancel(scope + 1); this.identity = ''; this.reviewedAt = 0; this.changed(); } }
  suspend(): void { this.close(this.state.scope); }
  stop(): void { if (!this.stopped) { this.suspend(); this.owner = 0; this.stopped = true; this.unsubscribe(); this.listeners.clear(); } }
}
