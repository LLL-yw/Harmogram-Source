import { asObject } from './Models';
import type { TdObject } from './Models';
import { int64 } from './Int64';
import { TdClient } from './TdClient';
import { validateNotificationPcmWav } from './NotificationPcmWav';
import type { NotificationAudioSummary, NotificationSoundByteReader, NotificationPcmWav } from './NotificationPcmWav';
import { PreparedNotificationSounds } from './PreparedNotificationSounds';

export interface SavedNotificationSound { id: string; title: string; duration: number; fileId: number; bytes: number; }
export interface NotificationSoundRow { key: string; title: string; duration: number; }
export interface NotificationSoundDetail { key: string; title: string; duration: number; bytes: number; downloaded?: boolean; downloading?: boolean; validation?: NotificationAudioSummary; prepared?: boolean; preparedRetained?: boolean; }
export interface NotificationSoundsSnapshot { loaded: boolean; busy: boolean; rows: NotificationSoundRow[]; detail?: NotificationSoundDetail; error: string; }
export interface NotificationSoundCacheGuard {
  cleanup(action: () => Promise<TdObject>): Promise<TdObject>;
  canStartDownload(): boolean;
}
export function decodeSavedNotificationSound(value: unknown): SavedNotificationSound | undefined {
  const raw = asObject(value), id = int64(raw.id), file = asObject(raw.sound);
  if (raw['@type'] !== 'notificationSound' || !id || id === '0' || id === '-1' || typeof raw.title !== 'string' || raw.title.length > 256 ||
    !Number.isInteger(raw.duration) || Number(raw.duration) < 0 || Number(raw.duration) > 2147483647 ||
    !Number.isInteger(raw.date) || Number(raw.date) < 0 || Number(raw.date) > 2147483647 ||
    file['@type'] !== 'file' || !Number.isInteger(file.id) || Number(file.id) <= 0 || Number(file.id) > 2147483647 ||
    !Number.isSafeInteger(file.size) || Number(file.size) < 0) return undefined;
  return { id, title: raw.title.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '').trim() || '未命名声音', duration: Number(raw.duration), fileId: Number(file.id), bytes: Number(file.size) };
}
export function emptyNotificationSounds(): NotificationSoundsSnapshot { return { loaded: false, busy: false, rows: [], error: '' }; }
export function decodeNotificationSoundLimit(raw: TdObject, maximum: number): number | undefined {
  if (!Number.isSafeInteger(maximum) || maximum < 0) return undefined;
  const exact = int64(raw.value);
  if (raw['@type'] !== 'optionValueInteger' || !exact || exact.startsWith('-')) return undefined;
  const value = Number(exact);
  return Number.isSafeInteger(value) && value >= 0 && value <= maximum ? value : undefined;
}
function soundFile(raw: TdObject, item: SavedNotificationSound): { complete: boolean; active: boolean; downloadable: boolean } {
  const local = asObject(raw.local);
  if (raw['@type'] !== 'file' || raw.id !== item.fileId || raw.size !== item.bytes || local['@type'] !== 'localFile' ||
    typeof local.is_downloading_completed !== 'boolean' || typeof local.is_downloading_active !== 'boolean' || typeof local.can_be_downloaded !== 'boolean') throw new Error();
  if (local.is_downloading_completed === true) {
    const path = local.path;
    if (local.is_downloading_active || typeof path !== 'string' || !path.startsWith('/') || path.endsWith('/') || path.length > 4096 || /[\u0000\\]/.test(path) || path.split('/').some(part => part === '.' || part === '..') || local.downloaded_size !== item.bytes) throw new Error();
  }
  return { complete: local.is_downloading_completed === true, active: local.is_downloading_active === true, downloadable: local.can_be_downloaded === true };
}

// Explicit read-only catalogue, not a playback/file or notification-delivery grant.
export class SavedNotificationSounds {
  private client: TdClient; private allowed: () => boolean; private mode: boolean;
  private closed = false; private connected = false; private epoch = 0; private generation = 0;
  private loaded = false; private error = ''; private rows: NotificationSoundRow[] = [];
  private owner = 0; private items = new Map<string, SavedNotificationSound>(); private intent = '';
  private detail: NotificationSoundDetail | undefined;
  private fileRevisions = new Map<number, number>();
  private cacheGuard: NotificationSoundCacheGuard | undefined;
  private byteReader: NotificationSoundByteReader | undefined;
  private prepared: PreparedNotificationSounds | undefined;
  private flight: Promise<void> | undefined; private unsubscribe: () => void; private listeners = new Set<() => void>();
  constructor(client: TdClient, allowed: () => boolean, cacheGuard?: NotificationSoundCacheGuard, byteReader?: NotificationSoundByteReader, prepared?: PreparedNotificationSounds) {
    this.client = client; this.allowed = allowed; this.mode = client.synthetic;
    this.cacheGuard = cacheGuard;
    this.byteReader = byteReader;
    this.prepared = prepared;
    this.unsubscribe = client.subscribe(update => this.apply(update));
  }
  subscribe(listener: () => void): () => void { if (this.closed) return () => {}; this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  private available(): boolean { return !this.closed && this.connected && this.allowed() && this.client.synthetic === this.mode && this.client.connectionGeneration > 0; }
  snapshot(): NotificationSoundsSnapshot {
    if (!this.available() || this.loaded && this.generation !== this.client.connectionGeneration) return { ...emptyNotificationSounds(), busy: !this.closed && !!this.flight };
    const detail = this.detail ? { ...this.detail } : undefined;
    if (detail?.validation) detail.validation = { ...detail.validation };
    if (detail && this.prepared) {
      const item = this.items.get(detail.key);
      detail.prepared = !!item && this.prepared.has({ owner: this.owner, soundId: item.id, fileId: item.fileId, clientGeneration: this.generation, synthetic: this.mode });
      detail.preparedRetained = !!item && this.prepared.retains({ owner: this.owner, soundId: item.id, fileId: item.fileId, clientGeneration: this.generation, synthetic: this.mode });
    }
    return { loaded: this.loaded, busy: !!this.flight, rows: this.rows.map(row => ({ ...row })), detail, error: this.error };
  }
  private guard(epoch: number, generation: number): void { if (!this.available() || epoch !== this.epoch || generation !== this.client.connectionGeneration) throw new Error(); }
  refresh(): Promise<void> {
    if (!this.available()) return Promise.reject(new Error('请在当前账号连接就绪后读取声音目录'));
    if (this.flight) return this.intent === 'catalog' ? this.flight : Promise.reject(new Error('请先完成当前声音核对'));
    this.clear(); const epoch = ++this.epoch, generation = this.client.connectionGeneration;
    const job = this.read(epoch, generation).catch(() => {
      if (!this.closed && epoch === this.epoch) { this.clear(); this.error = '声音目录暂无法完整确认，请重新读取'; }
      throw new Error('声音目录暂无法完整确认，请重新读取');
    }).finally(() => { if (this.flight === job) { this.flight = undefined; this.changed(); } });
    this.intent = 'catalog'; this.flight = job; this.changed(); return job;
  }
  private async read(epoch: number, generation: number): Promise<void> {
    const first = await this.client.request('getMe'); this.guard(epoch, generation);
    if (first['@type'] !== 'user' || !Number.isSafeInteger(first.id) || Number(first.id) <= 0) throw new Error();
    const raw = await this.client.request('getSavedNotificationSounds'); this.guard(epoch, generation);
    if (raw['@type'] !== 'notificationSounds' || !Array.isArray(raw.notification_sounds) || raw.notification_sounds.length > 1000) throw new Error();
    const rows: NotificationSoundRow[] = [], ids = new Set<string>(), items = new Map<string, SavedNotificationSound>();
    for (const value of raw.notification_sounds) {
      const item = decodeSavedNotificationSound(value);
      if (!item || ids.has(item.id)) throw new Error();
      ids.add(item.id); const key = `${epoch}:${rows.length}`; items.set(key, item); rows.push({ key, title: item.title, duration: item.duration });
    }
    const last = await this.client.request('getMe'); this.guard(epoch, generation);
    if (last['@type'] !== 'user' || first.id !== last.id) throw new Error();
    this.rows = rows; this.items = items; this.fileRevisions = new Map<number, number>();
    items.forEach(item => this.fileRevisions.set(item.fileId, 0));
    this.owner = Number(first.id); this.loaded = true; this.generation = generation;
  }
  inspect(key: string): Promise<void> {
    if (this.flight) return this.intent === key ? this.flight : Promise.reject(new Error('请先完成当前声音核对'));
    if (!this.available() || !this.loaded || this.generation !== this.client.connectionGeneration || !this.items.has(key)) return Promise.reject(new Error('请重新读取声音目录'));
    this.detail = undefined; this.error = ''; const epoch = this.epoch, generation = this.generation, item = this.items.get(key)!;
    const job = this.readDetail(key, item, epoch, generation).catch(() => {
      if (!this.closed && epoch === this.epoch) { this.clear(); this.error = '声音来源已变化，请重新读取目录'; }
      throw new Error('声音详情暂无法确认');
    }).finally(() => { if (this.flight === job) { this.flight = undefined; this.changed(); } });
    this.intent = key; this.flight = job; this.changed(); return job;
  }
  private async readDetail(key: string, item: SavedNotificationSound, epoch: number, generation: number): Promise<void> {
    const first = await this.client.request('getMe'); this.guard(epoch, generation);
    if (first['@type'] !== 'user' || first.id !== this.owner || !this.owner) throw new Error();
    const raw = await this.client.request('getSavedNotificationSound', { notification_sound_id: item.id }); this.guard(epoch, generation);
    const value = decodeSavedNotificationSound(raw);
    if (!value || value.id !== item.id || value.title !== item.title || value.fileId !== item.fileId || value.duration !== item.duration || value.bytes !== item.bytes) throw new Error();
    const last = await this.client.request('getMe'); this.guard(epoch, generation);
    if (last['@type'] !== 'user' || last.id !== first.id || this.items.get(key) !== item) throw new Error();
    this.detail = { key, title: value.title, duration: value.duration, bytes: value.bytes };
  }
  download(key: string): Promise<void> {
    const intent = 'download:' + key;
    if (this.flight) return this.intent === intent ? this.flight : Promise.reject(new Error('请先完成当前声音核对'));
    if (!this.available() || !this.loaded || this.generation !== this.client.connectionGeneration || !this.items.has(key) || this.cacheGuard && this.cacheGuard.canStartDownload() !== true) return Promise.reject(new Error('请重新读取声音目录或等待当前传输结束'));
    this.error = ''; const epoch = this.epoch, generation = this.generation, item = this.items.get(key)!;
    const job = this.downloadSound(key, item, epoch, generation).catch(() => {
      if (!this.closed && epoch === this.epoch) { this.clear(); this.error = '声音下载或来源暂无法确认，请重新读取目录；未自动重试'; }
      throw new Error('声音下载暂无法确认');
    }).finally(() => { if (this.flight === job) { this.flight = undefined; this.changed(); } });
    this.intent = intent; this.flight = job; this.changed(); return job;
  }
  private async requireOwner(epoch: number, generation: number): Promise<void> {
    const me = await this.client.request('getMe'); this.guard(epoch, generation);
    if (me['@type'] !== 'user' || me.id !== this.owner || !this.owner) throw new Error();
  }
  private async downloadSound(key: string, item: SavedNotificationSound, epoch: number, generation: number): Promise<void> {
    await this.readDetail(key, item, epoch, generation);
    const durationRaw = await this.client.request('getOption', { name: 'notification_sound_duration_max' }); this.guard(epoch, generation);
    const sizeRaw = await this.client.request('getOption', { name: 'notification_sound_size_max' }); this.guard(epoch, generation);
    const duration = decodeNotificationSoundLimit(durationRaw, 600), size = decodeNotificationSoundLimit(sizeRaw, 16777216);
    if (duration === undefined || size === undefined || item.duration <= 0 || item.duration > duration || item.bytes <= 0 || item.bytes > size) throw new Error();
    await this.requireOwner(epoch, generation);
    const raw = await this.client.request('getFile', { file_id: item.fileId }); this.guard(epoch, generation);
    const file = soundFile(raw, item);
    if (!file.complete) {
      if (file.active || !file.downloadable) throw new Error();
      await this.requireOwner(epoch, generation);
      if (this.cacheGuard && this.cacheGuard.canStartDownload() !== true) throw new Error();
      const downloaded = await this.client.request('downloadFile', { file_id: item.fileId, priority: 16, offset: 0, limit: 0, synchronous: true }); this.guard(epoch, generation);
      if (!soundFile(downloaded, item).complete) throw new Error();
    }
    await this.readDetail(key, item, epoch, generation);
    const revision = this.fileRevisions.get(item.fileId);
    const finalFile = await this.client.request('getFile', { file_id: item.fileId }); this.guard(epoch, generation);
    if (!soundFile(finalFile, item).complete) throw new Error();
    await this.requireOwner(epoch, generation);
    if (revision !== this.fileRevisions.get(item.fileId)) throw new Error();
    this.detail = { key, title: item.title, duration: item.duration, bytes: item.bytes, downloaded: true };
  }
  clearCache(key: string, prepare: () => Promise<void>): Promise<void> {
    const intent = 'clear:' + key;
    if (this.flight) return this.intent === intent ? this.flight : Promise.reject(new Error('请先完成当前声音操作'));
    const cacheGuard = this.cacheGuard;
    if (!cacheGuard || typeof prepare !== 'function' || !this.available() || !this.loaded || this.generation !== this.client.connectionGeneration ||
      this.detail?.key !== key || this.detail.downloaded !== true || !this.items.has(key)) return Promise.reject(new Error('请先核对当前声音缓存'));
    const item = this.items.get(key)!, epoch = this.epoch, generation = this.generation; this.error = '';
    let entered = false, completed = false;
    const job = Promise.resolve().then(() => cacheGuard.cleanup(async () => {
      if (entered) throw new Error(); entered = true;
      await this.requireOwner(epoch, generation);
      await prepare(); this.guard(epoch, generation);
      await this.readDetail(key, item, epoch, generation);
      const revision = this.fileRevisions.get(item.fileId);
      const raw = await this.client.request('getFile', { file_id: item.fileId }); this.guard(epoch, generation);
      const file = soundFile(raw, item);
      if (!file.complete || file.active || asObject(raw.local).can_be_deleted !== true) throw new Error();
      await this.requireOwner(epoch, generation);
      if (revision !== this.fileRevisions.get(item.fileId)) throw new Error();
      const result = await this.client.request('deleteFile', { file_id: item.fileId }); this.guard(epoch, generation);
      if (result['@type'] !== 'ok') throw new Error();
      await this.requireOwner(epoch, generation);
      const postRevision = this.fileRevisions.get(item.fileId);
      const after = await this.client.request('getFile', { file_id: item.fileId }); this.guard(epoch, generation);
      const remaining = soundFile(after, item);
      if (remaining.complete || remaining.active || asObject(after.local).path !== '') throw new Error();
      await this.readDetail(key, item, epoch, generation);
      if (postRevision !== this.fileRevisions.get(item.fileId)) throw new Error();
      completed = true; return { '@type': 'ok' };
    })).then(() => {
      this.guard(epoch, generation); if (!completed) throw new Error();
      this.detail = { key, title: item.title, duration: item.duration, bytes: item.bytes, downloaded: false };
    }).catch(() => {
      if (!this.closed && epoch === this.epoch) { this.clear(); this.error = '声音缓存清理暂无法确认，请重新读取目录；未自动重试'; }
      throw new Error('声音缓存清理暂无法确认');
    }).finally(() => { if (this.flight === job) { this.flight = undefined; this.changed(); } });
    this.intent = intent; this.flight = job; this.changed(); return job;
  }
  dismissDetail(): void { if (this.flight) return; this.detail = undefined; this.changed(); }
  verifyWav(key: string): Promise<void> {
    const intent = 'wav:' + key;
    if (this.flight) return this.intent === intent ? this.flight : Promise.reject(new Error('请先完成当前声音操作'));
    const reader = this.byteReader;
    if (!reader || !this.available() || !this.loaded || this.generation !== this.client.connectionGeneration || this.detail?.key !== key || this.detail.downloaded !== true || !this.items.has(key)) return Promise.reject(new Error('请先仅核对当前声音的完整缓存'));
    const item = this.items.get(key)!, epoch = this.epoch, generation = this.generation; this.error = '';
    const job = this.verifyFile(key, item, epoch, generation, reader).then(() => undefined).catch(() => {
      if (!this.closed && epoch === this.epoch) { this.clear(); this.error = 'WAV文件或来源未能完整验证；当前仅支持PCM16 WAV，请重新读取后核对'; }
      throw new Error('声音文件验证暂无法确认');
    }).finally(() => { if (this.flight === job) { this.flight = undefined; this.changed(); } });
    this.intent = intent; this.flight = job; this.changed(); return job;
  }
  private async verifyFile(key: string, item: SavedNotificationSound, epoch: number, generation: number, reader: NotificationSoundByteReader): Promise<{ audio: NotificationPcmWav; path: string; revision: number | undefined }> {
    await this.readDetail(key, item, epoch, generation);
    const durationRaw = await this.client.request('getOption', { name: 'notification_sound_duration_max' }); this.guard(epoch, generation);
    const sizeRaw = await this.client.request('getOption', { name: 'notification_sound_size_max' }); this.guard(epoch, generation);
    const duration = decodeNotificationSoundLimit(durationRaw, 600), size = decodeNotificationSoundLimit(sizeRaw, 16777216);
    if (duration === undefined || size === undefined || !duration || size < 44 || item.bytes < 44 || item.bytes > size || item.duration > duration) throw new Error();
    await this.requireOwner(epoch, generation);
    const revision = this.fileRevisions.get(item.fileId);
    const raw = await this.client.request('getFile', { file_id: item.fileId }); this.guard(epoch, generation);
    if (!soundFile(raw, item).complete) throw new Error();
    const path = asObject(raw.local).path as string;
    await this.requireOwner(epoch, generation);
    const bytes = await reader.read(path, item.bytes); this.guard(epoch, generation);
    if (!(bytes instanceof Uint8Array) || bytes.byteLength !== item.bytes) throw new Error();
    const verified = validateNotificationPcmWav(bytes, size, duration * 1000);
    if (!verified || Math.abs(verified.summary.durationMs - item.duration * 1000) > 1000) throw new Error();
    await this.readDetail(key, item, epoch, generation);
    const after = await this.client.request('getFile', { file_id: item.fileId }); this.guard(epoch, generation);
    if (!soundFile(after, item).complete || asObject(after.local).path !== path) throw new Error();
    await this.requireOwner(epoch, generation);
    if (revision !== this.fileRevisions.get(item.fileId)) throw new Error();
    this.detail = { key, title: item.title, duration: item.duration, bytes: item.bytes, downloaded: true, validation: { ...verified.summary } };
    return { audio: verified, path, revision };
  }
  prepareSound(key: string): Promise<void> {
    const intent = 'prepare:' + key;
    if (this.flight) return this.intent === intent ? this.flight : Promise.reject(new Error('请先完成当前声音操作'));
    const reader = this.byteReader, prepared = this.prepared;
    if (!reader || !prepared || !prepared.snapshot().supported || prepared.snapshot().busy || prepared.snapshot().cleanupRequired || !this.available() || !this.loaded || this.generation !== this.client.connectionGeneration ||
      this.detail?.key !== key || !this.detail.validation || this.detail.downloaded !== true || !this.items.has(key)) return Promise.reject(new Error('请先验证当前声音文件，并确认平台支持独立声音准备'));
    const item = this.items.get(key)!, epoch = this.epoch, generation = this.generation;
    const current = (): boolean => {
      try { this.guard(epoch, generation); return this.items.get(key) === item; } catch (_) { return false; }
    };
    this.error = '';
    const job = this.verifyFile(key, item, epoch, generation, reader).then(async verified => {
      await prepared.prepare({ owner: this.owner, soundId: item.id, fileId: item.fileId, clientGeneration: generation, synthetic: this.mode }, verified.audio.canonicalBytes,
        () => current() && verified.revision === this.fileRevisions.get(item.fileId), async () => {
          await this.readDetail(key, item, epoch, generation);
          const file = await this.client.request('getFile', { file_id: item.fileId }); this.guard(epoch, generation);
          if (!soundFile(file, item).complete || asObject(file.local).path !== verified.path) return false;
          await this.requireOwner(epoch, generation);
          return current() && verified.revision === this.fileRevisions.get(item.fileId);
        });
      this.guard(epoch, generation);
      this.detail = { key, title: item.title, duration: item.duration, bytes: item.bytes, downloaded: true, validation: { ...verified.audio.summary } };
    }).catch(() => {
      if (!this.closed && epoch === this.epoch) { this.clear(); this.error = '独立声音准备未确认，请重新核对；未自动重试'; }
      throw new Error('独立声音准备暂无法确认');
    }).finally(() => { if (this.flight === job) { this.flight = undefined; this.changed(); } });
    this.intent = intent; this.flight = job; this.changed(); return job;
  }
  removePrepared(key: string): Promise<void> {
    const intent = 'remove-prepared:' + key;
    if (this.flight) return this.intent === intent ? this.flight : Promise.reject(new Error('请先完成当前声音操作'));
    const item = this.items.get(key), prepared = this.prepared, epoch = this.epoch, generation = this.generation;
    if (!item || !prepared || !this.available() || !this.loaded || this.detail?.key !== key || generation !== this.client.connectionGeneration) return Promise.reject(new Error('请先查看当前声音详情'));
    const binding = { owner: this.owner, soundId: item.id, fileId: item.fileId, clientGeneration: generation, synthetic: this.mode };
    if (!prepared.retains(binding)) return Promise.reject(new Error('此声音没有独立资源'));
    this.error = '';
    const job = this.readDetail(key, item, epoch, generation).then(async () => {
      this.guard(epoch, generation); await prepared.discard(binding); this.guard(epoch, generation);
    }).catch(() => {
      if (!this.closed && epoch === this.epoch) { this.clear(); this.error = '此声音独立资源清理未确认，请重新核对；原缓存和账号声音保留'; }
      throw new Error('独立声音清理暂无法确认');
    }).finally(() => { if (this.flight === job) { this.flight = undefined; this.changed(); } });
    this.intent = intent; this.flight = job; this.changed(); return job;
  }
  inspectCache(key: string): Promise<void> {
    const intent = 'cache:' + key;
    if (this.flight) return this.intent === intent ? this.flight : Promise.reject(new Error('请先完成当前声音操作'));
    if (!this.available() || !this.loaded || this.generation !== this.client.connectionGeneration || !this.items.has(key)) return Promise.reject(new Error('请重新读取声音目录'));
    const item = this.items.get(key)!, epoch = this.epoch, generation = this.generation; this.error = '';
    const job = this.readDetail(key, item, epoch, generation).then(async () => {
      const revision = this.fileRevisions.get(item.fileId);
      const raw = await this.client.request('getFile', { file_id: item.fileId }); this.guard(epoch, generation);
      const file = soundFile(raw, item); await this.requireOwner(epoch, generation);
      if (revision !== this.fileRevisions.get(item.fileId)) throw new Error();
      this.detail = { key, title: item.title, duration: item.duration, bytes: item.bytes, downloaded: file.complete, downloading: file.active };
    }).catch(() => {
      if (!this.closed && epoch === this.epoch) { this.clear(); this.error = '声音缓存状态暂无法确认，请重新读取目录'; }
      throw new Error('声音缓存状态暂无法确认');
    }).finally(() => { if (this.flight === job) { this.flight = undefined; this.changed(); } });
    this.intent = intent; this.flight = job; this.changed(); return job;
  }
  private apply(update: TdObject): void {
    if (this.closed) return;
    if (update['@type'] === 'updateFile') {
      const id = asObject(update.file).id;
      if (typeof id === 'number' && this.fileRevisions.has(id)) this.fileRevisions.set(id, (this.fileRevisions.get(id) || 0) + 1);
    }
    if (update['@type'] === 'updateConnectionState') {
      this.connected = asObject(update.state)['@type'] === 'connectionStateReady';
      if (!this.connected) this.suspend(); else this.changed(); return;
    }
    if (update['@type'] === 'updateSavedNotificationSounds' || update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') this.suspend();
    if (update['@type'] === 'updateFile' && this.detail?.downloaded) {
      const item = this.items.get(this.detail.key), file = asObject(update.file);
      if (item && file.id === item.fileId) {
        try {
          if (!soundFile(file, item).complete) throw new Error();
          if (this.detail.validation) { this.detail = { key: this.detail.key, title: item.title, duration: item.duration, bytes: item.bytes, downloaded: true }; this.changed(); }
        }
        catch (_) { this.detail = { key: this.detail.key, title: item.title, duration: item.duration, bytes: item.bytes, downloaded: false }; this.changed(); }
      }
    }
  }
  private clear(): void { this.rows = []; this.items.clear(); this.fileRevisions.clear(); this.owner = 0; this.detail = undefined; this.loaded = false; this.generation = 0; this.error = ''; }
  suspend(): void { ++this.epoch; this.clear(); this.changed(); }
  stop(): void { if (this.closed) return; this.closed = true; this.suspend(); this.unsubscribe(); this.listeners.clear(); }
}
