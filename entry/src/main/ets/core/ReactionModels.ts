import { asObject, numberValue, textValue } from './Models';
export interface ReactionSummary { key: string; kind: string; label: string; count: number; chosen: boolean; }
export interface ReactionState { entries: ReactionSummary[]; areTags: boolean; canGetMembers: boolean; }
export interface ReactionChoice { emoji: string; premium: boolean; }
export interface ReactionOptions { choices: ReactionChoice[]; allowed: boolean; areTags: boolean; hint: string; }
export function validReactionEmoji(emoji: string): boolean { return typeof emoji === 'string' && emoji.length > 0 && emoji.length <= 64 && !/[\u0000-\u001f\u007f]/.test(emoji); }
export function decodeReactions(value: unknown): ReactionState {
  const raw = asObject(value), entries: ReactionSummary[] = [];
  if (raw['@type'] === 'messageReactions' && Array.isArray(raw.reactions)) for (const value of raw.reactions.slice(0, 32)) {
    const item = asObject(value), type = asObject(item.type), count = numberValue(item.total_count);
    if (!Number.isInteger(count) || count <= 0 || count > 2147483647) continue;
    let kind = '', label = '', key = '';
    if (type['@type'] === 'reactionTypeEmoji' && validReactionEmoji(textValue(type.emoji))) { kind = 'emoji'; label = textValue(type.emoji); key = `emoji:${label}`; }
    else if (type['@type'] === 'reactionTypePaid') { kind = 'paid'; label = '⭐'; key = 'paid'; }
    else if (type['@type'] === 'reactionTypeCustomEmoji') {
      const id = type.custom_emoji_id;
      if (!(typeof id === 'string' && /^\d{1,19}$/.test(id)) && !(typeof id === 'number' && Number.isSafeInteger(id) && id > 0)) continue;
      kind = 'custom'; label = '自定义表情'; key = `custom:${String(id)}`;
    }
    if (key && !entries.some(entry => entry.key === key)) entries.push({ key, kind, label, count, chosen: item.is_chosen === true });
  }
  return { entries, areTags: raw.are_tags === true, canGetMembers: raw.can_get_added_reactions === true };
}
export function reactionOptions(value: unknown): ReactionOptions {
  const raw = asObject(value); if (raw['@type'] !== 'availableReactions') throw new Error('可用回应格式无效');
  if (typeof raw.are_tags !== 'boolean' || typeof raw.allow_custom_emoji !== 'boolean' || raw.unavailability_reason !== null && !asObject(raw.unavailability_reason)['@type']) throw new Error('可用回应权限无效');
  const choices: ReactionChoice[] = [];
  for (const field of ['top_reactions', 'recent_reactions', 'popular_reactions']) {
    const values = raw[field]; if (!Array.isArray(values)) throw new Error('可用回应列表无效');
    for (const value of values.slice(0, 200)) {
      const item = asObject(value), type = asObject(item.type), emoji = textValue(type.emoji);
      if (type['@type'] !== 'reactionTypeEmoji' || !validReactionEmoji(emoji) || choices.some(choice => choice.emoji === emoji) || choices.length >= 40) continue;
      choices.push({ emoji, premium: item.needs_premium !== false });
    }
  }
  const reason = asObject(raw.unavailability_reason)['@type'];
  return { choices, areTags: raw.are_tags === true, allowed: !reason && raw.are_tags !== true,
    hint: raw.are_tags === true ? '此聊天使用消息标签，当前仅支持普通表情回应' : reason === 'reactionUnavailabilityReasonAnonymousAdministrator' ? '当前匿名管理员身份不能添加回应' :
      reason === 'reactionUnavailabilityReasonGuest' ? '加入聊天后才可添加回应' : reason ? '当前聊天限制添加回应' : '' };
}
