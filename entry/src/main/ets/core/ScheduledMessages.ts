import { asObject } from './Models';
import type { TdObject } from './Models';
import { messageSchedule, isScheduledMessage } from './MessageSchedule';
import type { MessageSchedule } from './MessageSchedule';
import { TdClient } from './TdClient';

export interface ScheduledRow { id: number; text: string; kind: string; schedule: MessageSchedule; canSave: boolean; }
export interface ScheduledSnapshot { scope: number; active: boolean; chatId: number; title: string; rows: ScheduledRow[]; sources: number[]; loading: boolean; received: boolean; limited: boolean; loaded: number; error: string; }
export function emptyScheduled(scope: number = 0): ScheduledSnapshot { return { scope, active: false, chatId: 0, title: '', rows: [], sources: [], loading: false, received: false, limited: false, loaded: 0, error: '' }; }
const exactId = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value !== 0;
export function scheduledPreview(raw: TdObject): { text: string; kind: string } {
  const content = asObject(raw.content), type = content['@type'];
  const kind = type === 'messageText' ? '文字' : type === 'messagePhoto' ? '图片' : type === 'messageVideo' ? '视频' : type === 'messageDocument' ? '文件' : type === 'messageAudio' ? '音乐' : type === 'messageVoiceNote' ? '语音' : type === 'messagePoll' ? '投票' : '其他消息';
  const formatted = asObject(type === 'messageText' ? content.text : ['messagePhoto', 'messageVideo', 'messageDocument', 'messageAudio', 'messageVoiceNote'].includes(type) ? content.caption : undefined);
  const text = formatted['@type'] === 'formattedText' && typeof formatted.text === 'string' ? Array.from(formatted.text.slice(0, 1100)).slice(0, 500).join('').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '') : '';
  return { text: text || `${kind} · 仅显示类型`, kind };
}
// This actor never merges messages, reads them, downloads media or mutates scheduling.
export class ScheduledMessages {
  private state: ScheduledSnapshot = emptyScheduled();
  private owner: number = 0;
  private mode: boolean;
  private stopped: boolean = false;
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  private client: TdClient;
  private allowed: () => boolean;
  constructor(client: TdClient, allowed: () => boolean) {
    this.client = client; this.allowed = allowed; this.mode = client.synthetic;
    this.unsubscribe = client.subscribe(update => {
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') { this.owner = 0; this.suspend(); return; }
      if (!this.state.active) return;
      const message = asObject(update.message), chatId = update.chat_id ?? message.chat_id ?? asObject(update.chat).id;
      if (chatId !== this.state.chatId) return;
      const type = update['@type'];
      if (['updateNewChat', 'updateChatTitle', 'updateChatHasProtectedContent', 'updateChatHasScheduledMessages', 'updateNewMessage', 'updateMessageSendSucceeded', 'updateMessageSendFailed', 'updateDeleteMessages'].includes(type) || ['updateMessageContent', 'updateMessageEdited'].includes(type) && (this.state.loading || this.state.rows.some(row => row.id === update.message_id))) {
        const scope = this.state.scope + 1, target = this.state.chatId;
        this.state = { ...emptyScheduled(scope), active: true, chatId: target, sources: [0], error: '定时消息或会话已变化，请刷新' }; this.changed();
      }
    });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  snapshot(): ScheduledSnapshot { return { ...this.state, sources: this.state.sources.slice(), rows: this.state.rows.map(row => ({ ...row, schedule: { ...row.schedule } })) }; }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  private owns(scope: number): boolean { return !this.stopped && this.state.active && this.state.scope === scope; }
  private guard(scope: number): void { if (!this.owns(scope) || !this.allowed() || this.mode !== this.client.synthetic) throw new Error('定时队列页面或授权状态已变化'); }
  private async account(scope: number): Promise<void> {
    this.guard(scope); const user = await this.client.request('getMe'); this.guard(scope);
    if (user['@type'] !== 'user' || !exactId(user.id) || user.id <= 0 || this.owner && this.owner !== user.id) { this.owner = 0; this.close(scope); throw new Error('账号无法确认，请重新打开定时队列'); }
    this.owner = user.id;
  }
  async open(chatId: number): Promise<void> {
    if (this.stopped || !this.allowed() || !exactId(chatId)) throw new Error('当前无法读取定时消息');
    const scope = this.state.scope + 1;
    // Unknown source protection is bound before any fresh title/content is published.
    this.state = { ...emptyScheduled(scope), active: true, chatId, sources: [0], loading: true }; this.changed();
    try {
      await this.account(scope);
      const chat = await this.client.request('getChat', { chat_id: chatId }); this.guard(scope);
      const type = asObject(chat.type)['@type'];
      if (chat['@type'] !== 'chat' || chat.id !== chatId || typeof chat.title !== 'string' || !chat.title.trim() || chat.title.length > 512 || /[\u0000-\u001f\u007f]/.test(chat.title) || !['chatTypePrivate', 'chatTypeBasicGroup', 'chatTypeSupergroup'].includes(type) || typeof chat.has_protected_content !== 'boolean') throw new Error('会话来源或内容保护暂无法确认');
      const page = await this.client.request('getChatScheduledMessages', { chat_id: chatId }); this.guard(scope);
      if (page['@type'] !== 'messages' || !Array.isArray(page.messages) || page.messages.length > 1000 || typeof page.total_count !== 'number' || !Number.isInteger(page.total_count) || page.total_count < 0 || page.total_count > 2147483647) throw new Error('定时队列无效或超过本地读取上限');
      const rows: ScheduledRow[] = []; let previous = Infinity;
      for (const value of page.messages) {
        const raw = asObject(value);
        if (raw['@type'] !== 'message' || raw.chat_id !== chatId || !exactId(raw.id) || raw.id <= 0 || raw.id >= previous || !isScheduledMessage(raw)) throw new Error('定时消息来源、状态或顺序无法确认');
        previous = raw.id;
        if (rows.length < 100) rows.push({ id: raw.id, ...scheduledPreview(raw), schedule: messageSchedule(raw), canSave: raw.can_be_saved === true });
      }
      await this.account(scope); this.guard(scope);
      this.state = { ...this.state, title: chat.title, rows, received: true, loaded: page.messages.length, limited: page.messages.length > 100, sources: [chat.has_protected_content === false && rows.every(row => row.canSave) ? chatId : 0], error: '' };
    } catch (error) {
      if (this.owns(scope)) this.state = { ...emptyScheduled(scope), active: true, chatId, sources: [0], error: error instanceof Error ? error.message : '定时消息读取失败' };
    } finally { if (this.owns(scope)) { this.state.loading = false; this.changed(); } }
  }
  close(scope: number): void { if (scope === this.state.scope) { this.state = emptyScheduled(scope + 1); this.changed(); } }
  suspend(): void { this.close(this.state.scope); }
  stop(): void { if (!this.stopped) { this.suspend(); this.owner = 0; this.stopped = true; this.unsubscribe(); this.listeners.clear(); } }
}
