import { nonzeroInt64 } from './Int64';
export interface PollOption { index: number; id: string; text: string; voters?: number; percentage?: number; chosen: boolean; pending: boolean; hasMedia: boolean; correct: boolean; }
export interface PollSummary { id: string; question: string; options: PollOption[]; order: number[]; orderKnown: boolean; kind: 'regular' | 'quiz' | 'unknown'; anonymous?: boolean; multiple?: boolean; revoting?: boolean; closed?: boolean; canGetVoters?: boolean; resultsVisible: boolean; totalVoters?: number; restriction: string; closeDate: number; explanation: string; flagsKnown: boolean; }
type PollObject = { [key: string]: unknown };
const object = (value: unknown): PollObject => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as PollObject : {};
const integer = (value: unknown, max: number = 2147483647): number | undefined => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max ? value : undefined;
const label = (value: unknown, max: number): string => typeof value === 'string' && value.trim() && Array.from(value).length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value) ? value : '';
export function copyPoll(value: PollSummary): PollSummary { return { ...value, options: value.options.map(option => ({ ...option })), order: value.order.slice() }; }
export function decodePoll(value: unknown): PollSummary | undefined {
  const raw = object(value), id = nonzeroInt64(raw.id), question = label(object(raw.question).text, 300);
  if (raw['@type'] !== 'poll' || !id || !question || !Array.isArray(raw.options) || raw.options.length < 2 || raw.options.length > 100) return undefined;
  const rows = raw.options;
  const type = object(raw.type), kind = type['@type'] === 'pollTypeRegular' ? 'regular' : type['@type'] === 'pollTypeQuiz' ? 'quiz' : 'unknown';
  const visible = raw.can_see_results === true, options: PollOption[] = [];
  const correct = visible && kind === 'quiz' && Array.isArray(type.correct_option_ids) ? type.correct_option_ids.filter(i => integer(i, rows.length - 1) !== undefined) as number[] : [];
  for (let index = 0; index < rows.length; index++) {
    const item = object(rows[index]), text = label(object(item.text).text, 100);
    if (item['@type'] !== 'pollOption' || !text || typeof item.id !== 'string' || item.id.length > 128) return undefined;
    options.push({ index, id: item.id, text, chosen: item.is_chosen === true, pending: item.is_being_chosen === true,
      voters: visible ? integer(item.voter_count) : undefined, percentage: visible ? integer(item.vote_percentage, 100) : undefined,
      hasMedia: item.media != null, correct: correct.includes(index) });
  }
  const inputOrder = raw.option_order, explicitOrder = Array.isArray(inputOrder) && inputOrder.length > 0;
  const orderKnown = Array.isArray(inputOrder) && (!explicitOrder || inputOrder.length === options.length && new Set(inputOrder).size === options.length && inputOrder.every(i => integer(i, options.length - 1) !== undefined));
  const order = orderKnown && explicitOrder ? (inputOrder as number[]).slice() : options.map(option => option.index);
  const restriction = object(raw.vote_restriction_reason)['@type'];
  return { id, question, options, order, orderKnown, kind, anonymous: typeof raw.is_anonymous === 'boolean' ? raw.is_anonymous : undefined,
    multiple: typeof raw.allows_multiple_answers === 'boolean' ? raw.allows_multiple_answers : undefined,
    revoting: typeof raw.allows_revoting === 'boolean' ? raw.allows_revoting : undefined, closed: typeof raw.is_closed === 'boolean' ? raw.is_closed : undefined,
    canGetVoters: raw.can_get_voters === true && raw.is_anonymous === false && visible,
    resultsVisible: visible, totalVoters: integer(raw.total_voter_count), restriction: typeof restriction === 'string' ? restriction : raw.vote_restriction_reason == null ? '' : 'unknown',
    closeDate: integer(raw.close_date) || 0, explanation: visible && kind === 'quiz' ? label(object(type.explanation).text, 2000) : '',
    flagsKnown: ['is_anonymous', 'allows_multiple_answers', 'allows_revoting', 'is_closed', 'can_see_results'].every(key => typeof raw[key] === 'boolean') && options.every((_, index) => typeof object(rows[index]).is_chosen === 'boolean' && typeof object(rows[index]).is_being_chosen === 'boolean') };
}
export function pollStatus(poll: PollSummary): string {
  const kind = poll.kind === 'quiz' ? poll.multiple === true ? '多选测验' : '测验' : poll.kind === 'regular' ? poll.multiple === true ? '多选投票' : poll.multiple === false ? '单选投票' : '投票' : '暂未支持的投票类型';
  const privacy = poll.anonymous === true ? '匿名' : poll.anonymous === false ? '公开' : '匿名状态未知';
  return `${privacy}${kind} · ${poll.closed === true ? '已结束' : poll.closed === false ? '进行中' : '状态未知'}`;
}
export function pollCanViewVoters(poll: PollSummary): boolean {
  return poll.canGetVoters === true && poll.anonymous === false && poll.resultsVisible && poll.flagsKnown && poll.orderKnown && poll.kind !== 'unknown' && poll.options.every(option => !!option.id && !option.hasMedia && !option.pending) && new Set(poll.options.map(option => option.id)).size === poll.options.length;
}
export function pollCanPrepare(poll: PollSummary): boolean {
  if (!poll.flagsKnown || !poll.orderKnown || poll.closed !== false || poll.restriction || poll.options.some(option => !option.id || option.hasMedia || option.pending) || new Set(poll.options.map(option => option.id)).size !== poll.options.length) return false;
  const chosen = poll.options.some(option => option.chosen);
  return poll.kind === 'regular' ? !chosen || poll.revoting === true : poll.kind === 'quiz' && typeof poll.multiple === 'boolean' && typeof poll.revoting === 'boolean' && (!chosen || poll.revoting);
}
export function pollReadOnlyText(poll: PollSummary, canInteract: boolean): string {
  if (poll.closed === true) return poll.kind === 'quiz' ? '测验已结束' : '投票已结束';
  if (!canInteract) return '当前页面仅可查看';
  if (!poll.flagsKnown || !poll.orderKnown || poll.closed !== false || poll.kind === 'unknown') return '投票状态暂无法确认';
  if (poll.options.some(option => option.pending)) return '正在确认你的选择';
  if (!poll.restriction && poll.revoting === false && poll.options.some(option => option.chosen)) return poll.kind === 'quiz' ? '已作答 · 不可改答案' : '已投票 · 不可改票';
  return poll.kind === 'quiz' ? '当前测验仅可查看' : '当前投票仅可查看';
}
// Only live updates populate this overlay; late history/search pages cannot
// roll an already observed poll state back to their older copies.
export class PollCache {
  private live = new Map<string, PollSummary>();
  private versions = new Map<string, number>();
  private serial: number = 0;
  private absentVersion: number = 0;
  receive(value: unknown): PollSummary | undefined {
    const poll = decodePoll(value); if (!poll) return undefined;
    const old = this.live.get(poll.id); if (old && JSON.stringify(old) === JSON.stringify(poll)) return copyPoll(old);
    this.live.delete(poll.id); this.live.set(poll.id, poll);
    this.versions.set(poll.id, ++this.serial);
    while (this.live.size > 500) { const first = this.live.keys().next().value; if (first !== undefined) { this.live.delete(first); this.versions.delete(first); this.absentVersion = ++this.serial; } }
    return copyPoll(poll);
  }
  resolve(value: PollSummary): PollSummary { return copyPoll(this.live.get(value.id) || value); }
  message<T extends { poll?: PollSummary; text: string }>(value: T): T {
    const result = { ...value };
    if (value.poll) { result.poll = this.resolve(value.poll); result.text = `[投票] ${result.poll.question}`; }
    return result;
  }
  version(id: string): number { return this.versions.get(id) ?? this.absentVersion; }
  confirm(value: unknown, expected: number): PollSummary | undefined {
    const poll = decodePoll(value); if (!poll) return undefined;
    if (this.version(poll.id) !== expected) { const live = this.live.get(poll.id); return live ? copyPoll(live) : undefined; }
    return this.receive(value);
  }
  clear(): void { this.live.clear(); this.versions.clear(); this.absentVersion = ++this.serial; }
}
