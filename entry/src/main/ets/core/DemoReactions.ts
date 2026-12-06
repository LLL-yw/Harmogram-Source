import { asObject, numberValue, textValue } from './Models';
import type { TdObject } from './Models';
// Synthetic, account-local reaction data. No paid-reaction endpoints are implemented.
export class DemoReactions {
  private records = new Map<string, TdObject[]>();
  reset(messages: Map<number, TdObject[]>): void {
    this.records.clear();
    messages.forEach((values, chatId) => values.forEach(message => {
      const id = numberValue(message.id), entries: TdObject[] = [];
      if (chatId === 2 && id === 708 * 1048576) for (const userId of [1001, 1002, 1003, 1000]) entries.push({ '@type': 'addedReaction',
        type: { '@type': 'reactionTypeEmoji', emoji: userId === 1000 ? '❤️' : '👍' }, sender_id: { '@type': 'messageSenderUser', user_id: userId }, is_outgoing: userId === 1000, date: 1791691200 });
      if (chatId === 3 && id === 300 * 1048576) entries.push({ '@type': 'addedReaction', type: { '@type': 'reactionTypeEmoji', emoji: '❤️' },
        sender_id: { '@type': 'messageSenderUser', user_id: 1000 }, is_outgoing: true, date: 1791691200 });
      this.records.set(`${chatId}:${id}`, entries); message.interaction_info = this.interaction(chatId, entries);
    }));
  }
  private interaction(chatId: number, entries: TdObject[]): TdObject {
    const emojis = Array.from(new Set(entries.map(value => textValue(asObject(value.type).emoji))));
    return { '@type': 'messageInteractionInfo', view_count: 0, forward_count: 0, reply_info: null,
      reactions: { '@type': 'messageReactions', are_tags: chatId === 1, paid_reactors: [], can_get_added_reactions: chatId === 2,
        reactions: emojis.map(emoji => {
          const values = entries.filter(value => asObject(value.type).emoji === emoji), chosen = values.some(value => value.is_outgoing === true);
          return { '@type': 'messageReaction', type: { '@type': 'reactionTypeEmoji', emoji }, total_count: values.length, is_chosen: chosen,
            used_sender_id: chosen ? { '@type': 'messageSenderUser', user_id: 1000 } : null, recent_sender_ids: values.slice(0, 3).map(value => value.sender_id) };
        }) } };
  }
  handle(request: TdObject, find: (chatId: number, messageId: number) => TdObject | undefined, emit: (update: TdObject) => void): TdObject | undefined {
    if (!['getMessageAvailableReactions', 'addMessageReaction', 'removeMessageReaction', 'getMessageAddedReactions'].includes(request['@type'])) return undefined;
    const chatId = numberValue(request.chat_id), messageId = numberValue(request.message_id), message = find(chatId, messageId);
    if (!message || message.sending_state) return { '@type': 'error', code: 400, message: '演示消息不可回应' };
    if (request['@type'] === 'getMessageAvailableReactions') return { '@type': 'availableReactions',
      top_reactions: ['👍', '❤️', '🔥', '😍'].map(emoji => ({ '@type': 'availableReaction', type: { '@type': 'reactionTypeEmoji', emoji }, needs_premium: emoji === '😍' })),
      recent_reactions: [{ '@type': 'availableReaction', type: { '@type': 'reactionTypeEmoji', emoji: '❤️' }, needs_premium: false }],
      popular_reactions: [{ '@type': 'availableReaction', type: { '@type': 'reactionTypePaid' }, needs_premium: false },
        { '@type': 'availableReaction', type: { '@type': 'reactionTypeCustomEmoji', custom_emoji_id: '9007199254740993' }, needs_premium: true }],
      allow_custom_emoji: true, are_tags: chatId === 1, unavailability_reason: chatId === 3 ? { '@type': 'reactionUnavailabilityReasonRestricted' } : null };
    const type = asObject(request.reaction_type), emoji = textValue(type.emoji), key = `${chatId}:${messageId}`;
    if (request['@type'] === 'getMessageAddedReactions') {
      if (chatId !== 2) return { '@type': 'error', code: 400, message: '未开放回应成员' };
      const offsetText = textValue(request.offset); if (offsetText && !/^\d+$/.test(offsetText)) return { '@type': 'error', code: 400, message: '游标无效' };
      const entries = (this.records.get(key) || []).filter(value => !emoji || asObject(value.type).emoji === emoji), offset = Number(offsetText || '0');
      const rows = entries.slice(offset, offset + Math.min(2, numberValue(request.limit, 40))), next = offset + rows.length;
      return { '@type': 'addedReactions', total_count: entries.length, reactions: rows, next_offset: next < entries.length ? String(next) : '' };
    }
    if (type['@type'] !== 'reactionTypeEmoji' || !['👍', '❤️', '🔥'].includes(emoji) || chatId === 1 || request['@type'] === 'addMessageReaction' && chatId === 3) return { '@type': 'error', code: 400, message: '演示回应不可添加' };
    let entries = this.records.get(key) || [];
    if (request['@type'] === 'addMessageReaction') {
      if (!entries.some(value => value.is_outgoing === true && asObject(value.type).emoji === emoji)) entries = entries.concat([{ '@type': 'addedReaction',
        type: { '@type': 'reactionTypeEmoji', emoji }, sender_id: { '@type': 'messageSenderUser', user_id: 1000 }, is_outgoing: true, date: Math.floor(Date.now() / 1000) }]);
    } else entries = entries.filter(value => !(value.is_outgoing === true && asObject(value.type).emoji === emoji));
    this.records.set(key, entries); message.interaction_info = this.interaction(chatId, entries);
    emit({ '@type': 'updateMessageInteractionInfo', chat_id: chatId, message_id: messageId, interaction_info: message.interaction_info });
    return { '@type': 'ok' };
  }
}
