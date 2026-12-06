import { asObject, decodeMessage } from './Models';
import type { TdObject } from './Models';
import { displayUserText } from './UserIdentity';
export interface TopicReplyTarget { chatId: number; topicId: number; messageId: number; preview: string; requiresPrivacy: boolean; }
export interface TopicReplyApi { request(method: string, fields: Record<string, unknown>): Promise<TdObject>; }
export class TopicReplyUnavailable extends Error { constructor() { super('回复目标已变化或暂不可用'); this.name = 'TopicReplyUnavailable'; } }
// Selection and submission each revalidate; all failures here precede any sendMessage call.
export async function verifyTopicReply(api: TopicReplyApi, chatId: number, topicId: number, messageId: number, current: () => boolean): Promise<TopicReplyTarget> {
  try {
  if (!Number.isSafeInteger(chatId) || !chatId || !Number.isInteger(topicId) || topicId <= 0 || topicId > 2147483647 || !Number.isSafeInteger(messageId) || messageId <= 0 || !current()) throw new Error('回复目标不可用');
  const [raw, properties] = await Promise.all([api.request('getMessage', { chat_id: chatId, message_id: messageId }), api.request('getMessageProperties', { chat_id: chatId, message_id: messageId })]);
  const topic = asObject(raw.topic_id);
  if (!current() || raw['@type'] !== 'message' || raw.chat_id !== chatId || raw.id !== messageId || topic['@type'] !== 'messageTopicForum' || topic.forum_topic_id !== topicId || properties['@type'] !== 'messageProperties' || properties.can_be_replied !== true || raw.sending_state != null || raw.scheduling_state != null) throw new Error('消息已变化或不能在此话题回复');
  const message = decodeMessage(raw);
  return { chatId, topicId, messageId, preview: displayUserText(message.text, 120) || '消息', requiresPrivacy: message.canSave !== true || properties.can_be_saved === false || properties.has_protected_content_by_current_user === true || properties.has_protected_content_by_other_user === true };
  } catch (_) { throw new TopicReplyUnavailable(); }
}
