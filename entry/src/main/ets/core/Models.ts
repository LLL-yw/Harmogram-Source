import { decodeReactions } from './ReactionModels';
import type { ReactionState } from './ReactionModels';
import { serviceMessageDescription } from './ServiceMessageText';
import type { ServiceMessageDescription } from './ServiceMessageText';
import { decodeMessageWebPreview } from './MessageWebPreview';
import type { MessageWebPreview } from './MessageWebPreview';
import { decodeVoiceWaveform, voiceWaveformBars } from './VoiceWaveform';
import { decodePoll } from './PollModels';
import type { PollSummary } from './PollModels';
import { nonzeroInt64 } from './Int64';
import { unsupportedContent } from './UnsupportedContent';
import type { UnsupportedContent } from './UnsupportedContent';
export interface ChatSummary {
  secretId?: number;
  avatarFileId?: number;
  avatarPath?: string;
  id: number;
  title: string;
  preview: string;
  previewCanSave?: boolean;
  order: string;
  archiveOrder?: string;
  archivePinned?: boolean;
  unreadCount: number;
  lastMessageDate: number;
  lastMessageId?: number;
  isPinned: boolean;
  isMarkedAsUnread?: boolean;
  manualUnreadRevision?: number;
  notificationSettings?: TdObject;
  notificationReceivedAt?: number;
  kind?: string;
  peerId?: number;
  permissions?: TdObject;
  hasProtectedContent?: boolean;
  blockList?: string;
  draftText?: string;
  lastReadOutboxId?: number;
}

export interface MessageSummary {
  unsupported?: UnsupportedContent;
  mediaAlbumId?: string;
  id: number;
  chatId: number;
  date: number;
  text: string;
  outgoing: boolean;
  state: string;
  media?: MediaSummary;
  senderId?: number;
  senderKind?: string;
  senderName?: string;
  senderUsername?: string;
  senderAvatar?: string;
  contentType?: string;
  service?: ServiceMessageDescription;
  webPreview?: MessageWebPreview;
  textEntities?: TdObject[];
  canSave?: boolean;
  edited?: boolean;
  isPinned?: boolean;
  reactions?: ReactionState;
  replyToChatId?: number;
  replyToMessageId?: number;
  replyPreview?: string;
  forwardLabel?: string;
  forwardSenderId?: number;
  sendError?: string;
  canRetry?: boolean;
  retryAfter?: number;
  receipt?: string;
  persistentMediaBlocked?: boolean;
  poll?: PollSummary;
}

export interface MediaFile {
  id: number;
  size: number;
  expectedSize: number;
  downloadedSize: number;
  path: string;
  canDownload: boolean;
  downloading: boolean;
  completed: boolean;
  error: string;
  uploadedSize?: number;
  uploading?: boolean;
  uploadCompleted?: boolean;
}

export interface MediaSummary {
  captionAbove?: boolean;
  kind: string;
  file: MediaFile;
  thumbnail?: MediaFile;
  width: number;
  height: number;
  duration: number;
  fileName: string;
  caption: string;
  spoiler: boolean;
  title?: string;
  performer?: string;
  waveform?: number[];
  listened?: boolean;
  mimeType?: string;
  sourceChatId?: number;
  sourceMessageId?: number;
  canSave?: boolean;
}

// File progress is rendered by a subscribed MediaCard. Keep its parent row and touch targets stable.
export function messageRenderFingerprint(message: MessageSummary): string {
  const media = message.media;
  return JSON.stringify([message.id, message.chatId, message.date, message.text, message.outgoing, message.state,
    message.senderId, message.senderKind, message.senderName, message.senderUsername, message.senderAvatar,
    message.contentType, message.unsupported, message.mediaAlbumId, message.service, message.webPreview, message.textEntities, message.canSave, media?.canSave, message.edited, message.isPinned, message.reactions, message.replyToChatId, message.replyToMessageId, message.replyPreview,
    message.forwardLabel, message.forwardSenderId, message.sendError, message.canRetry, message.retryAfter, message.receipt, message.poll,
    media ? [media.kind, media.file.id, media.thumbnail?.id, media.width, media.height,
      media.duration, media.fileName, media.caption, media.captionAbove, media.spoiler, media.title, media.performer, media.waveform, media.listened, media.mimeType] : null]);
}

export function decodeFile(value: unknown): MediaFile {
  const item = asObject(value);
  const local = asObject(item.local);
  const remote = asObject(item.remote);
  const path = textValue(local.path);
  const safePath = path.startsWith('/') && !path.includes('\0') ? path : '';
  return {
    id: numberValue(item.id), size: Math.max(0, numberValue(item.size)),
    expectedSize: Math.max(0, numberValue(item.expected_size)),
    downloadedSize: Math.max(0, numberValue(local.downloaded_size)),
    path: safePath, canDownload: local.can_be_downloaded === true,
    downloading: local.is_downloading_active === true,
    completed: local.is_downloading_completed === true && safePath.length > 0, error: '',
    uploadedSize: Math.max(0, numberValue(remote.uploaded_size)), uploading: remote.is_uploading_active === true,
    uploadCompleted: remote.is_uploading_completed === true
  };
}

function integer(value:unknown,maximum:number):boolean{return typeof value==='number'&&Number.isSafeInteger(value)&&value>=0&&value<=maximum;}
export function decodeAnimationMedia(value:unknown):MediaSummary|undefined{
 const content=asObject(value),animation=asObject(content.animation),rawFile=asObject(animation.animation),caption=asObject(content.caption);
 if(content['@type']!=='messageAnimation'||content.is_secret!==false||typeof content.has_spoiler!=='boolean'||animation['@type']!=='animation'||typeof animation.has_stickers!=='boolean'||!integer(animation.width,16384)||!integer(animation.height,16384)||!integer(animation.duration,86400)||!['video/mp4','image/gif'].includes(String(animation.mime_type))||typeof animation.file_name!=='string'||animation.file_name.length>1024||caption['@type']!=='formattedText'||typeof caption.text!=='string'||caption.text.length>65536||!Array.isArray(caption.entities)||rawFile['@type']!=='file'||!integer(rawFile.id,2147483647)||rawFile.id===0||!integer(rawFile.size,Number.MAX_SAFE_INTEGER)||!integer(rawFile.expected_size,Number.MAX_SAFE_INTEGER))return undefined;
 const file=decodeFile(rawFile),thumbnail=asObject(animation.thumbnail),thumbRaw=asObject(thumbnail.file),thumbnailFile=decodeFile(thumbRaw),mime=String(animation.mime_type);
 const safeName=animation.file_name.length>0&&animation.file_name.length<=255&&!/[\\/\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(animation.file_name)?animation.file_name:`animation-${file.id}.${mime==='video/mp4'?'mp4':'gif'}`;
 return {kind:'animation',file,thumbnail:thumbnail['@type']==='thumbnail'&&thumbRaw['@type']==='file'&&integer(thumbnailFile.id,2147483647)&&thumbnailFile.id>0?thumbnailFile:undefined,width:Number(animation.width),height:Number(animation.height),duration:Number(animation.duration),fileName:safeName,caption:caption.text,spoiler:content.has_spoiler,mimeType:mime};
}

export function decodeMedia(value: unknown): MediaSummary | undefined {
  const content = asObject(value);
  // Self-destructing media needs a separate lifecycle; do not expose it as a persistent download.
  if (content.is_secret === true) return undefined;
  if (content['@type'] === 'messageAnimation') return decodeAnimationMedia(content);
  const caption = textValue(asObject(content.caption).text);
  if (content['@type'] === 'messageVoiceNote') {
    const voice = asObject(content.voice_note), rawFile = asObject(voice.voice), file = decodeFile(rawFile);
    if (voice['@type'] !== 'voiceNote' || rawFile['@type'] !== 'file' || !Number.isInteger(file.id) || file.id <= 0 || file.id > 2147483647 || !Number.isInteger(voice.duration) || numberValue(voice.duration) <= 0) return undefined;
    return { kind: 'voice', file, width: 0, height: 0, duration: numberValue(voice.duration), fileName: `voice-${file.id}`, caption, spoiler: false,
      title: '语音消息', performer: '语音消息', waveform: voiceWaveformBars(decodeVoiceWaveform(voice.waveform)), listened: typeof content.is_listened === 'boolean' ? content.is_listened : undefined, mimeType: textValue(voice.mime_type) };
  }
  if (content['@type'] === 'messageAudio') {
    const audio = asObject(content.audio), file = decodeFile(audio.audio);
    if (file.id <= 0) return undefined;
    const cover = decodeFile(asObject(audio.album_cover_thumbnail).file);
    return { kind: 'audio', file, thumbnail: cover.id > 0 ? cover : undefined, width: 0, height: 0,
      duration: Math.max(0, numberValue(audio.duration)), fileName: textValue(audio.file_name, `audio-${file.id}`),
      title: textValue(audio.title), performer: textValue(audio.performer), caption, spoiler: false };
  }
  if (content['@type'] === 'messageDocument') {
    const document = asObject(content.document), file = decodeFile(document.document);
    if (file.id <= 0) return undefined;
    return { kind: 'document', file, width: 0, height: 0, duration: 0, caption, spoiler: false,
      fileName: textValue(document.file_name, `document-${file.id}`) };
  }
  if (content['@type'] === 'messagePhoto') {
    const photo = asObject(content.photo);
    if (!Array.isArray(photo.sizes)) return undefined;
    const sizes = photo.sizes.map(asObject).filter((size) => numberValue(asObject(size.photo).id) > 0);
    sizes.sort((a, b) => numberValue(b.width) * numberValue(b.height) - numberValue(a.width) * numberValue(a.height));
    if (!sizes.length) return undefined;
    const file = decodeFile(sizes[0].photo);
    return { kind: 'photo', file, width: numberValue(sizes[0].width), height: numberValue(sizes[0].height),
      duration: 0, fileName: `photo-${file.id}.jpg`, caption, spoiler: content.has_spoiler === true };
  }
  if (content['@type'] === 'messageVideo') {
    const video = asObject(content.video);
    const file = decodeFile(video.video);
    if (file.id <= 0) return undefined;
    const thumbnail = decodeFile(asObject(video.thumbnail).file);
    return { kind: 'video', file, thumbnail: thumbnail.id > 0 ? thumbnail : undefined,
      width: numberValue(video.width), height: numberValue(video.height), duration: numberValue(video.duration),
      fileName: textValue(video.file_name, `video-${file.id}.mp4`), caption, spoiler: content.has_spoiler === true };
  }
  return undefined;
}

export function formatBytes(value: number): string {
  if (value <= 0) return '大小未知';
  if (value < 1024) return `${value} B`;
  if (value < 1048576) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1048576).toFixed(1)} MB`;
}

export function uploadProgress(file: MediaFile): number {
  if (file.uploadCompleted) return 100;
  const total = Math.max(file.size, file.expectedSize);
  return total > 0 ? Math.max(0, Math.min(99, Math.floor((file.uploadedSize || 0) * 100 / total))) : 0;
}

export function fileProgress(file: MediaFile): number {
  if (file.completed) return 100;
  const total = Math.max(file.size, file.expectedSize);
  return total > 0 ? Math.min(99, Math.max(0, Math.floor(file.downloadedSize / total * 100))) : 0;
}

export interface StoreChange {
  chatsChanged: boolean;
  messageChatIds: number[];
  fileIds: number[];
}

export interface ClientConfig {
  apiId: number;
  apiHash: string;
  databaseDirectory: string;
  filesDirectory: string;
  databaseEncryptionKey: string;
}

export interface AuthStatus {
  state: string;
  hint: string;
  link: string;
}

export interface HistoryStatus {
  loading: boolean;
  exhausted: boolean;
  limited: boolean;
}

// Dynamic TDLib JSON stays behind the TypeScript boundary; ArkUI uses the models above.
export interface TdObject {
  '@type': string;
  '@extra'?: string;
  [key: string]: unknown;
}

export function asObject(value: unknown): TdObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { '@type': '' };
  }
  return value as TdObject;
}

export function textValue(value: unknown, fallback: string = ''): string {
  return typeof value === 'string' ? value : fallback;
}

export function numberValue(value: unknown, fallback: number = 0): number {
  return typeof value === 'number' && Number.isSafeInteger(value) ? value : fallback;
}

export function messageText(content: unknown, senderUserId: number = 0): string {
  const item = asObject(content);
  const service = serviceMessageDescription(content, senderUserId);
  if (service) return service.text;
  if (item['@type'] === 'messageText') {
    return textValue(asObject(item.text).text);
  }
  if (item['@type'] === 'messagePoll') { const poll = decodePoll(item.poll); return poll ? `[投票] ${poll.question}` : '[投票暂不可用]'; }
  const caption = textValue(asObject(item.caption).text);
  const labels: { [key: string]: string } = {
    messagePhoto: '图片', messageVideo: '视频', messageDocument: '文件',
    messageVoiceNote: '语音', messageAudio: '音频', messageSticker: '贴纸',
    messageAnimation: '动图', messageVideoNote: '视频消息', messageCall: '通话',
    messageLocation: '位置', messageContact: '联系人', messagePoll: '投票'
  };
  return caption || `[${labels[item['@type']] || '暂未支持的消息'}]`;
}

export function contentEntities(value: unknown): TdObject[] {
  const content = asObject(value), entities = asObject(content['@type'] === 'messageText' ? content.text : content.caption).entities;
  return Array.isArray(entities) ? entities.map(value => JSON.parse(JSON.stringify(asObject(value))) as TdObject) : [];
}
export function bindMediaSource(message: MessageSummary): void {
  if (message.media) { message.media.sourceChatId = message.chatId; message.media.sourceMessageId = message.id; message.media.canSave = message.canSave === true; }
}
export function applyMessageContent(message: MessageSummary, content: unknown): void {
  message.service = serviceMessageDescription(content, message.senderKind === 'user' ? message.senderId : 0);
  message.text = messageText(content, message.senderKind === 'user' ? message.senderId : 0);
  message.media = message.persistentMediaBlocked ? undefined : decodeMedia(content); message.contentType = asObject(content)['@type'];
  if (message.media && ['photo', 'video', 'animation'].includes(message.media.kind)) message.media.captionAbove = asObject(content).show_caption_above_media === true;
  message.textEntities = message.service ? [] : contentEntities(content);
  message.poll = asObject(content)['@type'] === 'messagePoll' ? decodePoll(asObject(content).poll) : undefined;
  message.webPreview = asObject(content)['@type'] === 'messageText' ? decodeMessageWebPreview(asObject(content).link_preview) : undefined;
  message.unsupported = !message.media && !message.poll && !message.service && asObject(content)['@type'] !== 'messageText' ? unsupportedContent(content, message.persistentMediaBlocked === true) : undefined;
  bindMediaSource(message);
}

export function decodeMessage(value: unknown): MessageSummary {
  const item = asObject(value);
  const sending = asObject(item.sending_state)['@type'];
  const message: MessageSummary = {
    id: numberValue(item.id), chatId: numberValue(item.chat_id),
    date: numberValue(item.date), text: messageText(item.content),
    outgoing: item.is_outgoing === true,
    senderId: numberValue(asObject(item.sender_id).user_id) || numberValue(asObject(item.sender_id).chat_id),
    senderKind: asObject(item.sender_id)['@type'] === 'messageSenderChat' ? 'chat' : 'user',
    state: sending === 'messageSendingStateFailed' ? 'failed' :
      sending === 'messageSendingStatePending' ? 'pending' : 'sent'
  };
  const content = asObject(item.content);
  message.mediaAlbumId = nonzeroInt64(item.media_album_id) || undefined;
  message.isPinned = item.is_pinned === true;
  message.reactions = decodeReactions(asObject(item.interaction_info).reactions);
  message.canSave = item.can_be_saved === true && !item.self_destruct_type && !asObject(item.ephemeral_content)['@type'];
  if (item.self_destruct_type != null || item.ephemeral_content != null || item.self_destruct_in != null && (typeof item.self_destruct_in !== 'number' || !Number.isFinite(item.self_destruct_in) || item.self_destruct_in !== 0)) { message.persistentMediaBlocked = true; message.canSave = false; }
  message.edited = numberValue(item.edit_date) > 0;
  const failed = asObject(item.sending_state);
  if (failed['@type'] === 'messageSendingStateFailed') {
    message.sendError = textValue(asObject(failed.error).message, '发送失败');
    message.retryAfter = typeof failed.retry_after === 'number' && Number.isFinite(failed.retry_after) ? Math.max(0, failed.retry_after) : 0;
    message.canRetry = failed.can_retry === true && failed.need_another_sender !== true && failed.need_another_reply_quote !== true &&
      failed.need_drop_reply !== true && numberValue(failed.required_paid_message_star_count) <= 0;
  }
  const reply = asObject(item.reply_to);
  if (reply['@type'] === 'messageReplyToMessage') {
    message.replyToChatId = numberValue(reply.chat_id) || message.chatId;
    message.replyToMessageId = numberValue(reply.message_id);
    message.replyPreview = reply.content ? messageText(reply.content) : '回复消息';
  }
  const forward = asObject(item.forward_info);
  if (forward['@type'] === 'messageForwardInfo') {
    const origin = asObject(forward.origin);
    message.forwardSenderId = numberValue(origin.sender_user_id);
    message.forwardLabel = textValue(origin.sender_name) || textValue(origin.author_signature) || '转发消息';
  }
  applyMessageContent(message, content);
  return message;
}
