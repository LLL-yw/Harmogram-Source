import { asObject } from './Models';
import type { TdObject } from './Models';
import { decodePoll, copyPoll } from './PollModels';
import type { PollSummary } from './PollModels';
import { TdClient } from './TdClient';
import { ChatStore } from './ChatStore';
export interface PollVoteSnapshot { scope: number; chatId: number; messageId: number; poll?: PollSummary; selected: number[]; loading: boolean; busy: boolean; loaded: boolean; stale: boolean; canSubmit: boolean; status: 'idle' | 'ready' | 'accepted' | 'unconfirmed'; error: string; }
export function emptyPollVote(scope: number = 0): PollVoteSnapshot { return { scope, chatId: 0, messageId: 0, selected: [], loading: false, busy: false, loaded: false, stale: false, canSubmit: false, status: 'idle', error: '' }; }
const choices = (poll: PollSummary): number[] => poll.options.filter(option => option.chosen).map(option => option.index).sort((a, b) => a - b);
const same = (a: number[], b: number[]): boolean => a.length === b.length && a.every((value, index) => value === b[index]);
export function pollVoteSignature(poll: PollSummary): string {
  return JSON.stringify([poll.id, poll.question, poll.kind, poll.closed, poll.multiple, poll.revoting, poll.anonymous, poll.restriction, poll.closeDate, poll.flagsKnown, poll.orderKnown, poll.order,
    poll.options.map(option => [option.id, option.text, option.hasMedia, option.chosen, option.pending])]);
}
export function pollVoteShape(poll: PollSummary): string { return JSON.stringify([poll.id, poll.question, poll.kind, poll.closed, poll.multiple, poll.revoting, poll.anonymous, poll.restriction, poll.closeDate, poll.flagsKnown, poll.orderKnown, poll.order, poll.options.map(option => [option.id, option.text, option.hasMedia])]); }
interface PollTarget { raw: TdObject; poll: PollSummary; reason: string; }
export class PollVoting {
  private state: PollVoteSnapshot = emptyPollVote();
  private client: TdClient;
  private store: ChatStore;
  private allowed: () => boolean;
  private now: () => number;
  private loadedAt: number = 0;
  private mutating: boolean = false;
  private stopped: boolean = false;
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  constructor(client: TdClient, store: ChatStore, allowed: () => boolean, now: () => number = Date.now) {
    this.client = client; this.store = store; this.allowed = allowed; this.now = now;
    this.unsubscribe = client.subscribe(update => {
      if (this.stopped) return;
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') { this.suspend(); return; }
      if (update['@type'] === 'updatePoll') {
        const poll = this.store.polls.receive(update.poll);
        if (poll && this.state.poll?.id === poll.id) {
          const changed = pollVoteSignature(poll) !== pollVoteSignature(this.state.poll);
          this.state.poll = poll;
          if (changed && !this.state.busy && this.state.status === 'ready') { this.state.stale = true; this.state.canSubmit = false; this.state.error = '投票内容或状态已变化，请刷新后重新核对'; }
          if (changed && !this.state.busy && this.state.status === 'accepted') { this.state.selected = choices(poll); this.state.status = 'idle'; this.state.stale = true; this.state.canSubmit = false; this.state.error = '投票已再次变化，请刷新查看当前选择'; }
          this.changed();
        }
      }
      if (update['@type'] === 'updateDeleteMessages' && update.is_permanent === true && update.chat_id === this.state.chatId && Array.isArray(update.message_ids) && update.message_ids.includes(this.state.messageId)) {
        this.state.stale = true; this.state.canSubmit = false; this.state.error = '原投票消息已删除'; this.changed();
      }
    });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  snapshot(): PollVoteSnapshot { return { ...this.state, selected: this.state.selected.slice(), poll: this.state.poll ? copyPoll(this.state.poll) : undefined }; }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  private owns(scope: number): boolean { return !this.stopped && this.state.scope === scope; }
  private guard(scope: number): void { if (!this.owns(scope) || !this.allowed()) throw new Error('投票页面或授权状态已变化，请重新打开'); }
  private reason(raw: TdObject, poll: PollSummary): string {
    if (poll.kind !== 'regular' && poll.kind !== 'quiz') return '此投票类型暂不支持提交';
    if (poll.kind === 'quiz' && (typeof poll.multiple !== 'boolean' || typeof poll.revoting !== 'boolean')) return '测验设置暂无法确认';
    if (!poll.flagsKnown || !poll.orderKnown || poll.closed !== false) return poll.closed ? '投票已结束' : '投票状态暂无法确认';
    if (poll.restriction || raw.vote_restriction_reason !== null) return '当前投票受参与条件限制，暂不能提交';
    if (raw.members_only !== false || !Array.isArray(raw.country_codes) || raw.country_codes.length) return '当前仅支持无成员或地区限制的普通投票';
    if (poll.options.some(option => !option.id || option.hasMedia) || new Set(poll.options.map(option => option.id)).size !== poll.options.length) return '此投票的选项类型暂不支持提交';
    if (poll.options.some(option => option.pending)) return '已有选项正在提交，请稍后刷新';
    if (poll.closeDate && poll.closeDate * 1000 <= this.now()) return '投票已到关闭时间，请刷新';
    if (!poll.revoting && choices(poll).length) return poll.kind === 'quiz' ? '此测验已提交，不能改票或撤回' : '此投票不允许再次修改选择';
    return '';
  }
  private async target(chatId: number, messageId: number, scope: number): Promise<PollTarget> {
    this.guard(scope);
    if (this.store.isDeleted(chatId, messageId)) throw new Error('原投票消息已删除');
    const [message, chat] = await Promise.all([this.client.request('getMessage', { chat_id: chatId, message_id: messageId }), this.client.request('getChat', { chat_id: chatId })]);
    this.guard(scope);
    if (this.state.stale || this.store.isDeleted(chatId, messageId)) throw new Error('原投票消息已变化或删除');
    if (message['@type'] !== 'message' || message.chat_id !== chatId || message.id !== messageId || message.sending_state != null || message.scheduling_state != null || message.self_destruct_type != null || message.ephemeral_content != null || message.self_destruct_in != null && message.self_destruct_in !== 0) throw new Error('原投票消息不可用或尚未发送');
    const kind = asObject(chat.type)['@type'];
    if (chat['@type'] !== 'chat' || chat.id !== chatId || !['chatTypePrivate', 'chatTypeBasicGroup', 'chatTypeSupergroup'].includes(kind)) throw new Error('此聊天暂不支持投票提交');
    if (kind === 'chatTypePrivate' && asObject(chat.block_list)['@type'] === 'blockListMain') throw new Error('请先解除屏蔽再参与私聊投票');
    const content = asObject(message.content), raw = asObject(content.poll), poll = content['@type'] === 'messagePoll' ? decodePoll(raw) : undefined;
    if (!poll) throw new Error('原消息不再是有效投票');
    if (content.media != null) throw new Error('带媒体的投票暂不支持在此页提交');
    return { raw, poll, reason: this.reason(raw, poll) };
  }
  async open(chatId: number, messageId: number): Promise<void> {
    if (this.mutating) throw new Error('投票正在检查或确认，请稍后再打开');
    if (this.stopped || !this.allowed() || !Number.isSafeInteger(chatId) || !chatId || !Number.isSafeInteger(messageId) || messageId <= 0) throw new Error('当前不能打开投票');
    const scope = this.state.scope + 1; this.state = { ...emptyPollVote(scope), chatId, messageId, loading: true }; this.changed();
    try {
      const target = await this.target(chatId, messageId, scope); this.guard(scope); this.loadedAt = this.now(); const current = this.store.polls.resolve(target.poll);
      const changed = pollVoteSignature(current) !== pollVoteSignature(target.poll); this.state.poll = current; this.state.selected = choices(current); this.state.loaded = true;
      this.state.canSubmit = !target.reason && !changed; this.state.stale = changed; this.state.status = 'ready'; this.state.error = changed ? '投票读取与实时更新不同，请稍后刷新' : target.reason;
    }
    catch (_) { if (this.owns(scope)) { this.state.error = '投票加载失败，请检查状态后刷新'; this.state.canSubmit = false; } }
    finally { if (this.owns(scope)) { this.state.loading = false; this.changed(); } }
  }
  async refresh(scope: number): Promise<void> { if (!this.owns(scope) || this.state.busy || this.state.loading) return; await this.open(this.state.chatId, this.state.messageId); }
  select(scope: number, index: number): void {
    this.guard(scope); const poll = this.state.poll;
    if (!poll || !this.state.canSubmit || this.state.loading || this.state.busy || this.state.status !== 'ready' || this.state.stale || !Number.isSafeInteger(index) || index < 0 || index >= poll.options.length) throw new Error('当前不能选择此投票选项');
    this.state.selected = poll.multiple ? this.state.selected.includes(index) ? this.state.selected.filter(value => value !== index) : this.state.selected.concat([index]).sort((a, b) => a - b) : [index]; this.state.error = ''; this.changed();
  }
  retract(scope: number): void {
    this.guard(scope);
    if (!this.state.poll?.revoting || !this.state.canSubmit || this.state.loading || this.state.busy || this.state.status !== 'ready' || this.state.stale) throw new Error('当前不能撤回选择');
    this.state.selected = []; this.state.error = ''; this.changed();
  }
  async confirm(scope: number): Promise<void> {
    this.guard(scope); const poll = this.state.poll;
    if (!poll || !this.state.loaded || !this.state.canSubmit || this.state.stale || this.state.loading || this.state.busy || this.mutating || this.state.status !== 'ready') throw new Error('请刷新投票后重新确认');
    const selected = this.state.selected.slice(), signature = pollVoteSignature(poll), chatId = this.state.chatId, messageId = this.state.messageId;
    if (same(selected, choices(poll))) { this.state.error = '选择未变化，无需提交'; this.changed(); return; }
    this.state.busy = true; this.state.error = ''; this.mutating = true; this.changed(); let dispatched = false;
    try {
      const fresh = await this.target(chatId, messageId, scope); this.guard(scope);
      if (fresh.reason || pollVoteSignature(fresh.poll) !== signature || !this.state.poll || pollVoteSignature(this.state.poll) !== signature || pollVoteSignature(this.store.polls.resolve(fresh.poll)) !== signature || this.now() < this.loadedAt || this.now() - this.loadedAt > 60000) { this.state.poll = this.store.polls.resolve(fresh.poll); this.state.selected = choices(this.state.poll); this.state.stale = true; this.state.canSubmit = false; this.state.error = fresh.reason || '投票内容、选择或确认时间已变化，请刷新后重新核对'; return; }
      if (selected.some(index => !Number.isSafeInteger(index) || index < 0 || index >= fresh.poll.options.length) || !fresh.poll.multiple && selected.length > 1 || !selected.length && !fresh.poll.revoting) throw new Error('投票选择无效');
      dispatched = true;
      const response = await this.client.request('setPollAnswer', { chat_id: chatId, message_id: messageId, option_ids: selected }); this.guard(scope);
      if (response['@type'] !== 'ok') throw new Error('投票请求未确认');
      const version = this.store.polls.version(poll.id), result = await this.target(chatId, messageId, scope); this.guard(scope);
      if (result.poll.id !== poll.id) throw new Error('原投票已变化');
      const actual = this.store.confirmPoll(result.raw, version);
      if (!actual || pollVoteShape(actual) !== pollVoteShape(fresh.poll) || actual.options.some(option => option.pending) || !same(choices(actual), selected)) throw new Error('投票选择未能回读确认');
      this.state.poll = actual; this.state.selected = choices(actual); this.state.status = 'accepted'; this.state.canSubmit = false; this.state.stale = false; this.state.error = '';
    } catch (_) {
      if (this.owns(scope)) { this.state.status = dispatched ? 'unconfirmed' : 'idle'; this.state.canSubmit = false; this.state.error = dispatched ? '投票可能已提交，结果未确认。请刷新检查，不会自动重试。' : '投票检查失败，请刷新后重新确认'; }
    } finally { this.mutating = false; if (this.owns(scope)) { this.state.busy = false; this.changed(); } }
  }
  close(scope: number): void { if (this.state.scope === scope) { this.state = emptyPollVote(scope + 1); this.changed(); } }
  suspend(): void { this.close(this.state.scope); }
  stop(): void { this.suspend(); this.stopped = true; this.unsubscribe(); this.listeners.clear(); }
}
