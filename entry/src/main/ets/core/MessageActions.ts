import { asObject, decodeMessage, numberValue, textValue } from './Models';
import type { MessageSummary, TdObject } from './Models';
import { ChatStore } from './ChatStore';
import { TdClient } from './TdClient';
import { isScheduledMessage } from './MessageSchedule';
import { forwardFlags } from './ForwardOptions';
import type { ForwardOptions } from './ForwardOptions';
import { decodeReadDate } from './MessageReadDate';
import type { MessageReadDate } from './MessageReadDate';
import { ephemeralMedia } from './EphemeralPhotos';

export interface ActionTarget {
  captionSource?: string;
  message: MessageSummary;
  canReply: boolean;
  canEdit: boolean;
  canDeleteSelf: boolean;
  canDeleteAll: boolean;
  canForward: boolean;
  canForwardCopy?: boolean;
  canCopy: boolean;
  canRetry?: boolean;
  canPin?: boolean;
  canGetReadDate?: boolean;
  canClosePoll?: boolean;
  canGetMessageThread?: boolean;
  canViewEphemeralMedia?: boolean;
  canViewBotButtons?: boolean;
}

export function validateText(text: string, entities: TdObject[] = [], limit: number = 4096, allowEmpty: boolean = false): void {
  if (!allowEmpty && !text.trim()) throw new Error('消息不能为空');
  if (Array.from(text).length > limit) throw new Error(`文字不能超过 ${limit} 个字符`);
  if (entities.some(entity => !Number.isInteger(entity.offset) || !Number.isInteger(entity.length) ||
    numberValue(entity.offset, -1) < 0 || numberValue(entity.length) <= 0 ||
    numberValue(entity.offset) + numberValue(entity.length) > text.length || !asObject(entity.type)['@type'])) {
    throw new Error('文字格式位置无效，请重新编辑');
  }
}

// TDLib may detect additional URL, mention and hashtag entities when it saves a caption.
function captionEntitiesConfirmed(requested: TdObject[], returned: unknown): boolean {
  if (!Array.isArray(returned)) return false;
  const identity = (entity: TdObject): string => {
    const type = asObject(entity.type);
    return JSON.stringify([entity.offset, entity.length, Object.keys(type).sort().map(key => [key, type[key]])]);
  };
  const actual = new Set(returned.map(value => identity(asObject(value))));
  return requested.every(entity => actual.has(identity(entity)));
}

// Keep UTF-16 offsets of unchanged entities; discard entities touched by an edit.
export class MessageTextDraft {
  text: string = '';
  entities: TdObject[] = [];
  reset(text: string = '', entities: TdObject[] = []): void {
    this.text = text;
    this.entities = JSON.parse(JSON.stringify(entities)) as TdObject[];
  }
  edit(next: string): void {
    let prefix = 0;
    while (prefix < this.text.length && prefix < next.length && this.text[prefix] === next[prefix]) prefix++;
    let suffix = 0;
    while (suffix < this.text.length - prefix && suffix < next.length - prefix &&
      this.text[this.text.length - 1 - suffix] === next[next.length - 1 - suffix]) suffix++;
    const oldEnd = this.text.length - suffix;
    const delta = next.length - this.text.length;
    this.entities = this.entities.filter(entity => numberValue(entity.offset) + numberValue(entity.length) <= prefix ||
      numberValue(entity.offset) >= oldEnd).map(entity => ({ ...entity,
        offset: numberValue(entity.offset) >= oldEnd ? numberValue(entity.offset) + delta : numberValue(entity.offset) }));
    this.text = next;
  }
}

export class MessageActions {
  private epoch: number = 0;
  private stopped: boolean = false;
  private client: TdClient;
  private store: ChatStore;
  private readAllowed: () => boolean;
  private readDateEpoch: number = 0;
  constructor(client: TdClient, store: ChatStore, readAllowed: () => boolean = () => true) { this.client = client; this.store = store; this.readAllowed = readAllowed; }
  private async request(type: string, fields: { [key: string]: unknown }): Promise<TdObject> {
    if (this.stopped) throw new Error('连接已关闭');
    const epoch = this.epoch;
    const result = await this.client.request(type, fields);
    if (epoch !== this.epoch || this.stopped) throw new Error('连接已关闭');
    return result;
  }
  async inspect(chatId: number, messageId: number): Promise<ActionTarget> {
    if (!Number.isSafeInteger(chatId) || !chatId || !Number.isSafeInteger(messageId) || messageId <= 0) throw new Error('消息不可操作');
    const [raw, properties] = await Promise.all([
      this.request('getMessage', { chat_id: chatId, message_id: messageId }),
      this.request('getMessageProperties', { chat_id: chatId, message_id: messageId })
    ]);
    if (raw['@type'] !== 'message' || raw.chat_id !== chatId || raw.id !== messageId || isScheduledMessage(raw) ||
      properties['@type'] !== 'messageProperties') throw new Error('消息已删除或暂不可操作');
    const message = decodeMessage(raw);
    const settled = message.state === 'sent';
    let canViewEphemeralMedia = false;
    try { ephemeralMedia(raw); canViewEphemeralMedia = settled && ['private', 'secret'].includes(this.store.getChat(chatId)?.kind || ''); } catch (_) {}
    const protectedContent = message.persistentMediaBlocked === true || properties.has_protected_content_by_current_user === true || properties.has_protected_content_by_other_user === true || this.store.getChat(chatId)?.hasProtectedContent === true || this.store.getChat(chatId)?.kind === 'secret';
    const caption = asObject(asObject(raw.content).caption);
    const canEditCaption = settled && raw.sending_state == null && !protectedContent && message.canSave === true && raw.reply_markup == null &&
      properties.can_be_edited === true && !!message.media && caption['@type'] === 'formattedText' &&
      typeof caption.text === 'string' && Array.isArray(caption.entities);
    const captionSource = canEditCaption ? JSON.stringify([chatId, messageId, message.senderId, message.senderKind, message.date,
      message.mediaAlbumId, message.contentType, message.media?.file.id, message.media?.captionAbove === true, caption.text, caption.entities]) : undefined;
    return { message, captionSource, canReply: settled && properties.can_be_replied === true,
      canViewEphemeralMedia,
      canViewBotButtons: settled && this.store.getChat(chatId)?.kind === 'private' && raw.is_outgoing === false && ['replyMarkupInlineKeyboard', 'replyMarkupShowKeyboard'].includes(asObject(raw.reply_markup)['@type']),
      canEdit: settled && message.contentType === 'messageText' && properties.can_be_edited === true,
      canClosePoll: settled && message.poll?.closed === false && properties.can_be_edited === true,
      canGetMessageThread: settled && this.store.getChat(chatId)?.kind === 'channel' && properties.can_get_message_thread === true,
      canDeleteSelf: properties.can_be_deleted_only_for_self === true,
      canDeleteAll: properties.can_be_deleted_for_all_users === true,
      canForward: settled && !protectedContent && properties.can_be_forwarded === true,
      canForwardCopy: settled && !protectedContent && properties.can_be_copied === true,
      canCopy: !protectedContent && properties.can_be_copied === true, canRetry: message.canRetry === true, canPin: settled && properties.can_be_pinned === true,
      canGetReadDate: settled && message.outgoing && this.store.getChat(chatId)?.kind === 'private' && properties.can_get_read_date === true };
  }
  async readDate(chatId: number, messageId: number): Promise<MessageReadDate> {
    const readEpoch = this.readDateEpoch;
    const check = (): void => { if (this.stopped || readEpoch !== this.readDateEpoch || !this.readAllowed()) throw new Error('当前不能查询已读时间'); };
    check();
    const target = await this.inspect(chatId, messageId);
    check();
    if (!target.canGetReadDate) throw new Error('此消息暂不允许查询已读时间');
    const chat = await this.request('getChat', { chat_id: chatId });
    check();
    if (chat['@type'] !== 'chat' || numberValue(chat.id) !== chatId || asObject(chat.type)['@type'] !== 'chatTypePrivate') throw new Error('已读时间仅支持私聊中已发出的消息');
    const value = await this.request('getMessageReadDate', { chat_id: chatId, message_id: messageId });
    check();
    const current = await this.inspect(chatId, messageId);
    check();
    if (!current.canGetReadDate || current.message.date !== target.message.date) throw new Error('消息或已读时间权限已变化，请重新打开');
    return decodeReadDate(value, target.message.date);
  }
  async requireReply(chatId: number, messageId: number): Promise<void> {
    if (!(await this.inspect(chatId, messageId)).canReply) throw new Error('此消息不能回复');
  }
  async editCaption(chatId: number, messageId: number, text: string, entities: TdObject[], original: string, above: boolean, active: () => boolean): Promise<void> {
    const visibilityEpoch = this.readDateEpoch;
    validateText(text, entities, 1024, true);
    const savedEntities = JSON.parse(JSON.stringify(entities)) as TdObject[];
    const formatted = text ? { '@type': 'formattedText', text, entities: savedEntities } : null;
    const target = await this.inspect(chatId, messageId);
    const media = target.message.media;
    if (visibilityEpoch !== this.readDateEpoch || !active() || !this.readAllowed() || !media || !original || target.captionSource !== original) throw new Error('原说明、媒体或编辑权限已变化，请重新打开消息');
    if (above && !['photo', 'video', 'animation'].includes(media.kind) || target.message.mediaAlbumId && above !== (media.captionAbove === true)) throw new Error('当前媒体不支持这种说明位置');
    if (media.caption === text && (media.captionAbove === true) === above && JSON.stringify(target.message.textEntities) === JSON.stringify(savedEntities)) return;
    const revision = this.store.currentRevision();
    const edited = await this.request('editMessageCaption', { chat_id: chatId, message_id: messageId, reply_markup: null, caption: formatted, show_caption_above_media: above });
    const result = decodeMessage(edited), actual = asObject(asObject(edited.content).caption);
    if (edited['@type'] !== 'message' || edited.chat_id !== chatId || edited.id !== messageId || edited.sending_state != null || isScheduledMessage(edited) ||
      result.date !== target.message.date || result.senderId !== target.message.senderId || result.senderKind !== target.message.senderKind ||
      result.outgoing !== target.message.outgoing || result.contentType !== target.message.contentType || result.media?.file.id !== media.file.id || result.mediaAlbumId !== target.message.mediaAlbumId ||
      (result.media?.captionAbove === true) !== above || actual['@type'] !== 'formattedText' || actual.text !== text || !captionEntitiesConfirmed(savedEntities, actual.entities)) {
      throw new Error('说明修改结果未确认，请检查原消息');
    }
    this.store.mergeEdited(edited, revision);
  }
  async edit(chatId: number, messageId: number, text: string, entities: TdObject[] = []): Promise<void> {
    validateText(text, entities);
    const target = await this.inspect(chatId, messageId);
    if (!target.canEdit) throw new Error('此消息暂不能编辑');
    const revision = this.store.currentRevision();
    const edited = await this.request('editMessageText', { chat_id: chatId, message_id: messageId, reply_markup: null,
      input_message_content: { '@type': 'inputMessageText', text: { '@type': 'formattedText', text, entities },
        link_preview_options: { '@type': 'linkPreviewOptions', is_disabled: false }, clear_draft: false } });
    if (edited['@type'] !== 'message' || edited.chat_id !== chatId || edited.id !== messageId || isScheduledMessage(edited)) {
      throw new Error('编辑结果无效，请刷新后检查消息');
    }
    // A later live edit/delete must win over this RPC response.
    this.store.mergeEdited(edited, revision);
  }
  async remove(chatId: number, messageId: number, revoke: boolean): Promise<void> {
    const kind = this.store.getChat(chatId)?.kind;
    if (!revoke && (kind === 'supergroup' || kind === 'channel' || kind === 'secret')) throw new Error('此会话的删除会对所有成员生效');
    const target = await this.inspect(chatId, messageId);
    if (revoke ? !target.canDeleteAll : !target.canDeleteSelf) throw new Error('删除权限已变更，请重新打开消息菜单');
    const result = await this.request('deleteMessages', { chat_id: chatId, message_ids: [messageId], revoke });
    if (result['@type'] !== 'ok') throw new Error('删除未确认，请刷新后检查消息');
    this.store.apply({ '@type': 'updateDeleteMessages', chat_id: chatId, message_ids: [messageId], is_permanent: true });
  }
  async forward(fromChatId: number, messageId: number, toChatId: number, options?: ForwardOptions): Promise<void> {
    const flags = forwardFlags(options);
    if (!Number.isSafeInteger(toChatId) || !toChatId) throw new Error('请选择目标会话');
    const target = await this.inspect(fromChatId, messageId);
    if (flags.sendCopy ? !target.canForwardCopy : !target.canForward) throw new Error(flags.sendCopy ? '此消息不允许发送内容副本' : '此消息不允许转发');
    const destination = await this.request('getChat', { chat_id: toChatId });
    if (destination['@type'] !== 'chat' || numberValue(destination.id) !== toChatId) throw new Error('目标会话不可用');
    if (asObject(destination.type)['@type'] === 'chatTypeSecret') throw new Error('暂不支持转发到秘密聊天');
    if (asObject(destination.type)['@type'] === 'chatTypePrivate' && (asObject(destination.block_list)['@type'] === 'blockListMain' || this.store.getChat(toChatId)?.blockList === 'main')) throw new Error('请先取消屏蔽目标发送者后再转发');
    const result = await this.request('forwardMessages', { chat_id: toChatId, topic_id: null, from_chat_id: fromChatId,
      message_ids: [messageId], options: null, send_copy: flags.sendCopy, remove_caption: flags.removeCaption });
    const messages = Array.isArray(result.messages) ? result.messages : [];
    if (result['@type'] !== 'messages' || messages.length !== 1 || !messages[0] ||
      asObject(messages[0])['@type'] !== 'message' || asObject(messages[0]).chat_id !== toChatId || !Number.isSafeInteger(asObject(messages[0]).id) || Number(asObject(messages[0]).id) <= 0 || isScheduledMessage(messages[0])) {
      throw new Error('转发未完成，请检查消息权限或目标会话');
    }
    const sent = asObject(messages[0]);
    if (asObject(sent.sending_state)['@type'] === 'messageSendingStateFailed') {
      throw new Error(textValue(asObject(asObject(sent.sending_state).error).message, '转发失败'));
    }
    this.store.mergeSent(sent);
  }
  cancelReadDateQueries(): void { this.readDateEpoch++; }
  stop(): void { this.stopped = true; this.epoch++; this.cancelReadDateQueries(); }
}
