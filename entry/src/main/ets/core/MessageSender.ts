import { asObject, decodeMessage, numberValue, textValue } from './Models';
import type { MediaSummary, MessageSummary, TdObject } from './Models';
import {savedAnimationContent} from './SavedAnimationContent';
import { ChatStore } from './ChatStore';
import { MessageActions, validateText } from './MessageActions';
import { SocialService } from './SocialService';
import { TdClient, TdError } from './TdClient';
import type { MentionRange } from './SocialModels';
import { attachmentContent, validateAttachment } from './OutgoingAttachment';
import type { OutgoingAttachment, AttachmentStorage } from './OutgoingAttachment';
import { verifyTopicReply } from './TopicReply';
import { isScheduledMessage } from './MessageSchedule';
import { verifySelfDestructRecipient, verifySelfDestructReceipt } from './SelfDestructRecipient';
import { nonzeroInt64 } from './Int64';

export function mentionEntities(text: string, mentions: MentionRange[]): TdObject[] {
  const sorted = mentions.slice().sort((a, b) => a.offset - b.offset);
  if (sorted.some((mention, index) => !Number.isSafeInteger(mention.userId) || mention.userId <= 0 ||
    !Number.isInteger(mention.offset) || !Number.isInteger(mention.length) || mention.offset < 0 || mention.length <= 0 ||
    mention.offset + mention.length > text.length || (index > 0 && mention.offset < sorted[index - 1].offset + sorted[index - 1].length))) {
    throw new Error('提及成员的位置无效，请重新选择');
  }
  return sorted.map(mention => ({ '@type': 'textEntity', offset: mention.offset, length: mention.length,
    type: { '@type': 'textEntityTypeMentionName', user_id: mention.userId } }));
}

export class MessageSender {
  private client: TdClient;
  private store: ChatStore;
  private actions: MessageActions;
  private social: SocialService;
  private epoch: number = 0;
  private stopped: boolean = false;
  private submitting = new Set<number>();
  private retries = new Map<string, Promise<void>>();
  private storage: AttachmentStorage | undefined;
  private uncertainSelfDestruct = new Set<string>();
  private uncertainAlbums = new Set<string>();
  inFlight(chatId: number): boolean { return this.submitting.has(chatId) || Array.from(this.retries.keys()).some(key => key.startsWith(`${chatId}:`)); }
  anyInFlight(): boolean { return this.submitting.size > 0 || this.retries.size > 0; }
  constructor(client: TdClient, store: ChatStore, actions: MessageActions, social: SocialService, storage?: AttachmentStorage) {
    this.client = client; this.store = store; this.actions = actions; this.social = social;
    this.storage = storage;
  }
  private access(chatId: number): void {
    if (this.stopped) throw new Error('连接已关闭');
    const access = this.social.access(chatId);
    if (!access.canSend) throw new Error(access.reason);
  }
  async sendText(chatId: number, text: string, entities: TdObject[], replyId: number, isCurrent: () => boolean): Promise<MessageSummary> {
    this.access(chatId); validateText(text, entities);
    const source = this.store.getChat(chatId), secret = source?.kind === 'secret';
    const check = (): void => {
      this.access(chatId);
      const current = this.store.getChat(chatId);
      if (current?.kind !== source?.kind || current?.peerId !== source?.peerId) throw new Error('会话目标已变化');
      if (secret && (current?.kind !== 'secret' || current.secretId !== source.secretId || current.peerId !== source.peerId)) throw new Error('秘密聊天目标已变化');
    };
    return this.sendContent(chatId, { '@type': 'inputMessageText', text: { '@type': 'formattedText', text, entities },
      clear_draft: false, link_preview_options: { '@type': 'linkPreviewOptions', is_disabled: secret } }, replyId, isCurrent, check, secret ? () => this.social.verifyTextTarget(chatId, true) : undefined);
  }
  async sendTopicText(chatId: number, topicId: number, text: string, isCurrent: () => boolean, replyId: number = 0): Promise<MessageSummary> {
    if (!Number.isInteger(topicId) || topicId <= 0 || topicId > 2147483647) throw new Error('话题目标无效');
    this.access(chatId); validateText(text, []);
    return this.sendContent(chatId, { '@type': 'inputMessageText', text: { '@type': 'formattedText', text, entities: [] },
      clear_draft: false, link_preview_options: { '@type': 'linkPreviewOptions', is_disabled: false } }, replyId, isCurrent, () => this.access(chatId), undefined, topicId);
  }
  async sendThreadText(chatId: number, threadId: number, text: string, isCurrent: () => boolean, verifySource: () => Promise<void>): Promise<MessageSummary> {
    if (!Number.isSafeInteger(threadId) || threadId <= 0 || typeof verifySource !== 'function') throw new Error('评论目标无效');
    const check = (): void => { if (this.stopped || !this.social.canComment(chatId)) throw new Error('当前讨论组不允许发送评论'); };
    check(); validateText(text, []);
    return this.sendContent(chatId, { '@type': 'inputMessageText', text: { '@type': 'formattedText', text, entities: [] },
      clear_draft: false, link_preview_options: { '@type': 'linkPreviewOptions', is_disabled: false } }, 0, isCurrent,
      check, verifySource, 0, undefined, threadId);
  }
  async sendAttachment(chatId: number, file: OutgoingAttachment, caption: string, entities: TdObject[], replyId: number, isCurrent: () => boolean): Promise<MessageSummary> {
    file = { ...file };
    validateAttachment(file); validateText(caption, entities, 1024, true);
    const source = this.store.getChat(chatId), secret = source?.kind === 'secret';
    const once = file.selfDestruct !== undefined, key = `${chatId}:${file.path}`, generation = this.client.connectionGeneration;
    if (this.uncertainSelfDestruct.has(key) || this.uncertainAlbums.has(key)) throw new Error('此附件上次发送结果未确认，请检查记录，当前连接不重复提交');
    if (once && (source?.kind !== 'private' || this.uncertainSelfDestruct.size >= 64)) throw new Error('此会话暂不能发送一次性媒体');
    const check = (): void => {
      if (this.stopped) throw new Error('连接已关闭');
      const current = this.store.getChat(chatId);
      if (once && (!isCurrent() || this.client.connectionGeneration !== generation || current?.kind !== 'private' || current.peerId !== source?.peerId)) throw new Error('一次性媒体目标已变化');
      if ((secret || current?.kind === 'secret') && (current?.kind !== source?.kind || current?.secretId !== source?.secretId || current?.peerId !== source?.peerId)) throw new Error('秘密聊天附件目标已变化');
      const access = this.social.mediaAccess(chatId, file.kind);
      if (!access.allowed) throw new Error(access.reason);
    };
    check();
    let dispatched = false;
    try {
      const result = await this.sendContent(chatId, attachmentContent(file, caption, entities), replyId, isCurrent, check, async () => {
        const owner = once ? await verifySelfDestructRecipient(this.client, chatId, source?.peerId || 0, check) : 0;
        if (secret || once) {
          if (!this.storage?.verify || !this.storage.protect) throw new Error('此连接尚未提供受限附件校验');
          const identity = await this.storage.verify(file); check();
          if (typeof identity !== 'string' || !identity) throw new Error('附件身份未确认');
          await this.storage.protect(file); check();
          if (await this.storage.verify(file) !== identity) throw new Error('附件文件已变化，请重新选择');
          check();
          if (secret) await this.social.verifyTextTarget(chatId, true);
          if (once) await verifySelfDestructRecipient(this.client, chatId, source?.peerId || 0, check, owner);
        } else await this.storage?.protect?.(file);
        }, 0, once ? () => {
        if (this.uncertainSelfDestruct.size >= 64) throw new Error('请先核对已有的一次性媒体发送结果');
        dispatched = true; this.uncertainSelfDestruct.add(key);
      } : undefined, 0,
        once ? raw => verifySelfDestructReceipt(raw, file.kind, file.selfDestruct!) : undefined);
      if (once) this.uncertainSelfDestruct.delete(key);
      return result;
    } catch (error) {
      if (once && dispatched && error instanceof TdError && error.code >= 400 && error.code < 500 && error.code !== 408) this.uncertainSelfDestruct.delete(key);
      throw error;
    }
  }
  async sendTopicAttachment(chatId: number, topicId: number, file: OutgoingAttachment, caption: string, replyId: number, isCurrent: () => boolean): Promise<MessageSummary> {
    if (!Number.isInteger(topicId) || topicId <= 0 || topicId > 2147483647) throw new Error('话题目标无效');
    validateAttachment(file); validateText(caption, [], 1024, true);
    if (file.selfDestruct !== undefined) throw new Error('话题不支持一次性媒体');
    const check = (): void => { this.access(chatId); const access = this.social.mediaAccess(chatId, file.kind); if (!access.allowed) throw new Error(access.reason); };
    check();
    return this.sendContent(chatId, attachmentContent(file, caption, []), replyId, isCurrent, check, () => this.storage?.protect?.(file) || Promise.resolve(), topicId);
  }
  async sendAlbum(chatId: number, files: OutgoingAttachment[], caption: string, isCurrent: () => boolean, onDispatch: () => void): Promise<MessageSummary[]> {
    files = files.map(file => ({ ...file })); validateText(caption, [], 1024, true);
    if (files.length < 2 || files.length > 10 || new Set(files.map(file => file.path)).size !== files.length || files.reduce((sum, file) => sum + file.size, 0) > 536870912) throw new Error('相册需要 2–10 个独立附件，总大小不超过 512 MiB');
    files.forEach(file => { validateAttachment(file); if (!['photo', 'video'].includes(file.kind) || file.selfDestruct !== undefined) throw new Error('相册仅支持普通照片和视频'); });
    const source = this.store.getChat(chatId), epoch = this.epoch, generation = this.client.connectionGeneration;
    if (!source || !['private', 'group', 'supergroup', 'channel'].includes(source.kind || '') || !this.storage?.verify || !this.storage.protect || typeof onDispatch !== 'function') throw new Error('此会话或连接暂不支持相册');
    const keys = files.map(file => `${chatId}:${file.path}`);
    if (keys.some(key => this.uncertainAlbums.has(key) || this.uncertainSelfDestruct.has(key)) || this.uncertainAlbums.size + keys.length > 64 || this.submitting.has(chatId)) throw new Error('请先核对已有附件发送结果');
    const guard = (): void => {
      if (this.stopped || epoch !== this.epoch || generation !== this.client.connectionGeneration || !isCurrent()) throw new Error('相册发送已结束');
      const chat = this.store.getChat(chatId);
      if (chat?.kind !== source.kind || chat?.peerId !== source.peerId) throw new Error('相册目标已变化');
      files.forEach(file => { const access = this.social.mediaAccess(chatId, file.kind); if (!access.allowed) throw new Error(access.reason); });
    };
    const verify = async (owner: number): Promise<number> => {
      guard(); const me = await this.client.request('getMe'); guard();
      if (me['@type'] !== 'user' || !Number.isSafeInteger(me.id) || Number(me.id) <= 0 || owner && me.id !== owner) throw new Error('相册账号已变化');
      await this.social.chat(chatId); guard();
      if (['group', 'supergroup', 'channel'].includes(source.kind || '')) { await this.social.group(chatId); guard(); }
      const checked = await this.client.request('getMe'); guard();
      if (checked['@type'] !== 'user' || checked.id !== me.id) throw new Error('相册账号回读未确认');
      return Number(me.id);
    };
    let dispatched = false; this.submitting.add(chatId);
    try {
      const owner = await verify(0), identities: string[] = [];
      for (const file of files) { const identity = await this.storage.verify(file); guard(); if (typeof identity !== 'string' || !identity) throw new Error('相册文件身份不明'); identities.push(identity); }
      for (const file of files) { await this.storage.protect(file); guard(); }
      for (let index = 0; index < files.length; ++index) { if (await this.storage.verify(files[index]) !== identities[index]) throw new Error('相册文件已变化'); guard(); }
      await verify(owner); guard();
      if (this.uncertainAlbums.size + keys.length > 64) throw new Error('请先核对已有相册');
      keys.forEach(key => this.uncertainAlbums.add(key)); dispatched = true; onDispatch(); guard();
      const result = await this.client.request('sendMessageAlbum', { chat_id: chatId, topic_id: null, reply_to: null, options: null,
        input_message_contents: files.map((file, index) => attachmentContent(file, index === 0 ? caption : '', [])) });
      if (this.stopped || epoch !== this.epoch || generation !== this.client.connectionGeneration) throw new Error('相册连接已关闭');
      const rows = Array.isArray(result.messages) ? result.messages.map(asObject) : [], album = nonzeroInt64(rows[0]?.media_album_id);
      if (result['@type'] !== 'messages' || rows.length !== files.length || !album || new Set(rows.map(row => row.id)).size !== rows.length || rows.some((row, index) =>
        row['@type'] !== 'message' || row.chat_id !== chatId || !Number.isSafeInteger(row.id) || Number(row.id) <= 0 || row.is_outgoing !== true || isScheduledMessage(row) ||
        nonzeroInt64(row.media_album_id) !== album || row.self_destruct_type != null || asObject(row.content)['@type'] !== (files[index].kind === 'photo' ? 'messagePhoto' : 'messageVideo'))) throw new Error('相册回执未确认，请检查记录，不重复发送');
      rows.forEach(row => this.store.mergeSent(row)); keys.forEach(key => this.uncertainAlbums.delete(key)); return rows.map(decodeMessage);
    } catch (error) {
      if (dispatched && error instanceof TdError && error.code >= 400 && error.code < 500 && error.code !== 408) keys.forEach(key => this.uncertainAlbums.delete(key));
      throw error;
    } finally { this.submitting.delete(chatId); }
  }
  // Not exposed in UI until a fresh account/catalog/target confirmation actor
  // supplies verifySource. Reuse the same per-chat submission lock as text.
  async sendSavedAnimation(chatId: number, media: MediaSummary, caption: string, replyId: number, isCurrent: () => boolean, verifySource: () => Promise<void>, onDispatch?: () => void): Promise<MessageSummary> {
    if (typeof verifySource !== 'function') throw new Error('缺少收藏动图来源核对');
    const content = savedAnimationContent(media, caption);
    const check = (): void => {
      if (this.stopped) throw new Error('连接已关闭');
      const access = this.social.mediaAccess(chatId, 'animation');
      if (!access.allowed) throw new Error(access.reason);
    };
    check();
    return this.sendContent(chatId, content, replyId, isCurrent, check, verifySource, 0, onDispatch);
  }
  private async sendContent(chatId: number, content: TdObject, replyId: number, isCurrent: () => boolean, check: () => void, protect?: () => Promise<void>, topicId: number = 0, onDispatch?: () => void, threadId: number = 0, verifyReceipt?: (raw: TdObject) => void): Promise<MessageSummary> {
    if (this.submitting.has(chatId)) throw new Error('此会话正在提交消息，请稍后再发送');
    const epoch = this.epoch;
    this.submitting.add(chatId);
    try {
      if (replyId) { if (topicId) await verifyTopicReply(this.client, chatId, topicId, replyId, isCurrent); else await this.actions.requireReply(chatId, replyId); }
      if (epoch !== this.epoch || !isCurrent()) throw new Error('会话已切换，请重新发送');
      check();
      if (protect) {
        await protect();
        if (epoch !== this.epoch || !isCurrent()) throw new Error('会话已切换，请重新发送');
        check();
      }
      onDispatch?.();
      const result = await this.client.request('sendMessage', { chat_id: chatId,
        topic_id: threadId ? { '@type': 'messageTopicThread', message_thread_id: threadId } : topicId ? { '@type': 'messageTopicForum', forum_topic_id: topicId } : null,
        reply_to: replyId ? { '@type': 'inputMessageReplyToMessage', message_id: replyId, quote: null, checklist_task_id: 0, poll_option_id: '' } : null,
        input_message_content: content });
      if (epoch !== this.epoch || this.stopped) throw new Error('连接已关闭');
      if (result['@type'] !== 'message' || result.chat_id !== chatId || !Number.isSafeInteger(result.id) || Number(result.id) <= 0 || isScheduledMessage(result)) throw new Error('发送结果暂未确认，请先检查聊天记录，避免重复发送');
      if (topicId && (asObject(result.topic_id)['@type'] !== 'messageTopicForum' || asObject(result.topic_id).forum_topic_id !== topicId)) throw new Error('话题发送结果暂未确认，请先检查记录');
      if (threadId && (asObject(result.topic_id)['@type'] !== 'messageTopicThread' || asObject(result.topic_id).message_thread_id !== threadId)) throw new Error('评论发送结果需要核对，请先刷新帖子评论');
      verifyReceipt?.(result);
      this.store.mergeSent(result);
      return decodeMessage(result);
    } catch (error) {
      if (error instanceof TdError && error.code === 408) throw new Error('发送结果暂未确认，请先检查聊天记录，避免重复发送');
      throw error;
    } finally { this.submitting.delete(chatId); }
  }
  retry(chatId: number, messageId: number): Promise<void> {
    const key = `${chatId}:${messageId}`;
    const previous = this.retries.get(key);
    if (previous) return previous;
    const flight = this.retryMessage(chatId, messageId).finally(() => { if (this.retries.get(key) === flight) this.retries.delete(key); });
    this.retries.set(key, flight);
    return flight;
  }
  private async retryMessage(chatId: number, messageId: number): Promise<void> {
    if (this.stopped) throw new Error('连接已关闭');
    const source = this.store.getChat(chatId), secret = source?.kind === 'secret';
    const epoch = this.epoch;
    const raw = await this.client.request('getMessage', { chat_id: chatId, message_id: messageId });
    if (epoch !== this.epoch || this.stopped) throw new Error('连接已关闭');
    if (raw['@type'] !== 'message' || raw.chat_id !== chatId || raw.id !== messageId || isScheduledMessage(raw)) throw new Error('失败消息已不可用');
    const failed = asObject(raw.sending_state);
    if (failed['@type'] !== 'messageSendingStateFailed' || failed.can_retry !== true) throw new Error('此消息不能重试');
    if (failed.need_another_sender === true || failed.need_another_reply_quote === true || failed.need_drop_reply === true || numberValue(failed.required_paid_message_star_count) > 0) {
      throw new Error('此消息需先调整身份、回复或付费信息，当前不能直接重试');
    }
    if (typeof failed.retry_after === 'number' && failed.retry_after > 0) throw new Error(`请在 ${Math.ceil(failed.retry_after)} 秒后重试`);
    const type = asObject(raw.content)['@type'];
    const mediaKind = type === 'messagePhoto' ? 'photo' : type === 'messageVideo' ? 'video' : type === 'messageAnimation' ? 'animation' : type === 'messageVoiceNote' ? 'voice' : type === 'messageDocument' ? 'document' : '';
    if (mediaKind) { const access = this.social.mediaAccess(chatId, mediaKind); if (!access.allowed) throw new Error(access.reason); }
    else this.access(chatId);
    if (secret || this.store.getChat(chatId)?.kind === 'secret') {
      await this.social.verifyTextTarget(chatId, true);
      if (epoch !== this.epoch || this.stopped) throw new Error('连接已关闭');
      const current = this.store.getChat(chatId);
      if (!secret || current?.kind !== 'secret' || current.secretId !== source.secretId || current.peerId !== source.peerId) throw new Error('秘密聊天重试目标已变化');
      if (mediaKind) { const access = this.social.mediaAccess(chatId, mediaKind); if (!access.allowed) throw new Error(access.reason); }
      else this.access(chatId);
    }
    const expiry = asObject(raw.self_destruct_type);
    const once = !secret && raw.self_destruct_type != null;
    const seconds = expiry['@type'] === 'messageSelfDestructTypeImmediately' ? -1 : numberValue(expiry.self_destruct_time);
    if (once) {
      if (source?.kind !== 'private' || !['photo', 'video', 'voice'].includes(mediaKind) || seconds !== -1 && (expiry['@type'] !== 'messageSelfDestructTypeTimer' || !Number.isInteger(seconds) || seconds < 1 || seconds > 60)) throw new Error('一次性媒体重试来源不明确');
      verifySelfDestructReceipt(raw, mediaKind, seconds);
      await verifySelfDestructRecipient(this.client, chatId, source.peerId || 0, () => {
        if (epoch !== this.epoch || this.stopped || this.store.getChat(chatId)?.kind !== 'private' || this.store.getChat(chatId)?.peerId !== source.peerId || !this.social.mediaAccess(chatId, mediaKind).allowed) throw new Error('一次性媒体重试目标已变化');
      });
    }
    const revision = this.store.currentRevision();
    const result = await this.client.request('resendMessages', { chat_id: chatId, message_ids: [messageId], quote: null, paid_message_star_count: 0 });
    if (epoch !== this.epoch || this.stopped) throw new Error('连接已关闭');
    const values = Array.isArray(result.messages) ? result.messages : [];
    const sent = asObject(values[0]);
    if (result['@type'] !== 'messages' || values.length !== 1 || sent['@type'] !== 'message' || sent.chat_id !== chatId || !Number.isSafeInteger(sent.id) || Number(sent.id) <= 0 || isScheduledMessage(sent)) {
      throw new Error('重试未完成，原失败消息仍保留');
    }
    if (once) verifySelfDestructReceipt(sent, mediaKind, seconds);
    if (numberValue(sent.id) !== messageId) this.store.apply({ '@type': 'updateDeleteMessages', chat_id: chatId, message_ids: [messageId], is_permanent: true });
    this.store.mergeResent(sent, revision);
    const current = this.store.listMessages(chatId).find(message => message.id === numberValue(sent.id));
    if (current?.state === 'failed') throw new Error(current.sendError || textValue(asObject(asObject(sent.sending_state).error).message, '再次发送失败'));
  }
  stop(): void { this.stopped = true; this.epoch++; this.retries.clear(); }
}
