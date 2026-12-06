import { asObject } from './Models';
import type { TdObject } from './Models';
import { TdClient } from './TdClient';
import { isScheduledMessage } from './MessageSchedule';

export interface EphemeralPhoto { chatId: number; messageId: number; senderId: number; fileId: number; bytes: number; width: number; height: number; seconds: number; immediate: boolean; }
export interface EphemeralMedia extends EphemeralPhoto { kind: 'photo' | 'video' | 'voice' | 'videoNote'; duration: number; }
export interface PrivatePhotoPort { prepare(path: string, media: EphemeralMedia): Promise<void>; show(): void | Promise<void>; hide(): void; release(): Promise<void>; }
export interface EphemeralSnapshot { scope: number; chatId: number; messageId: number; kind: string; duration: number; phase: string; busy: boolean; seconds: number; immediate: boolean; remaining: number; cleanupRequired: boolean; error: string; }
export function emptyEphemeral(scope: number = 0): EphemeralSnapshot { return { scope, chatId: 0, messageId: 0, kind: '', duration: 0, phase: 'idle', busy: false, seconds: 0, immediate: false, remaining: 0, cleanupRequired: false, error: '' }; }
function integer(value: unknown, max: number): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= max; }
export function ephemeralPhoto(value: unknown): EphemeralPhoto {
  const raw = asObject(value), content = asObject(raw.content), expiry = asObject(raw.self_destruct_type), sender = asObject(raw.sender_id);
  if (raw['@type'] !== 'message' || typeof raw.chat_id !== 'number' || !Number.isSafeInteger(raw.chat_id) || !raw.chat_id || !integer(raw.id, Number.MAX_SAFE_INTEGER) ||
    isScheduledMessage(raw) || raw.is_outgoing !== false || raw.sending_state != null || raw.forward_info != null || raw.ephemeral_content != null || raw.can_be_saved !== false ||
    raw.self_destruct_in !== 0 || sender['@type'] !== 'messageSenderUser' || !integer(sender.user_id, Number.MAX_SAFE_INTEGER) || content['@type'] !== 'messagePhoto' || content.is_secret !== true ||
    expiry['@type'] !== 'messageSelfDestructTypeImmediately' && (expiry['@type'] !== 'messageSelfDestructTypeTimer' || !integer(expiry.self_destruct_time, 60))) throw new Error('此消息不是尚未打开的受限媒体');
  const photo = asObject(content.photo);
  if (photo['@type'] !== 'photo' || !Array.isArray(photo.sizes) || !photo.sizes.length || photo.sizes.length > 20) throw new Error('受限媒体信息无效');
  const sizes = photo.sizes.map(asObject).filter(size => {
    const file = asObject(size.photo);
    return size['@type'] === 'photoSize' && integer(size.width, 16384) && integer(size.height, 16384) && Number(size.width) * Number(size.height) <= 16000000 &&
      file['@type'] === 'file' && integer(file.id, 2147483647) && integer(file.size, 10485760) && Number(file.size) >= 44;
  }).sort((a, b) => Number(b.width) * Number(b.height) - Number(a.width) * Number(a.height));
  if (!sizes.length) throw new Error('图片大小超出安全查看范围');
  const size = sizes[0], file = asObject(size.photo), immediate = expiry['@type'] === 'messageSelfDestructTypeImmediately';
  return { chatId: raw.chat_id, messageId: raw.id, senderId: sender.user_id, fileId: Number(file.id), bytes: Number(file.size), width: Number(size.width), height: Number(size.height), seconds: immediate ? 60 : Number(expiry.self_destruct_time), immediate };
}

// VoiceNote has no is_secret field in the pinned TDLib schema. Its explicit self-destruct type and unopened flag are mandatory instead.
export function ephemeralMedia(value: unknown): EphemeralMedia {
  const raw = asObject(value), content = asObject(raw.content), type = content['@type'];
  if (type === 'messagePhoto') return { ...ephemeralPhoto(raw), kind: 'photo', duration: 0 };
  const expiry = asObject(raw.self_destruct_type), sender = asObject(raw.sender_id);
  if (raw['@type'] !== 'message' || typeof raw.chat_id !== 'number' || !Number.isSafeInteger(raw.chat_id) || !raw.chat_id || !integer(raw.id, Number.MAX_SAFE_INTEGER) ||
    isScheduledMessage(raw) || raw.is_outgoing !== false || raw.sending_state != null || raw.forward_info != null || raw.ephemeral_content != null || raw.can_be_saved !== false ||
    raw.self_destruct_in !== 0 || sender['@type'] !== 'messageSenderUser' || !integer(sender.user_id, Number.MAX_SAFE_INTEGER) ||
    expiry['@type'] !== 'messageSelfDestructTypeImmediately' && (expiry['@type'] !== 'messageSelfDestructTypeTimer' || !integer(expiry.self_destruct_time, 60))) throw new Error('不是尚未打开的受限媒体');
  const kind = type === 'messageVideo' ? 'video' : type === 'messageVideoNote' ? 'videoNote' : type === 'messageVoiceNote' ? 'voice' : undefined;
  if (!kind || (kind !== 'voice' && content.is_secret !== true) || kind === 'voice' && content.is_listened !== false || kind === 'videoNote' && content.is_viewed !== false) throw new Error('受限媒体类型或打开状态不明确');
  const media = asObject(kind === 'video' ? content.video : kind === 'voice' ? content.voice_note : content.video_note);
  const file = asObject(kind === 'voice' ? media.voice : media.video), width = kind === 'voice' ? 0 : Number(kind === 'videoNote' ? media.length : media.width), height = kind === 'voice' ? 0 : Number(kind === 'videoNote' ? media.length : media.height);
  if (media['@type'] !== (kind === 'voice' ? 'voiceNote' : kind) || !integer(media.duration, kind === 'videoNote' ? 60 : 600) || file['@type'] !== 'file' || !integer(file.id, 2147483647) ||
    !integer(file.size, kind === 'voice' ? 20971520 : kind === 'videoNote' ? 67108864 : 134217728) || Number(file.size) < 44 ||
    kind !== 'voice' && (!integer(width, kind === 'videoNote' ? 2160 : 16384) || !integer(height, kind === 'videoNote' ? 2160 : 16384) || width * height > 16000000) ||
    kind === 'video' && media.mime_type !== 'video/mp4' || kind === 'voice' && (typeof media.mime_type !== 'string' || !['audio/ogg', 'audio/mp4', 'audio/aac', 'audio/mpeg'].includes(media.mime_type))) throw new Error('受限媒体规格不受支持');
  const immediate = expiry['@type'] === 'messageSelfDestructTypeImmediately';
  return { chatId: raw.chat_id, messageId: raw.id, senderId: sender.user_id, kind, fileId: Number(file.id), bytes: Number(file.size), width, height, duration: Number(media.duration), seconds: immediate ? Math.min(600, Number(media.duration) + 5) : Number(expiry.self_destruct_time), immediate };
}

// Owns one view and its native resource. Ordinary ChatStore/download/export registries never receive the photo.
export class EphemeralPhotos {
  private state = emptyEphemeral();
  private client: TdClient;
  private allowed: () => boolean;
  private protectedWindow: () => boolean;
  private now: () => number;
  private owner = 0;
  private generation = 0;
  private descriptor?: EphemeralMedia;
  private port?: PrivatePhotoPort;
  private ownedFile = 0;
  private deadline = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private work?: Promise<void>;
  private closing?: Promise<void>;
  private ownOpen = false;
  private stopped = false;
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  constructor(client: TdClient, allowed: () => boolean, protectedWindow: () => boolean, now: () => number = Date.now) {
    this.client = client; this.allowed = allowed; this.protectedWindow = protectedWindow; this.now = now;
    this.unsubscribe = client.subscribe(update => {
      if (!this.state.chatId || this.state.cleanupRequired) return;
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') { void this.close().catch(() => undefined); return; }
      if (update.chat_id !== this.state.chatId) return;
      const deleted = update['@type'] === 'updateDeleteMessages' && Array.isArray(update.message_ids) && update.message_ids.includes(this.state.messageId);
      const edited = update['@type'] === 'updateMessageContent' && update.message_id === this.state.messageId;
      // TDLib immediately expires an immediate photo on our explicit open. Retain only this already-authorized view's memory until exit/cap; it never becomes a new view.
      const expiredType = this.descriptor?.kind === 'video' ? 'messageExpiredVideo' : this.descriptor?.kind === 'voice' ? 'messageExpiredVoiceNote' : this.descriptor?.kind === 'videoNote' ? 'messageExpiredVideoNote' : 'messageExpiredPhoto';
      const ownImmediateExpiry = this.ownOpen && this.state.immediate && ['opening', 'viewing'].includes(this.state.phase) && (deleted || edited && asObject(update.new_content)['@type'] === expiredType);
      if ((deleted || edited) && !ownImmediateExpiry) void this.close().catch(() => undefined);
    });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  snapshot(): EphemeralSnapshot { return { ...this.state, remaining: this.deadline ? Math.max(0, Math.ceil((this.deadline - this.now()) / 1000)) : 0 }; }
  hasResource(): boolean { return !!this.port || !!this.ownedFile || !!this.work || !!this.closing; }
  private guard(scope: number): void {
    if (this.stopped || scope !== this.state.scope || !this.allowed() || !this.protectedWindow() || this.generation !== this.client.connectionGeneration) throw new Error('受限查看已结束');
  }
  private async account(scope: number): Promise<void> {
    const user = await this.client.request('getMe'); this.guard(scope);
    if (user['@type'] !== 'user' || !integer(user.id, Number.MAX_SAFE_INTEGER) || this.owner && this.owner !== user.id) throw new Error('账号已变化');
    this.owner = user.id;
  }
  private async source(scope: number): Promise<EphemeralMedia> {
    await this.account(scope);
    const raw = await this.client.request('getMessage', { chat_id: this.state.chatId, message_id: this.state.messageId }); this.guard(scope);
    const photo = ephemeralMedia(raw);
    if (photo.chatId !== this.state.chatId || photo.messageId !== this.state.messageId || photo.senderId === this.owner) throw new Error('媒体来源已变化');
    const chat = await this.client.request('getChat', { chat_id: photo.chatId }); this.guard(scope);
    const type = asObject(chat.type);
    if (chat['@type'] !== 'chat' || chat.id !== photo.chatId || !['chatTypePrivate', 'chatTypeSecret'].includes(type['@type']) || type.user_id !== photo.senderId) throw new Error('受限媒体仅支持来源明确的个人会话');
    if (type['@type'] === 'chatTypeSecret') {
      const secret = await this.client.request('getSecretChat', { secret_chat_id: type.secret_chat_id }); this.guard(scope);
      if (secret['@type'] !== 'secretChat' || secret.id !== type.secret_chat_id || secret.user_id !== photo.senderId || asObject(secret.state)['@type'] !== 'secretChatStateReady') throw new Error('秘密聊天尚未就绪');
    }
    await this.account(scope); return photo;
  }
  private run(scope: number, action: () => Promise<void>): Promise<void> {
    if (this.work || this.closing) return Promise.reject(new Error('受限媒体正在处理'));
    this.state.busy = true; this.state.error = '';
    const work = action().catch(() => { if (scope === this.state.scope) { this.port?.hide(); this.state.phase = 'error'; this.state.error = '受限媒体操作未完成，请先关闭并清理；不自动重试打开'; } throw new Error('受限媒体操作未完成'); })
      .finally(() => { if (this.work === work) { this.work = undefined; this.state.busy = false; this.changed(); } });
    this.work = work; this.changed(); return work;
  }
  inspect(chatId: number, messageId: number): Promise<void> {
    if (this.hasResource() || this.stopped || !Number.isSafeInteger(chatId) || !chatId || !integer(messageId, Number.MAX_SAFE_INTEGER)) return Promise.reject(new Error('请先清理上次受限查看'));
    this.state = { ...emptyEphemeral(this.state.scope + 1), chatId, messageId, phase: 'checking' };
    this.generation = this.client.connectionGeneration; const scope = this.state.scope;
    return this.run(scope, async () => { this.descriptor = await this.source(scope); this.state.seconds = this.descriptor.seconds; this.state.immediate = this.descriptor.immediate; this.state.kind = this.descriptor.kind; this.state.duration = this.descriptor.duration; this.state.phase = 'ready'; });
  }
  prepare(port: PrivatePhotoPort): Promise<void> {
    if (this.state.phase !== 'ready' || !this.descriptor || this.port) return Promise.reject(new Error('请先核对受限媒体'));
    const scope = this.state.scope, expected = this.descriptor;
    return this.run(scope, async () => {
      const current = await this.source(scope);
      if (JSON.stringify(current) !== JSON.stringify(expected)) throw new Error('受限媒体已变化');
      this.ownedFile = current.fileId;
      const file = await this.client.request('downloadFile', { file_id: current.fileId, priority: 32, offset: 0, limit: 0, synchronous: true }); this.guard(scope);
      const local = asObject(file.local);
      if (file['@type'] !== 'file' || file.id !== current.fileId || file.size !== current.bytes || local.is_downloading_completed !== true || typeof local.path !== 'string' || !local.path.startsWith('/')) throw new Error('受限媒体下载未确认');
      if (JSON.stringify(await this.source(scope)) !== JSON.stringify(current)) throw new Error('下载期间媒体已变化');
      this.port = port;
      await port.prepare(local.path, current); this.guard(scope);
      this.state.phase = 'prepared';
    });
  }
  open(): Promise<void> {
    if (this.state.phase !== 'prepared' || !this.port || !this.descriptor || this.ownOpen) return Promise.reject(new Error('此查看不能重复打开'));
    const scope = this.state.scope, expected = this.descriptor;
    return this.run(scope, async () => {
      if (JSON.stringify(await this.source(scope)) !== JSON.stringify(expected)) throw new Error('打开前媒体已变化');
      this.guard(scope); this.ownOpen = true; this.state.phase = 'opening'; this.deadline = this.now() + expected.seconds * 1000;
      this.tick();
      const result = await this.client.request('openMessageContent', { chat_id: expected.chatId, message_id: expected.messageId }); this.guard(scope);
      if (result['@type'] !== 'ok') throw new Error('打开回执未确认');
      await this.account(scope);
      if (this.now() >= this.deadline) throw new Error('查看时间已结束');
      await this.port!.show(); this.guard(scope);
      if (this.now() >= this.deadline) throw new Error('查看时间已结束');
      this.state.phase = 'viewing'; this.tick();
    });
  }
  private tick(): void {
    if (this.timer) clearTimeout(this.timer);
    if (!['opening', 'viewing'].includes(this.state.phase)) return;
    if (!this.allowed() || !this.protectedWindow() || this.now() >= this.deadline) { void this.close().catch(() => undefined); return; }
    this.timer = setTimeout(() => { this.timer = undefined; this.tick(); this.changed(); }, Math.min(250, Math.max(1, this.deadline - this.now())));
  }
  close(): Promise<void> {
    if (this.closing) return this.closing;
    const oldWork = this.work;
    ++this.state.scope; this.deadline = 0; if (this.timer) clearTimeout(this.timer); this.timer = undefined;
    this.port?.hide(); this.state.phase = 'closing'; this.state.busy = true;
    const closing = (async () => {
      await oldWork?.catch(() => undefined);
      if (this.port) { await this.port.release(); this.port = undefined; }
      if (this.ownedFile) {
        if (this.generation !== this.client.connectionGeneration) throw new Error('旧连接缓存清理无法确认');
        const user = await this.client.request('getMe');
        if (user['@type'] !== 'user' || user.id !== this.owner) throw new Error('缓存归属已变化');
        const canceled = await this.client.request('cancelDownloadFile', { file_id: this.ownedFile, only_if_pending: false });
        if (canceled['@type'] !== 'ok') throw new Error('受限下载结束未确认');
        const result = await this.client.request('deleteFile', { file_id: this.ownedFile });
        if (result['@type'] !== 'ok') throw new Error('受限缓存清理未确认');
        const checked = await this.client.request('getFile', { file_id: this.ownedFile }), local = asObject(checked.local);
        if (checked['@type'] !== 'file' || checked.id !== this.ownedFile || local.path !== '' || local.is_downloading_completed !== false || local.is_downloading_active !== false) throw new Error('缓存清理回读未确认');
        this.ownedFile = 0;
      }
      this.descriptor = undefined; this.ownOpen = false; this.state = { ...emptyEphemeral(this.state.scope), phase: 'closed' };
    })().catch(() => { this.state.phase = 'cleanup'; this.state.cleanupRequired = true; this.state.error = '受限查看已隐藏，但资源或缓存清理未确认，请明确重试'; throw new Error(this.state.error); })
      .finally(() => { if (this.closing === closing) { this.closing = undefined; this.state.busy = false; this.changed(); } });
    this.closing = closing; this.changed(); return closing;
  }
  async stop(): Promise<void> { this.stopped = true; await this.close(); this.unsubscribe(); this.listeners.clear(); }
  suspend(): void { this.port?.hide(); if (!this.state.cleanupRequired) void this.close().catch(() => undefined); }
}
