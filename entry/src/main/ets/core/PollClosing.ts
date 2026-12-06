import { asObject } from './Models';
import type { TdObject } from './Models';
import { decodePoll, copyPoll } from './PollModels';
import type { PollSummary } from './PollModels';
import { TdClient } from './TdClient';
import { ChatStore } from './ChatStore';
export interface PollCloseSnapshot { scope: number; chatId: number; messageId: number; poll?: PollSummary; loading: boolean; busy: boolean; canClose: boolean; stale: boolean; status: 'idle' | 'ready' | 'accepted' | 'unconfirmed'; error: string; }
export function emptyPollClose(scope: number = 0): PollCloseSnapshot { return { scope, chatId: 0, messageId: 0, loading: false, busy: false, canClose: false, stale: false, status: 'idle', error: '' }; }
// Participant counts and selections may change while the owner reviews closing.
export function pollClosingIdentity(poll: PollSummary): string { return JSON.stringify([poll.id, poll.question, poll.kind, poll.anonymous, poll.multiple, poll.orderKnown, poll.order, poll.options.map(option => [option.id, option.text, option.hasMedia])]); }
interface ClosingTarget { raw: TdObject; poll: PollSummary; permitted: boolean; }
export class PollClosing {
  private state: PollCloseSnapshot = emptyPollClose();
  private loadedAt: number = 0;
  private mutating: boolean = false;
  private stopped: boolean = false;
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  private client: TdClient;
  private store: ChatStore;
  private allowed: () => boolean;
  private now: () => number;
  constructor(client: TdClient, store: ChatStore, allowed: () => boolean, now: () => number = Date.now) {
    this.client = client; this.store = store; this.allowed = allowed; this.now = now;
    this.unsubscribe = client.subscribe(update => {
      if (this.stopped) return;
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') { this.suspend(); return; }
      if (update['@type'] === 'updatePoll') {
        const poll = store.polls.receive(update.poll);
        if (poll && this.state.poll?.id === poll.id) {
          const invalid = pollClosingIdentity(poll) !== pollClosingIdentity(this.state.poll) || poll.closed !== this.state.poll.closed;
          this.state.poll = poll;
          if (invalid && !this.state.busy) { this.state.canClose = false; this.state.stale = true; this.state.status = 'idle'; this.state.error = poll.closed ? '投票已结束，请刷新查看' : '投票内容已变化，请刷新后重新核对'; }
          this.changed();
        }
      }
      if (update['@type'] === 'updateDeleteMessages' && update.is_permanent === true && update.chat_id === this.state.chatId && Array.isArray(update.message_ids) && update.message_ids.includes(this.state.messageId)) { this.state.canClose = false; this.state.stale = true; this.state.error = '原投票消息已删除'; this.changed(); }
    });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  snapshot(): PollCloseSnapshot { return { ...this.state, poll: this.state.poll ? copyPoll(this.state.poll) : undefined }; }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  private owns(scope: number): boolean { return !this.stopped && scope === this.state.scope; }
  private guard(scope: number): void { if (!this.owns(scope) || !this.allowed()) throw new Error('投票页面或授权状态已变化'); }
  private async target(chatId: number, messageId: number, scope: number, permission: boolean): Promise<ClosingTarget> {
    this.guard(scope);
    if (this.store.isDeleted(chatId, messageId)) throw new Error('原投票消息已删除');
    const [message, chat, properties] = await Promise.all([
      this.client.request('getMessage', { chat_id: chatId, message_id: messageId }),
      this.client.request('getChat', { chat_id: chatId }),
      permission ? this.client.request('getMessageProperties', { chat_id: chatId, message_id: messageId }) : Promise.resolve({} as TdObject)
    ]);
    this.guard(scope);
    if (this.state.stale || this.store.isDeleted(chatId, messageId)) throw new Error('原投票消息已变化或删除');
    if (message['@type'] !== 'message' || message.chat_id !== chatId || message.id !== messageId || message.sending_state != null || message.scheduling_state != null || message.self_destruct_type != null || message.ephemeral_content != null || message.self_destruct_in != null && message.self_destruct_in !== 0) throw new Error('原投票消息不可用');
    if (chat['@type'] !== 'chat' || chat.id !== chatId || !['chatTypePrivate', 'chatTypeBasicGroup', 'chatTypeSupergroup'].includes(asObject(chat.type)['@type'])) throw new Error('此聊天暂不支持结束投票');
    const content = asObject(message.content), raw = asObject(content.poll), poll = content['@type'] === 'messagePoll' ? decodePoll(raw) : undefined;
    if (!poll || poll.kind === 'unknown' || !poll.flagsKnown || !poll.orderKnown || poll.closed === undefined) throw new Error('投票状态暂无法确认');
    return { raw, poll, permitted: !permission || properties['@type'] === 'messageProperties' && properties.can_be_edited === true };
  }
  async open(chatId: number, messageId: number): Promise<void> {
    if (this.mutating || this.stopped || !this.allowed() || !Number.isSafeInteger(chatId) || !chatId || !Number.isSafeInteger(messageId) || messageId <= 0) throw new Error('当前不能检查结束投票');
    const scope = this.state.scope + 1; this.state = { ...emptyPollClose(scope), chatId, messageId, loading: true }; this.changed();
    try {
      const target = await this.target(chatId, messageId, scope, true); this.guard(scope); this.loadedAt = this.now();
      const current = this.store.polls.resolve(target.poll), changed = pollClosingIdentity(current) !== pollClosingIdentity(target.poll) || current.closed !== target.poll.closed;
      this.state.poll = current; this.state.status = 'ready'; this.state.stale = changed; this.state.canClose = target.permitted && !changed && current.closed === false;
      this.state.error = changed ? '投票读取与实时更新不同，请刷新' : current.closed ? '投票已经结束，无需再次操作' : !target.permitted ? '当前没有结束此投票的权限' : '';
    } catch (_) { if (this.owns(scope)) { this.state.error = '投票检查失败，请刷新后重试'; this.state.canClose = false; } }
    finally { if (this.owns(scope)) { this.state.loading = false; this.changed(); } }
  }
  async confirm(scope: number): Promise<void> {
    this.guard(scope); const poll = this.state.poll;
    if (!poll || !this.state.canClose || this.state.loading || this.state.busy || this.mutating || this.state.stale || this.state.status !== 'ready') throw new Error('请刷新后重新核对');
    const identity = pollClosingIdentity(poll), chatId = this.state.chatId, messageId = this.state.messageId;
    this.state.busy = true; this.state.error = ''; this.mutating = true; this.changed(); let dispatched = false;
    try {
      const fresh = await this.target(chatId, messageId, scope, true); this.guard(scope); const current = this.store.polls.resolve(fresh.poll);
      if (!fresh.permitted || fresh.poll.closed !== false || current.closed !== false || !this.state.poll || this.state.poll.closed !== false || pollClosingIdentity(this.state.poll) !== identity || pollClosingIdentity(fresh.poll) !== identity || pollClosingIdentity(current) !== identity || this.now() < this.loadedAt || this.now() - this.loadedAt > 60000) { this.state.canClose = false; this.state.stale = true; this.state.error = '权限、投票内容或确认时间已变化，请刷新后重新核对'; return; }
      dispatched = true; const response = await this.client.request('stopPoll', { chat_id: chatId, message_id: messageId, reply_markup: null }); this.guard(scope);
      if (response['@type'] !== 'ok') throw new Error('结束投票请求未确认');
      const version = this.store.polls.version(poll.id), result = await this.target(chatId, messageId, scope, false); this.guard(scope);
      if (pollClosingIdentity(result.poll) !== identity) throw new Error('原投票已变化');
      const actual = this.store.confirmPoll(result.raw, version);
      if (!actual || pollClosingIdentity(actual) !== identity || actual.closed !== true) throw new Error('投票关闭状态未能回读');
      this.state.poll = actual; this.state.status = 'accepted'; this.state.canClose = false; this.state.error = '';
    } catch (_) { if (this.owns(scope)) { this.state.canClose = false; this.state.status = dispatched ? 'unconfirmed' : 'idle'; this.state.error = dispatched ? '结束请求可能已提交，关闭状态未确认。请刷新检查，不会自动重试。' : '检查失败，请刷新后重新确认'; } }
    finally { this.mutating = false; if (this.owns(scope)) { this.state.busy = false; this.changed(); } }
  }
  close(scope: number): void { if (scope === this.state.scope) { this.state = emptyPollClose(scope + 1); this.changed(); } }
  suspend(): void { this.close(this.state.scope); }
  stop(): void { this.suspend(); this.stopped = true; this.unsubscribe(); this.listeners.clear(); }
}
