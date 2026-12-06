import { asObject, decodeMessage } from './Models';
import type { TdObject } from './Models';
import { decodePoll } from './PollModels';
import { TdClient } from './TdClient';
import { ChatStore } from './ChatStore';
import { PollSubmissionJournal } from './PollSubmissionJournal';
import type { PollSubmissionOwner, PollSubmissionMarker } from './PollSubmissionJournal';
export interface PollCreationDraft { question: string; options: string[]; anonymous: boolean; multiple: boolean; revoting: boolean; quiz?: boolean; correct?: number; correctIndices?: number[]; explanation?: string; }
export interface PollCreationSnapshot extends PollCreationDraft { scope: number; chatId: number; title: string; optionLimit: number; loading: boolean; busy: boolean; permitted: boolean; status: 'editing' | 'review' | 'created' | 'unconfirmed'; messageId: number; error: string; }
const freshDraft = (): PollCreationDraft => ({ question: '', options: ['', ''], anonymous: true, multiple: false, revoting: true, quiz: false, correct: -1, correctIndices: [], explanation: '' });
export function emptyPollCreation(scope: number = 0): PollCreationSnapshot { return { ...freshDraft(), scope, chatId: 0, title: '', optionLimit: 0, loading: false, busy: false, permitted: false, status: 'editing', messageId: 0, error: '' }; }
const copyDraft = (draft: PollCreationDraft): PollCreationDraft => ({ question: draft.question, options: draft.options.slice(), anonymous: draft.anonymous, multiple: draft.multiple, revoting: draft.revoting, quiz: draft.quiz === true, correct: draft.correct === undefined ? -1 : draft.correct, correctIndices: Array.isArray(draft.correctIndices) ? draft.correctIndices.slice() : undefined, explanation: draft.explanation || '' });
export function pollCreationDraft(value: PollCreationDraft, limit: number): PollCreationDraft {
  const valid = (text: unknown, max: number): text is string => typeof text === 'string' && !!text.trim() && Array.from(text.trim()).length <= max && !/[\u0000-\u001f\u007f]/.test(text);
  if (!valid(value.question, 255)) throw new Error('问题需要1至255个字符，不能包含换行或控制字符');
  if (!Number.isInteger(limit) || limit < 2 || !Array.isArray(value.options) || value.options.length < 2 || value.options.length > Math.min(10, limit) || value.options.some(option => !valid(option, 100))) throw new Error(`请填写2至${Math.max(2, Math.min(10, limit))}个选项，每项1至100个字符`);
  if (new Set(value.options.map(option => option.trim())).size !== value.options.length) throw new Error('选项不能完全相同');
  if (typeof value.anonymous !== 'boolean' || typeof value.multiple !== 'boolean' || typeof value.revoting !== 'boolean') throw new Error('投票类型无效');
  if (value.quiz !== undefined && typeof value.quiz !== 'boolean') throw new Error('测验类型无效');
  const answers = value.correctIndices === undefined ? value.correct === undefined || value.correct === -1 ? [] : [value.correct] : value.correctIndices;
  if (value.quiz === true && (!Array.isArray(answers) || answers.length < 1 || answers.length > value.options.length || !value.multiple && answers.length !== 1 || answers.some((index, position) => !Number.isInteger(index) || index < 0 || index >= value.options.length || position > 0 && index <= answers[position - 1]))) throw new Error('请选择有效的正确选项；单选测验只能标记一项');
  const explanation = value.explanation === undefined ? '' : value.explanation;
  if (value.quiz === true && (typeof explanation !== 'string' || Array.from(explanation).length > 200 || /[\u0000-\u0009\u000b-\u001f\u007f]/.test(explanation) || (explanation.match(/\n/g) || []).length > 2)) throw new Error('测验解析最多200个字符和2个换行，不能包含其他控制字符');
  return { ...copyDraft(value), question: value.question.trim(), options: value.options.map(option => option.trim()), correct: value.quiz ? answers[0] : -1, correctIndices: value.quiz ? answers.slice() : [], explanation: value.quiz ? explanation : '' };
}
interface PollCreationAccess { title: string; limit: number; }
interface PollCreationPlan { draft: PollCreationDraft; chatId: number; at: number; }
export class PollCreation {
  private state: PollCreationSnapshot = emptyPollCreation();
  private plan: PollCreationPlan | undefined;
  private uncertain = new Map<string, PollCreationDraft>();
  private journal: PollSubmissionJournal | undefined;
  private owner: PollSubmissionOwner | undefined;
  private marker: PollSubmissionMarker | undefined;
  private mutating: boolean = false;
  private stopped: boolean = false;
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  private client: TdClient;
  private store: ChatStore;
  private allowed: () => boolean;
  private now: () => number;
  constructor(client: TdClient, store: ChatStore, allowed: () => boolean, now: () => number = Date.now, journal?: PollSubmissionJournal) {
    this.client = client; this.store = store; this.allowed = allowed; this.now = now; this.journal = journal;
    this.unsubscribe = client.subscribe(update => { if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') this.suspend(); });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  snapshot(): PollCreationSnapshot { return { ...this.state, options: this.state.options.slice(), correctIndices: this.state.correctIndices?.slice() }; }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  private owns(scope: number): boolean { return !this.stopped && scope === this.state.scope; }
  private guard(scope: number): void { if (!this.owns(scope) || !this.allowed()) throw new Error('投票页面或授权状态已变化'); }
  private key(chatId: number, owner: PollSubmissionOwner | undefined = this.owner): string { return owner ? `${owner.mode}:${owner.userId}:${chatId}` : `memory:${chatId}`; }
  private sameOwner(left: PollSubmissionOwner | undefined, right: PollSubmissionOwner | undefined): boolean { return !!left && !!right && left.mode === right.mode && left.userId === right.userId; }
  private async account(scope: number): Promise<PollSubmissionOwner> {
    this.guard(scope); const user = await this.client.request('getMe'); this.guard(scope);
    if (user['@type'] !== 'user' || !Number.isSafeInteger(user.id) || Number(user.id) <= 0) { if (this.owner) this.suspend(); throw new Error('当前账号来源无法确认，请返回后重试'); }
    const owner: PollSubmissionOwner = { mode: this.client.synthetic ? 'demo' : 'live', userId: Number(user.id) };
    if (this.owner && !this.sameOwner(this.owner, owner)) { this.suspend(); throw new Error('当前账号已变化，请返回后重新检查'); }
    return owner;
  }
  private async access(chatId: number, scope: number): Promise<PollCreationAccess> {
    this.guard(scope);
    const [chat, option] = await Promise.all([this.client.request('getChat', { chat_id: chatId }), this.client.request('getOption', { name: 'poll_answer_count_max' })]); this.guard(scope);
    const type = asObject(chat.type), kind = type['@type'];
    if (chat['@type'] !== 'chat' || chat.id !== chatId || !['chatTypeBasicGroup', 'chatTypeSupergroup'].includes(kind) || chat.is_direct_messages_group === true || typeof chat.title !== 'string' || !chat.title.trim()) throw new Error('当前仅支持普通群聊创建投票');
    const id = kind === 'chatTypeBasicGroup' ? type.basic_group_id : type.supergroup_id;
    if (!Number.isSafeInteger(id) || Number(id) <= 0 || kind === 'chatTypeSupergroup' && type.is_channel !== false) throw new Error('频道或未知群类型暂不支持创建投票');
    const group = kind === 'chatTypeBasicGroup' ? await this.client.request('getBasicGroup', { basic_group_id: id }) : await this.client.request('getSupergroup', { supergroup_id: id }); this.guard(scope);
    if (group.id !== id || group['@type'] !== (kind === 'chatTypeBasicGroup' ? 'basicGroup' : 'supergroup') || kind === 'chatTypeBasicGroup' && group.is_active !== true || kind === 'chatTypeSupergroup' && (group.is_channel !== false || group.is_forum !== false || group.is_direct_messages_group !== false)) throw new Error('当前仅支持普通群聊；论坛与频道私信暂不支持创建投票');
    if (kind === 'chatTypeSupergroup' && group.paid_message_star_count !== 0) throw new Error('付费或费用状态未知的群聊暂不支持创建投票');
    const status = asObject(group.status), role = status['@type'], admin = role === 'chatMemberStatusAdministrator', owner = role === 'chatMemberStatusCreator' && status.is_member === true;
    const member = role === 'chatMemberStatusMember' || role === 'chatMemberStatusRestricted' && status.is_member === true;
    const expired = typeof status.member_until_date === 'number' && status.member_until_date > 0 && status.member_until_date * 1000 <= this.now();
    if ((!owner && !admin && !member) || expired || !owner && !admin && (asObject(chat.permissions).can_send_polls !== true || role === 'chatMemberStatusRestricted' && asObject(status.permissions).can_send_polls !== true)) throw new Error('当前没有在此群发送投票的权限');
    const raw = option.value, value = typeof raw === 'string' && /^[1-9]\d{0,8}$/.test(raw) ? Number(raw) : typeof raw === 'number' && Number.isSafeInteger(raw) ? raw : 0;
    if (option['@type'] !== 'optionValueInteger' || value < 2 || value > 100) throw new Error('投票选项上限暂无法确认，请稍后重试');
    return { title: chat.title, limit: Math.min(10, value) };
  }
  async open(chatId: number): Promise<void> {
    if (this.mutating || this.stopped || !this.allowed() || !Number.isSafeInteger(chatId) || !chatId) throw new Error('当前不能创建投票');
    const scope = this.state.scope + 1; this.plan = undefined; this.owner = undefined; this.marker = undefined;
    this.state = { ...emptyPollCreation(scope), chatId, loading: true }; this.changed();
    try {
      const owner = this.journal ? await this.account(scope) : undefined; this.guard(scope);
      const marker = this.journal && owner ? await this.journal.load(owner, chatId) : undefined; this.guard(scope);
      this.owner = owner; this.marker = marker;
      const uncertain = this.uncertain.get(this.key(chatId, owner));
      this.state = { ...this.state, ...(uncertain ? copyDraft(uncertain) : freshDraft()), status: marker || uncertain ? 'unconfirmed' : 'editing' };
      if (marker || uncertain) this.state.error = '此前请求结果未确认。请先返回检查聊天记录，不会自动重发。';
      const access = await this.access(chatId, scope); this.guard(scope); this.state.title = access.title; this.state.optionLimit = access.limit; this.state.permitted = true;
    }
    catch (error) { if (this.owns(scope)) { this.state.permitted = false; this.state.error = error instanceof Error ? error.message : '投票权限读取失败'; } }
    finally { if (this.owns(scope)) { this.state.loading = false; this.changed(); } }
  }
  private editable(scope: number): void { this.guard(scope); if (!this.state.permitted || this.state.loading || this.state.busy || this.state.status !== 'editing') throw new Error('当前不能编辑此投票'); this.plan = undefined; }
  question(scope: number, text: string): void { this.editable(scope); this.state.question = text; this.state.error = ''; this.changed(); }
  option(scope: number, index: number, text: string): void { this.editable(scope); if (!Number.isInteger(index) || index < 0 || index >= this.state.options.length) throw new Error('选项无效'); this.state.options[index] = text; this.state.error = ''; this.changed(); }
  add(scope: number): void { this.editable(scope); if (this.state.options.length >= this.state.optionLimit) throw new Error('已达到本页选项上限'); this.state.options.push(''); this.changed(); }
  remove(scope: number, index: number): void { this.editable(scope); if (this.state.options.length <= 2 || !Number.isInteger(index) || index < 0 || index >= this.state.options.length) throw new Error('至少需要两个选项'); this.state.options.splice(index, 1); if (this.state.quiz) { this.state.correctIndices = (this.state.correctIndices || []).filter(value => value !== index).map(value => value > index ? value - 1 : value); this.state.correct = this.state.correctIndices[0] === undefined ? -1 : this.state.correctIndices[0]; } this.changed(); }
  settings(scope: number, anonymous: boolean, multiple: boolean, revoting: boolean): void { this.editable(scope); if ([anonymous, multiple, revoting].some(value => typeof value !== 'boolean')) throw new Error('投票类型无效'); if (this.state.quiz && !multiple && (this.state.correctIndices || []).length > 1) { this.state.correctIndices = []; this.state.correct = -1; } this.state.anonymous = anonymous; this.state.multiple = multiple; this.state.revoting = revoting; this.state.error = ''; this.changed(); }
  quiz(scope: number, enabled: boolean): void { this.editable(scope); if (typeof enabled !== 'boolean') throw new Error('测验类型无效'); this.state.quiz = enabled; this.state.correct = -1; this.state.correctIndices = []; this.state.explanation = ''; this.state.multiple = false; this.state.revoting = !enabled; this.state.error = ''; this.changed(); }
  correct(scope: number, index: number): void { this.editable(scope); if (!this.state.quiz || !Number.isInteger(index) || index < 0 || index >= this.state.options.length) throw new Error('正确选项无效'); const old = this.state.correctIndices || []; this.state.correctIndices = this.state.multiple ? old.includes(index) ? old.filter(value => value !== index) : old.concat([index]).sort((a, b) => a - b) : [index]; this.state.correct = this.state.correctIndices[0] === undefined ? -1 : this.state.correctIndices[0]; this.state.error = ''; this.changed(); }
  explanation(scope: number, text: string): void { this.editable(scope); if (!this.state.quiz || typeof text !== 'string') throw new Error('当前不能编辑测验解析'); this.state.explanation = text; this.state.error = ''; this.changed(); }
  async prepare(scope: number): Promise<void> {
    this.editable(scope); const draft = pollCreationDraft(this.state, this.state.optionLimit), chatId = this.state.chatId; this.state.busy = true; this.changed();
    try { const access = await this.access(chatId, scope); this.guard(scope); const checked = pollCreationDraft(draft, access.limit); this.plan = { draft: checked, chatId, at: this.now() }; this.state = { ...this.state, ...copyDraft(checked), title: access.title, optionLimit: access.limit, status: 'review', error: '' }; }
    catch (error) { if (this.owns(scope)) { this.plan = undefined; this.state.error = error instanceof Error ? error.message : '预览检查失败'; } }
    finally { if (this.owns(scope)) { this.state.busy = false; this.changed(); } }
  }
  edit(scope: number): void { this.guard(scope); if (this.state.busy || this.state.status !== 'review') throw new Error('当前不能返回编辑'); this.plan = undefined; this.state.status = 'editing'; this.changed(); }
  acknowledge(scope: number): void | Promise<void> {
    this.guard(scope); if (this.mutating || this.state.busy || this.state.loading || this.state.status !== 'unconfirmed') throw new Error('请先检查聊天记录');
    if (this.journal) return this.clearStored(scope);
    this.uncertain.delete(this.key(this.state.chatId)); this.plan = undefined; this.state = { ...this.state, ...freshDraft(), status: 'editing', error: '' }; this.changed();
  }
  private async clearStored(scope: number): Promise<void> {
    const chatId = this.state.chatId, expected = this.marker, owner = this.owner;
    this.state.busy = true; this.mutating = true; this.state.error = ''; this.changed();
    try {
      const fresh = await this.account(scope);
      if (!this.sameOwner(owner, fresh)) throw new Error('当前账号已变化，请返回后重新检查');
      const actual = await this.journal!.load(fresh, chatId); this.guard(scope);
      if (actual && (!expected || actual.token !== expected.token || actual.createdAt !== expected.createdAt)) {
        this.marker = actual; throw new Error('已重新读取变化后的保护记录，请先检查聊天，再明确确认');
      }
      if (actual) await this.journal!.clear(fresh, actual);
      this.guard(scope); this.uncertain.delete(this.key(chatId, fresh)); this.marker = undefined; this.plan = undefined;
      this.state = { ...this.state, ...freshDraft(), status: 'editing', error: '' };
    } catch (error) { if (this.owns(scope)) this.state.error = error instanceof Error ? error.message : '提交保护清理未确认，请重新检查'; }
    finally { this.mutating = false; if (this.owns(scope)) { this.state.busy = false; this.changed(); } }
  }
  async confirm(scope: number): Promise<void> {
    this.guard(scope); const plan = this.plan;
    if (!plan || this.state.status !== 'review' || this.state.busy || this.state.loading || this.mutating || this.uncertain.has(this.key(plan.chatId))) throw new Error('请重新预览后确认');
    this.state.busy = true; this.state.error = ''; this.mutating = true; this.changed(); let dispatched = false, protecting = false;
    try {
      const access = await this.access(plan.chatId, scope); this.guard(scope); const draft = pollCreationDraft(plan.draft, access.limit);
      if (this.plan !== plan || this.now() < plan.at || this.now() - plan.at > 60000 || access.title !== this.state.title) throw new Error('群资料或确认时间已变化，请返回编辑后重新预览');
      let reserved: PollSubmissionMarker | undefined;
      const owner = this.owner;
      if (this.journal) {
        const fresh = await this.account(scope);
        if (!this.sameOwner(owner, fresh)) throw new Error('当前账号已变化，请返回后重新检查');
        this.uncertain.set(this.key(plan.chatId, fresh), copyDraft(draft)); protecting = true;
        reserved = await this.journal.reserve(fresh, plan.chatId, this.now()); this.guard(scope); this.marker = reserved;
        const current = await this.account(scope);
        if (!this.sameOwner(fresh, current)) throw new Error('当前账号已变化，本次尚未派发');
        const latest = await this.access(plan.chatId, scope); this.guard(scope);
        pollCreationDraft(draft, latest.limit);
        if (this.plan !== plan || latest.title !== access.title || this.now() < plan.at || this.now() - plan.at > 60000) throw new Error('权限或确认时间已变化，本次尚未派发');
      }
      const content: TdObject = { '@type': 'inputMessagePoll', question: { '@type': 'formattedText', text: draft.question, entities: [] }, options: draft.options.map(text => ({ '@type': 'inputPollOption', text: { '@type': 'formattedText', text, entities: [] }, media: null })),
        description: null, media: null, is_anonymous: draft.anonymous, allows_multiple_answers: draft.multiple, allows_revoting: draft.revoting, members_only: false, country_codes: [], shuffle_options: false, hide_results_until_closes: false,
        type: draft.quiz ? { '@type': 'inputPollTypeQuiz', correct_option_ids: draft.correctIndices?.slice() || [], explanation: { '@type': 'formattedText', text: draft.explanation || '', entities: [] }, explanation_media: null } : { '@type': 'inputPollTypeRegular', allow_adding_options: false }, open_period: 0, close_date: 0, is_closed: false };
      dispatched = true; this.uncertain.set(this.key(plan.chatId, owner), copyDraft(draft));
      const result = await this.client.request('sendMessage', { chat_id: plan.chatId, topic_id: null, reply_to: null, input_message_content: content }); this.guard(scope);
      const poll = asObject(result.content)['@type'] === 'messagePoll' ? decodePoll(asObject(result.content).poll) : undefined, sending = asObject(result.sending_state)['@type'];
      if (result['@type'] !== 'message' || result.chat_id !== plan.chatId || !Number.isSafeInteger(result.id) || Number(result.id) <= 0 || result.is_outgoing !== true || result.scheduling_state != null || result.topic_id != null || result.reply_to != null || result.sending_state != null && sending !== 'messageSendingStatePending' || !poll || !poll.flagsKnown || !poll.orderKnown || poll.closed !== false || poll.kind !== (draft.quiz ? 'quiz' : 'regular') || poll.question !== draft.question || poll.anonymous !== draft.anonymous || poll.multiple !== draft.multiple || poll.revoting !== draft.revoting || poll.options.length !== draft.options.length || new Set(poll.options.map(option => option.id)).size !== poll.options.length || poll.options.some((option, index) => !option.id || option.text !== draft.options[index] || option.hasMedia)) throw new Error('投票消息尚未确认');
      if (draft.quiz) {
        const type = asObject(asObject(asObject(result.content).poll).type), answers = type.correct_option_ids, explanation = asObject(type.explanation);
        // TDLib hides answers for local pending polls. Empty metadata isn't proof of the submitted answer.
        if (!Array.isArray(answers) || answers.length > 0 && JSON.stringify(answers) !== JSON.stringify(draft.correctIndices) || typeof explanation.text !== 'string' || explanation.text && explanation.text !== draft.explanation || type.explanation_media != null) throw new Error('测验答案状态尚未确认');
      }
      if (this.journal && !this.sameOwner(owner, await this.account(scope))) throw new Error('当前账号已变化，保留此前提交保护');
      this.store.mergeSent(result);
      if (this.journal && owner && reserved) { await this.journal.clear(owner, reserved); this.guard(scope); }
      this.uncertain.delete(this.key(plan.chatId, owner)); this.marker = undefined; this.plan = undefined; this.state.status = 'created'; this.state.messageId = decodeMessage(result).id; this.state.permitted = false;
    } catch (error) { if (this.owns(scope)) { this.plan = undefined; this.state.status = dispatched || protecting ? 'unconfirmed' : 'editing'; this.state.error = dispatched ? '投票可能已提交，结果未确认。请返回检查聊天记录，不会自动重发。' : protecting ? '本次尚未派发。本地提交保护需要检查，请返回重新打开后核对。' : error instanceof Error ? error.message : '投票检查失败，请重新预览'; } }
    finally { this.mutating = false; if (this.owns(scope)) { this.state.busy = false; this.changed(); } }
  }
  close(scope: number): void { if (scope === this.state.scope) { this.plan = undefined; this.owner = undefined; this.marker = undefined; this.state = emptyPollCreation(scope + 1); this.changed(); } }
  suspend(): void { this.close(this.state.scope); }
  stop(): void { this.suspend(); this.stopped = true; this.unsubscribe(); this.listeners.clear(); this.uncertain.clear(); }
}
