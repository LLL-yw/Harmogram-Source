import type { TdObject } from './Models';
import { decodePoll } from './PollModels';
export function demoPolls(): TdObject[] {
  const options = (names: string[], chosen: number[] = []): TdObject[] => names.map((text, index) => ({ '@type': 'pollOption', id: `demo-option-${index}`, text: { '@type': 'formattedText', text, entities: [] }, media: null,
    voter_count: [4, 3, 3][index] || 0, vote_percentage: [40, 30, 30][index] || 0, recent_voter_ids: [], is_chosen: chosen.includes(index), is_being_chosen: false, author: null, addition_date: 0 }));
  const base: TdObject = { '@type': 'poll', id: '9007199254740993', question: { '@type': 'formattedText', text: '离线投票 · 下次先完善什么？', entities: [] },
    options: options(['投票', '文件夹', '贴纸']), total_voter_count: 10, recent_voter_ids: [], can_get_voters: false, can_see_results: false, is_anonymous: true,
    allows_multiple_answers: false, allows_revoting: true, members_only: false, country_codes: [], option_order: [], type: { '@type': 'pollTypeRegular' }, open_period: 0, close_date: 0, is_closed: false, vote_restriction_reason: null };
  const multiple: TdObject = { ...base, id: '9007199254740994', question: { '@type': 'formattedText', text: '离线投票 · 常用哪些设备？', entities: [] },
    is_anonymous: false, can_get_voters: true, can_see_results: true, allows_multiple_answers: true, total_voter_count: 6, options: options(['手机', '平板', '电脑'], [0, 2]), option_order: [2, 0, 1] };
  (multiple.options as TdObject[]).forEach((option, index) => { option.voter_count = [4, 3, 3][index]; option.vote_percentage = [67, 50, 50][index]; });
  const quiz: TdObject = { ...base, id: '9007199254740995', question: { '@type': 'formattedText', text: '离线投票 · 哪个是鸿蒙原生界面框架？', entities: [] },
    options: options(['Swing', 'ArkUI', 'UIKit'], [1]), can_see_results: true, is_closed: true, allows_revoting: false,
    type: { '@type': 'pollTypeQuiz', correct_option_ids: [1], explanation: { '@type': 'formattedText', text: '这是明确标注的离线测验样例，所有票数为合成。', entities: [] }, explanation_media: null }, vote_restriction_reason: { '@type': 'pollVoteRestrictionReasonClosed' } };
  return [base, multiple, quiz];
}
export function answerDemoPoll(raw: TdObject, value: unknown): TdObject | undefined {
  const poll = decodePoll(raw);
  if (!poll || !['regular', 'quiz'].includes(poll.kind) || poll.closed !== false || !poll.flagsKnown || poll.restriction || !Array.isArray(value) || value.some(index => !Number.isSafeInteger(index) || index < 0 || index >= poll.options.length) || new Set(value).size !== value.length || !poll.multiple && value.length > 1 || !poll.revoting && poll.options.some(option => option.chosen)) return undefined;
  const next = value as number[], old = poll.options.filter(option => option.chosen).map(option => option.index);
  if (!next.length && !poll.revoting) return undefined;
  const result = JSON.parse(JSON.stringify(raw)) as TdObject, total = Math.max(0, (poll.totalVoters || 0) + (!old.length && next.length ? 1 : old.length && !next.length ? -1 : 0));
  result.total_voter_count = total; result.can_see_results = next.length > 0;
  (result.options as TdObject[]).forEach((option, index) => {
    option.voter_count = Math.max(0, Number(option.voter_count) - (old.includes(index) ? 1 : 0) + (next.includes(index) ? 1 : 0));
    option.vote_percentage = total ? Math.round(Number(option.voter_count) * 100 / total) : 0; option.is_chosen = next.includes(index); option.is_being_chosen = false;
  });
  return result;
}
export function liveDemoQuiz(): TdObject {
  const quiz = demoPolls()[2]; quiz.id = '9007199254740996'; quiz.is_closed = false; quiz.can_see_results = false; quiz.vote_restriction_reason = null;
  quiz.question = { '@type': 'formattedText', text: '离线测验 · 哪项用于鸿蒙原生界面？', entities: [] };
  (quiz.options as TdObject[]).forEach(option => { option.is_chosen = false; });
  return quiz;
}
export function createDemoPoll(content: TdObject, id: string): TdObject | undefined {
  const question = content.question as TdObject, options = content.options as TdObject[], type = content.type as TdObject;
  const quiz = type?.['@type'] === 'inputPollTypeQuiz', correct = type?.correct_option_ids;
  if (content['@type'] !== 'inputMessagePoll' || typeof question?.text !== 'string' || !Array.isArray(options) || options.length < 2 || options.length > 10 || !['inputPollTypeRegular', 'inputPollTypeQuiz'].includes(type?.['@type']) || options.some(option => typeof (option.text as TdObject)?.text !== 'string' || option.media != null) || quiz && (!Array.isArray(correct) || correct.length < 1 || !content.allows_multiple_answers && correct.length !== 1 || correct.some((index, position) => !Number.isInteger(index) || Number(index) < 0 || Number(index) >= options.length || position > 0 && Number(index) <= Number(correct[position - 1])) || typeof content.allows_multiple_answers !== 'boolean' || typeof content.allows_revoting !== 'boolean' || typeof (type.explanation as TdObject)?.text !== 'string' || type.explanation_media != null)) return undefined;
  return { ...demoPolls()[0], id, question: JSON.parse(JSON.stringify(question)) as TdObject,
    options: options.map((option, index) => ({ '@type': 'pollOption', id: `created-option-${index}`, text: JSON.parse(JSON.stringify(option.text)) as TdObject, media: null, voter_count: 0, vote_percentage: 0, recent_voter_ids: [], is_chosen: false, is_being_chosen: false, author: null, addition_date: 0 })),
    is_anonymous: content.is_anonymous, allows_multiple_answers: content.allows_multiple_answers, allows_revoting: content.allows_revoting, total_voter_count: 0, can_see_results: !quiz,
    type: quiz ? { '@type': 'pollTypeQuiz', correct_option_ids: (correct as number[]).slice(), explanation: JSON.parse(JSON.stringify(type.explanation)) as TdObject, explanation_media: null } : { '@type': 'pollTypeRegular' } };
}
