import { asObject, decodeMessage } from './Models';
import type { ChatSummary, TdObject, MediaSummary } from './Models';
import { ChatStore } from './ChatStore';
import { TdClient } from './TdClient';
import { parseMessageDeepLink } from './MessageDeepLink';
import { displayUserText } from './UserIdentity';

export interface MessageLinkSnapshot {
  scope: number; busy: boolean; loaded: boolean; chatId: number; messageId: number; title: string; text: string;
  topicKind: string; topicId: number; canOpen: boolean; canReadTopic: boolean; notice: string; error: string;
  requiresPrivacy?: boolean;
  canPlayVideo?: boolean; canPlayAudio?: boolean; canPlayVoice?: boolean; messageOutgoing?: boolean; voiceListened?: boolean; mediaTimestamp?: number; mediaFileId?: number; mediaDuration?: number;
}
export function copyOpenedVoice(media: MediaSummary): MediaSummary { return { ...media, file: { ...media.file }, waveform: media.waveform?.slice(), listened: true }; }
function empty(scope: number): MessageLinkSnapshot { return { scope, busy: false, loaded: false, chatId: 0, messageId: 0, title: '', text: '', topicKind: '', topicId: 0, canOpen: false, canReadTopic: false, notice: '', error: '' }; }
function id(value: unknown, zero: boolean = false): number { if (typeof value !== 'number' || !Number.isSafeInteger(value) || (zero ? value === 0 : value <= 0)) throw new Error('链接目标不可用'); return value; }
export class MessageDeepLinks {
  private state: MessageLinkSnapshot = empty(0);
  private url: string = '';
  private stopped: boolean = false;
  private revision: number = 0;
  private openedSerial: number = 0;
  private openedDuringReads = new Map<string, number>();
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  private client: TdClient;
  private store: ChatStore;
  private allowed: () => boolean;
  constructor(client: TdClient, store: ChatStore, allowed: () => boolean) {
    this.client = client; this.store = store; this.allowed = allowed;
    this.unsubscribe = client.subscribe(update => {
      if (update['@type'] === 'updateMessageContentOpened' && typeof update.chat_id === 'number' && Number.isSafeInteger(update.chat_id) && update.chat_id !== 0 &&
        typeof update.message_id === 'number' && Number.isSafeInteger(update.message_id) && update.message_id > 0) {
        const key = `${update.chat_id}:${update.message_id}`;
        this.openedDuringReads.delete(key); this.openedDuringReads.set(key, ++this.openedSerial);
        while (this.openedDuringReads.size > 200) this.openedDuringReads.delete(this.openedDuringReads.keys().next().value as string);
        if (this.state.canPlayVoice && update.chat_id === this.state.chatId && update.message_id === this.state.messageId) { this.state.voiceListened = true; this.changed(); }
      }
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') this.close(this.state.scope);
      if (update['@type'] === 'updateMessageContent') {
        const matches = update.chat_id === this.state.chatId && update.message_id === this.state.messageId;
        if (matches || this.state.busy) ++this.revision;
        if (matches) { this.state.canPlayVideo = false; this.state.canPlayAudio = false; this.state.canPlayVoice = false; this.state.notice = '消息媒体已变化，请刷新链接预览'; this.changed(); }
      }
      if (update['@type'] === 'updateDeleteMessages') {
        ++this.revision;
        if (update.chat_id === this.state.chatId && Array.isArray(update.message_ids) && update.message_ids.includes(this.state.messageId)) {
          this.state.canOpen = false; this.state.canPlayVideo = false; this.state.canPlayAudio = false; this.state.canPlayVoice = false; this.state.notice = '消息已删除或不可用，请刷新链接'; this.changed();
        }
      }
    });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): MessageLinkSnapshot { return { ...this.state }; }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  private guard(scope: number, revision: number): void { if (this.stopped || !this.allowed() || scope !== this.state.scope || revision !== this.revision) throw new Error('链接预览已失效'); }
  close(scope: number): void { if (scope !== this.state.scope) return; this.url = ''; this.state = empty(scope + 1); this.changed(); }
  stop(): void { this.close(this.state.scope); this.stopped = true; this.unsubscribe(); this.listeners.clear(); this.openedDuringReads.clear(); }
  private async read(url: string, scope: number): Promise<{ state: MessageLinkSnapshot; chat: ChatSummary; media?: MediaSummary }> {
    const revision = this.revision, openedAtStart = this.openedSerial, parsed = parseMessageDeepLink(url);
    const kind = await this.client.request('getInternalLinkType', { link: parsed.url }); this.guard(scope, revision);
    if (kind['@type'] !== 'internalLinkTypeMessage' || typeof kind.url !== 'string' || parseMessageDeepLink(kind.url).signature !== parsed.signature) throw new Error('消息链接类型或目标已变化');
    const info = await this.client.request('getMessageLinkInfo', { url: kind.url }); this.guard(scope, revision);
    if (info['@type'] !== 'messageLinkInfo') throw new Error('消息链接信息不可用');
    const chatId = id(info.chat_id, true), message = asObject(info.message), messageId = info.message == null ? 0 : id(message.id);
    if (messageId && (message['@type'] !== 'message' || message.chat_id !== chatId || this.store.isDeleted(chatId, messageId))) throw new Error('消息目标不匹配或已删除');
    const topic = asObject(info.topic_id), topicKind = topic['@type'] || '';
    const topicField = topicKind === 'messageTopicForum' ? 'forum_topic_id' : topicKind === 'messageTopicThread' ? 'message_thread_id' :
      topicKind === 'messageTopicDirectMessages' ? 'direct_messages_chat_topic_id' : topicKind === 'messageTopicSavedMessages' ? 'saved_messages_topic_id' : '';
    if (info.topic_id != null && !topicField) throw new Error('未知的话题类型');
    const topicId = topicField ? id(topic[topicField]) : 0;
    const decoded = messageId ? decodeMessage(message) : undefined, media = decoded?.media;
    const content = asObject(message.content), video = content['@type'] === 'messageVideo' && media?.kind === 'video', audio = content['@type'] === 'messageAudio' && media?.kind === 'audio', voice = content['@type'] === 'messageVoiceNote' && media?.kind === 'voice';
    const rawMedia = asObject(video ? content.video : audio ? content.audio : voice ? content.voice_note : undefined), rawFile = asObject(video ? rawMedia.video : voice ? rawMedia.voice : rawMedia.audio);
    const playable = parsed.timedCompatible && info.topic_id == null && info.media_timestamp === parsed.mediaTimestamp && info.checklist_task_id === 0 && info.poll_option_id === '' && info.for_album === false && !!media && rawMedia['@type'] === (video ? 'video' : audio ? 'audio' : voice ? 'voiceNote' : '') && rawFile['@type'] === 'file' && Number.isInteger(media.file.id) && media.file.id > 0 && media.file.id <= 2147483647 && Number.isInteger(media.duration) && media.duration > 0 && parsed.mediaTimestamp < media.duration;
    const canPlayVideo = !!video && playable, canPlayAudio = !!audio && playable, canPlayVoice = !!voice && playable;
    const special = parsed.special || topicId || info.media_timestamp !== 0 || info.checklist_task_id !== 0 || info.poll_option_id !== '' || info.for_album !== false;
    const chatRevision = this.store.currentRevision(), raw = await this.client.request('getChat', { chat_id: chatId }); this.guard(scope, revision);
    if (raw['@type'] !== 'chat' || raw.id !== chatId) throw new Error('目标聊天不可用');
    this.store.applySocialSnapshot({ '@type': 'updateNewChat', chat: raw }, chatRevision);
    const chat = this.store.getChat(chatId); if (!chat || chat.kind === 'secret') throw new Error('目标聊天暂不支持');
    if (voice && media && ((this.openedDuringReads.get(`${chatId}:${messageId}`) || 0) > openedAtStart ||
      this.state.canPlayVoice && this.state.chatId === chatId && this.state.messageId === messageId && this.state.mediaFileId === media.file.id &&
      this.state.messageOutgoing === decoded?.outgoing && this.state.voiceListened === true)) media.listened = true;
    const canReadTopic = chat.kind === 'supergroup' && topicKind === 'messageTopicForum' && !!topicId && parsed.topicCompatible && info.media_timestamp === 0 && info.checklist_task_id === 0 && info.poll_option_id === '' && info.for_album === false;
    if (playable) this.store.registerFile(rawFile);
    return { chat, media: playable ? media : undefined, state: { scope, busy: false, loaded: true, chatId, messageId, title: displayUserText(chat.title),
      text: messageId ? displayUserText(decoded?.text, 512) : '此链接指向话题，或消息已不可用', requiresPrivacy: !!messageId && decoded?.canSave !== true, topicKind, topicId,
      canPlayVideo, canPlayAudio, canPlayVoice, messageOutgoing: decoded?.outgoing, voiceListened: voice ? media?.listened : undefined, mediaTimestamp: playable ? parsed.mediaTimestamp : 0, mediaFileId: playable ? media?.file.id : 0, mediaDuration: playable ? media?.duration : 0,
      canOpen: !!messageId && !special, canReadTopic, notice: playable ? `可确认查看${canPlayVideo ? '视频' : canPlayVoice ? '语音' : '音频'}，起点 ${parsed.mediaTimestamp} 秒；不会进入主聊天。` : canReadTopic ? '可查看独立论坛话题消息，不进入主会话。' : special ? '此链接包含话题、媒体定位或其他特殊目标，当前只显示预览。' : messageId ? '确认后定位原消息，不会自动加入聊天。' : '没有可定位的消息', error: '' } };
  }
  async prepare(input: string): Promise<void> {
    if (this.stopped || !this.allowed()) throw new Error('请先登录后查看消息链接');
    const scope = this.state.scope + 1, revision = this.revision; this.state = { ...empty(scope), busy: true }; this.url = input; this.changed();
    try { const result = await this.read(input, scope); this.guard(scope, revision); this.state = result.state; }
    catch (_) { if (!this.stopped && scope === this.state.scope) { this.state.loaded = false; this.state.error = '无法读取消息链接，可能已删除或无访问权限'; } }
    finally { if (!this.stopped && scope === this.state.scope) { this.state.busy = false; this.changed(); } }
  }
  async confirm(scope: number): Promise<{ chat: ChatSummary; messageId: number }> {
    if (this.stopped || !this.allowed() || scope !== this.state.scope || this.state.busy || !this.state.canOpen) throw new Error('请重新查看可定位的消息链接');
    const previous = this.snapshot(), revision = this.revision; this.state.busy = true; this.changed();
    try {
      const result = await this.read(this.url, scope);
      this.guard(scope, revision);
      if (!result.state.canOpen || result.state.chatId !== previous.chatId || result.state.messageId !== previous.messageId) throw new Error('消息链接目标已变化，请重新预览');
      this.state = result.state; return { chat: result.chat, messageId: result.state.messageId };
    } catch (_) { if (!this.stopped && scope === this.state.scope) { this.state.canOpen = false; this.state.error = '原消息已变化或不可访问，请刷新后重试'; } throw new Error('无法定位消息链接'); }
    finally { if (!this.stopped && scope === this.state.scope) { this.state.busy = false; this.changed(); } }
  }
  async topicTarget(scope: number): Promise<{ chatId: number; topicId: number; messageId: number }> {
    if (this.stopped || !this.allowed() || scope !== this.state.scope || this.state.busy || !this.state.canReadTopic) throw new Error('话题预览已失效');
    const previous = this.snapshot(), revision = this.revision; this.state.busy = true; this.changed();
    try {
      const result = await this.read(this.url, scope); this.guard(scope, revision);
      if (!result.state.canReadTopic || result.state.chatId !== previous.chatId || result.state.topicId !== previous.topicId || result.state.messageId !== previous.messageId) throw new Error('话题目标已变化');
      this.state = result.state; return { chatId: result.state.chatId, topicId: result.state.topicId, messageId: result.state.messageId };
    } catch (_) { if (!this.stopped && scope === this.state.scope) { this.state.canReadTopic = false; this.state.error = '话题目标已变化，请刷新'; } throw new Error('话题无法打开'); }
    finally { if (!this.stopped && scope === this.state.scope) { this.state.busy = false; this.changed(); } }
  }
  async videoTarget(scope: number): Promise<{ media: MediaSummary; timestamp: number }> {
    return this.timedTarget(scope, 'video');
  }
  async audioTarget(scope: number): Promise<{ media: MediaSummary; timestamp: number }> {
    return this.timedTarget(scope, 'audio');
  }
  async voiceTarget(scope: number): Promise<{ media: MediaSummary; timestamp: number }> {
    return this.timedTarget(scope, 'voice');
  }
  private canPlay(state: MessageLinkSnapshot, kind: string): boolean {
    return (kind === 'video' ? state.canPlayVideo : kind === 'voice' ? state.canPlayVoice : state.canPlayAudio) === true;
  }
  private async timedTarget(scope: number, kind: string): Promise<{ media: MediaSummary; timestamp: number }> {
    if (this.stopped || !this.allowed() || scope !== this.state.scope || this.state.busy || !this.canPlay(this.state, kind)) throw new Error('媒体链接预览已失效');
    const previous = this.snapshot(), revision = this.revision; this.state.busy = true; this.changed();
    try {
      const result = await this.read(this.url, scope); this.guard(scope, revision);
      if (!this.canPlay(result.state, kind) || result.media?.kind !== kind || result.state.chatId !== previous.chatId || result.state.messageId !== previous.messageId || result.state.mediaFileId !== previous.mediaFileId || result.state.mediaTimestamp !== previous.mediaTimestamp || result.state.mediaDuration !== previous.mediaDuration || kind === 'voice' && result.state.messageOutgoing !== previous.messageOutgoing) throw new Error('Media target changed');
      this.state = result.state;
      return { media: { ...result.media, file: this.store.getFile(result.media.file.id) || { ...result.media.file } }, timestamp: result.state.mediaTimestamp || 0 };
    } catch (_) { if (!this.stopped && scope === this.state.scope) { this.state.canPlayVideo = false; this.state.canPlayAudio = false; this.state.canPlayVoice = false; this.state.error = '媒体目标已变化，请刷新链接后重试'; } throw new Error('无法打开定位媒体'); }
    finally { if (!this.stopped && scope === this.state.scope) { this.state.busy = false; this.changed(); } }
  }
}
