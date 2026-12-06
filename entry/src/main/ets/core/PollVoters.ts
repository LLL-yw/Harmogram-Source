import { asObject } from './Models';
import type { TdObject } from './Models';
import { copyPoll, decodePoll, pollCanViewVoters } from './PollModels';
import type { PollSummary } from './PollModels';
import type { TdClient } from './TdClient';
import type { ChatStore } from './ChatStore';
import type { SocialService } from './SocialService';
export interface PollVoter { key: string; kind: 'user' | 'chat'; id: number; date: number; name: string; username: string; }
export interface PollVotersSnapshot { scope: number; chatId: number; messageId: number; poll?: PollSummary; selected: number; voters: PollVoter[]; total: number; offset: number; loading: boolean; busy: boolean; permitted: boolean; stale: boolean; exhausted: boolean; limited: boolean; error: string; }
export function emptyPollVoters(scope: number = 0): PollVotersSnapshot { return { scope, chatId: 0, messageId: 0, selected: -1, voters: [], total: 0, offset: 0, loading: false, busy: false, permitted: false, stale: false, exhausted: false, limited: false, error: '' }; }
// total_count is approximate. A short page is not an end marker; TDLib may choose a smaller page.
export function pollVoterPage(value: unknown): { total: number; voters: PollVoter[] } {
  const raw = asObject(value);
  if (raw['@type'] !== 'pollVoters' || !Number.isInteger(raw.total_count) || Number(raw.total_count) < 0 || Number(raw.total_count) > 2147483647 || !Array.isArray(raw.voters) || raw.voters.length > 20) throw new Error('投票者分页结果无效');
  const voters: PollVoter[] = [];
  for (const value of raw.voters) {
    const row = asObject(value), sender = asObject(row.voter_id), user = sender['@type'] === 'messageSenderUser', id = user ? sender.user_id : sender.chat_id;
    if (row['@type'] !== 'pollVoter' || !['messageSenderUser', 'messageSenderChat'].includes(sender['@type']) || !Number.isSafeInteger(id) || !id || user && Number(id) <= 0 || !Number.isInteger(row.date) || Number(row.date) < 0 || Number(row.date) > 2147483647) throw new Error('投票者身份或时间无效');
    voters.push({ key: `${user ? 'user' : 'chat'}:${id}`, kind: user ? 'user' : 'chat', id: Number(id), date: Number(row.date), name: '', username: '' });
  }
  return { total: Number(raw.total_count), voters };
}
export function pollVotersIdentity(poll: PollSummary): string { return JSON.stringify([poll.id, poll.question, poll.kind, poll.anonymous, poll.canGetVoters, poll.resultsVisible, poll.order, poll.options.map(o => [o.id, o.text, o.hasMedia])]); }
export class PollVoters {
  private state: PollVotersSnapshot = emptyPollVoters();
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  private stopped: boolean = false;
  private work: number = 0;
  private flight: Promise<void> | undefined;
  private client: TdClient;
  private store: ChatStore;
  private social: SocialService;
  private allowed: () => boolean;
  constructor(client: TdClient, store: ChatStore, social: SocialService, allowed: () => boolean) {
    this.client = client; this.store = store; this.social = social; this.allowed = allowed;
    this.unsubscribe = client.subscribe(update => {
      if (this.stopped) return;
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') { this.suspend(); return; }
      if (update['@type'] === 'updatePoll' && this.state.poll && asObject(update.poll).id === this.state.poll.id) this.invalidate('投票已变化，请刷新后重新选择选项');
      if (update['@type'] === 'updateMessageContent' && update.chat_id === this.state.chatId && update.message_id === this.state.messageId) this.invalidate('原投票内容已变化，请刷新');
      if (update['@type'] === 'updateDeleteMessages' && update.chat_id === this.state.chatId && Array.isArray(update.message_ids) && update.message_ids.includes(this.state.messageId)) this.invalidate('原投票消息已删除');
    });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  snapshot(): PollVotersSnapshot { return { ...this.state, poll: this.state.poll ? copyPoll(this.state.poll) : undefined, voters: this.state.voters.map(v => ({ ...v })) }; }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  private guard(scope: number): void { if (this.stopped || scope !== this.state.scope || !this.allowed()) throw new Error('投票页面或授权已变化'); }
  private current(scope: number, work: number): boolean { return !this.stopped && scope === this.state.scope && work === this.work; }
  private invalidate(error: string): void { ++this.work; this.flight = undefined; this.state = { ...this.state, voters: [], total: 0, offset: 0, busy: false, loading: false, permitted: false, stale: true, error }; this.changed(); }
  private async target(scope: number): Promise<PollSummary> {
    this.guard(scope); const { chatId, messageId } = this.state;
    if (this.store.isDeleted(chatId, messageId)) throw new Error('原投票消息已删除');
    const [message, chat] = await Promise.all([this.client.request('getMessage', { chat_id: chatId, message_id: messageId }), this.client.request('getChat', { chat_id: chatId })]); this.guard(scope);
    if (this.state.stale || this.store.isDeleted(chatId, messageId) || message['@type'] !== 'message' || message.chat_id !== chatId || message.id !== messageId || message.sending_state != null || message.scheduling_state != null || message.self_destruct_type != null || message.ephemeral_content != null || message.self_destruct_in != null && message.self_destruct_in !== 0) throw new Error('原投票消息不可用');
    if (chat['@type'] !== 'chat' || chat.id !== chatId || !['chatTypePrivate', 'chatTypeBasicGroup', 'chatTypeSupergroup'].includes(asObject(chat.type)['@type']) || asObject(chat.type).is_channel === true || chat.is_direct_messages_group === true || message.topic_id != null) throw new Error('此聊天或话题暂不支持投票者列表');
    const content = asObject(message.content), poll = content['@type'] === 'messagePoll' && content.media == null ? decodePoll(content.poll) : undefined;
    if (!poll || !pollCanViewVoters(poll)) throw new Error('此投票未开放公开投票者列表');
    const current = this.store.polls.resolve(poll);
    if (!pollCanViewVoters(current) || pollVotersIdentity(current) !== pollVotersIdentity(poll)) throw new Error('投票实时状态与回读不一致，请刷新');
    return current;
  }
  async open(chatId: number, messageId: number): Promise<void> {
    if (this.stopped || !this.allowed() || !Number.isSafeInteger(chatId) || !chatId || !Number.isSafeInteger(messageId) || messageId <= 0) throw new Error('当前不能读取投票者');
    const scope = this.state.scope + 1, work = ++this.work; this.flight = undefined; this.state = { ...emptyPollVoters(scope), chatId, messageId, loading: true }; this.changed();
    try { const poll = await this.target(scope); if (this.current(scope, work)) this.state = { ...this.state, poll, permitted: true, error: '' }; }
    catch (error) { if (this.current(scope, work)) this.state.error = error instanceof Error ? error.message : '投票读取失败'; }
    finally { if (this.current(scope, work)) { this.state.loading = false; this.changed(); } }
  }
  async select(scope: number, index: number): Promise<void> {
    this.guard(scope);
    if (this.state.busy || this.state.loading || !this.state.permitted || this.state.stale || !this.state.poll || !Number.isInteger(index) || index < 0 || index >= this.state.poll.options.length) throw new Error('请刷新后重新选择选项');
    this.state = { ...this.state, selected: index, voters: [], total: 0, offset: 0, exhausted: false, limited: false, error: '' }; await this.more(scope);
  }
  more(scope: number): Promise<void> {
    this.guard(scope); if (this.flight) return this.flight;
    if (this.state.busy) return Promise.reject(new Error('请等待当前投票者检查完成'));
    if (!this.state.permitted || this.state.stale || this.state.selected < 0 || this.state.exhausted || this.state.limited || !this.state.poll) return Promise.resolve();
    const work = ++this.work, identity = pollVotersIdentity(this.state.poll), chatId = this.state.chatId, messageId = this.state.messageId, index = this.state.selected, offset = this.state.offset;
    this.state.busy = true; this.state.error = ''; this.changed();
    const job = (async (): Promise<void> => {
      try {
        const fresh = await this.target(scope); if (!this.current(scope, work)) return;
        if (pollVotersIdentity(fresh) !== identity) throw new Error('投票内容或权限已变化，请刷新');
        const version = this.store.polls.version(fresh.id), raw = await this.client.request('getPollVoters', { chat_id: chatId, message_id: messageId, option_id: index, offset, limit: 20 });
        this.guard(scope); if (!this.current(scope, work)) return;
        const page = pollVoterPage(raw), seen = new Set(this.state.voters.map(v => v.key)), pending: PollVoter[] = [];
        for (const voter of page.voters) if (!seen.has(voter.key) && this.state.voters.length + pending.length < 200) { seen.add(voter.key); pending.push(voter); }
        for (let i = 0; i < pending.length && this.current(scope, work); i += 4) await Promise.all(pending.slice(i, i + 4).map(voter => this.describe(voter)));
        this.guard(scope); if (!this.current(scope, work)) return;
        if (this.store.polls.version(fresh.id) !== version) throw new Error('投票更新后需重新查询');
        const voters = this.state.voters.concat(pending), next = offset + page.voters.length;
        this.state = { ...this.state, voters, total: page.total, offset: next, exhausted: page.voters.length === 0, limited: voters.length >= 200 || next >= 1000 };
      } catch (error) { if (this.current(scope, work)) this.state = { ...this.state, voters: [], total: 0, offset: 0, permitted: false, stale: true, error: error instanceof Error ? error.message : '投票者读取失败，请刷新' }; }
      finally { if (this.current(scope, work)) { this.state.busy = false; this.flight = undefined; this.changed(); } }
    })(); this.flight = job; return job;
  }
  private async describe(voter: PollVoter): Promise<void> {
    try { if (voter.kind === 'user') { const user = await this.social.user(voter.id); voter.name = user.name; voter.username = user.username; }
      else voter.name = this.store.getChat(voter.id)?.title || (await this.social.chat(voter.id)).title || '聊天身份'; }
    catch (_) { voter.name = voter.kind === 'user' ? `未加载的用户 #${voter.id}` : `聊天身份 #${voter.id}`; }
  }
  async user(scope: number, key: string): Promise<number> {
    this.guard(scope); const row = this.state.voters.find(voter => voter.key === key && voter.kind === 'user'), poll = this.state.poll;
    if (!row || !poll || !this.state.permitted || this.state.busy || this.state.loading || this.state.stale) throw new Error('请刷新后重新选择投票者');
    const work = ++this.work, identity = pollVotersIdentity(poll); this.state.busy = true; this.state.error = ''; this.changed();
    try {
      const fresh = await this.target(scope); this.guard(scope);
      if (!this.current(scope, work) || pollVotersIdentity(fresh) !== identity || !this.state.voters.some(voter => voter.key === key && voter.kind === 'user' && voter.id === row.id)) throw new Error('投票者列表来源已变化');
      return row.id;
    } catch (error) {
      if (this.current(scope, work)) this.invalidate('投票者来源或权限已变化，请刷新后重试');
      throw error;
    } finally { if (this.current(scope, work)) { this.state.busy = false; this.changed(); } }
  }
  close(scope: number): void { if (scope === this.state.scope) { ++this.work; this.flight = undefined; this.state = emptyPollVoters(scope + 1); this.changed(); } }
  suspend(): void { this.close(this.state.scope); }
  stop(): void { this.suspend(); this.stopped = true; this.unsubscribe(); this.listeners.clear(); }
}
