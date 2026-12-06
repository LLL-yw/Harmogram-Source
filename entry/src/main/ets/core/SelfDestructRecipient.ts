import { asObject } from './Models';
import type { TdObject } from './Models';
import { TdClient } from './TdClient';

// Per-message self_destruct_type is for ordinary private chats, not secret-chat TTL.
export async function verifySelfDestructRecipient(client: TdClient, chatId: number, peerId: number, guard: () => void, owner: number = 0): Promise<number> {
  guard();
  if (!Number.isSafeInteger(peerId) || peerId <= 0) throw new Error('一次性媒体收件人尚未确认');
  const me = await client.request('getMe'); guard();
  if (me['@type'] !== 'user' || !Number.isSafeInteger(me.id) || Number(me.id) <= 0 || owner && owner !== me.id || me.id === peerId) throw new Error('一次性媒体账号或收件人已变化');
  const chat = await client.request('getChat', { chat_id: chatId }); guard();
  const type = asObject(chat.type);
  if (chat['@type'] !== 'chat' || chat.id !== chatId || type['@type'] !== 'chatTypePrivate' || type.user_id !== peerId || asObject(chat.block_list)['@type'] === 'blockListMain') throw new Error('此会话不支持一次性媒体发送');
  const user = await client.request('getUser', { user_id: peerId }); guard();
  if (user['@type'] !== 'user' || user.id !== peerId || asObject(user.type)['@type'] !== 'userTypeRegular' || user.have_access !== true) throw new Error('此收件人不支持一次性媒体发送');
  const checked = await client.request('getMe'); guard();
  if (checked['@type'] !== 'user' || checked.id !== me.id) throw new Error('发送前账号已变化');
  return Number(me.id);
}

export function verifySelfDestructReceipt(raw: TdObject, kind: string, seconds: number): void {
  const content = asObject(raw.content), expiry = asObject(raw.self_destruct_type);
  if (raw.is_outgoing !== true || raw.can_be_saved !== false || content['@type'] !== (kind === 'photo' ? 'messagePhoto' : kind === 'video' ? 'messageVideo' : 'messageVoiceNote') ||
    (seconds === -1 ? expiry['@type'] !== 'messageSelfDestructTypeImmediately' : expiry['@type'] !== 'messageSelfDestructTypeTimer' || expiry.self_destruct_time !== seconds)) throw new Error('一次性媒体回执需核对，请检查会话记录，勿重复发送此附件');
}
