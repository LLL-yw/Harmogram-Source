import { asObject } from './Models';
import type { TdObject } from './Models';
import { int64 } from './Int64';
import { TdClient } from './TdClient';
import { validateNotificationPcmWav } from './NotificationPcmWav';

// Only the platform adapter knows the file path. A failed create must return its
// owned handle if any resource remains; throwing means nothing was created.
export interface PreparedSoundAsset { handle: string; ready: boolean; cleanupFailed?: boolean; }
export interface PreparedSoundStorage {
  supported(): boolean;
  create(bytes: Uint8Array): Promise<PreparedSoundAsset>;
  remove(handle: string): Promise<void>;
}
export interface PreparedSoundBinding { owner: number; soundId: string; fileId: number; clientGeneration: number; synthetic: boolean; }
export interface PreparedSoundsSnapshot { supported: boolean; busy: boolean; prepared: number; retained: number; leases: number; cleanupRequired: boolean; error: string; }
export interface PreparedSoundLease { token: number; handle: string; }
interface OwnedSound { ticket: number; key: string; binding: PreparedSoundBinding; revision: number; handle: string; ready: boolean; failed: boolean; leases: number; removing?: Promise<void>; }
function bindingKey(binding: PreparedSoundBinding): string | undefined {
  const id = int64(binding.soundId);
  if (!id || id !== binding.soundId || id === '0' || id === '-1' || !Number.isSafeInteger(binding.owner) || binding.owner <= 0 ||
    !Number.isInteger(binding.fileId) || binding.fileId <= 0 || binding.fileId > 2147483647 ||
    !Number.isSafeInteger(binding.clientGeneration) || binding.clientGeneration <= 0 || typeof binding.synthetic !== 'boolean') return undefined;
  return JSON.stringify([binding.owner, id, binding.fileId, binding.clientGeneration, binding.synthetic]);
}

// Connection-owned resources, deliberately independent of a catalogue page's
// epoch/visibility. No RPCs, file reads, playback or OS publication on construction.
export class PreparedNotificationSounds {
  private client: TdClient; private storage: PreparedSoundStorage; private allowed: () => boolean;
  private mode: boolean; private generation = 0; private connected = false; private closed = false; private revision = 0;
  private sequence = 0; private leaseSequence = 0; private error = '';
  private owned = new Map<number, OwnedSound>(); private ready = new Map<string, OwnedSound>();
  private usedHandles = new Set<string>(); private leases = new Map<number, OwnedSound>();
  private flight?: Promise<void>; private clearing?: Promise<void>; private stopping?: Promise<void>;
  private clearingIntent = '';
  private unsubscribe: () => void; private listeners = new Set<() => void>();
  constructor(client: TdClient, storage: PreparedSoundStorage, allowed: () => boolean) {
    this.client = client; this.storage = storage; this.allowed = allowed; this.mode = client.synthetic;
    this.unsubscribe = client.subscribe(update => this.apply(update));
  }
  subscribe(listener: () => void): () => void { if (this.closed) return () => {}; this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  private supported(): boolean { try { return this.storage.supported() === true; } catch (_) { return false; } }
  private current(binding: PreparedSoundBinding, revision: number): boolean {
    return !this.closed && this.connected && this.allowed() && this.supported() && this.mode === this.client.synthetic &&
      binding.synthetic === this.mode && binding.clientGeneration === this.client.connectionGeneration && this.generation === binding.clientGeneration && revision === this.revision;
  }
  snapshot(): PreparedSoundsSnapshot {
    const active = !this.closed && this.connected && this.allowed() && this.generation === this.client.connectionGeneration && this.mode === this.client.synthetic;
    return { supported: this.supported(), busy: !!this.flight || !!this.clearing, prepared: active ? this.ready.size : 0,
      retained: this.owned.size, leases: this.leases.size, cleanupRequired: Array.from(this.owned.values()).some(item => item.failed), error: this.error };
  }
  clean(): boolean { return !this.owned.size && !this.flight && !this.clearing; }
  has(binding: PreparedSoundBinding): boolean {
    const key = bindingKey(binding), item = key ? this.ready.get(key) : undefined;
    return !!item && item.ready && !item.failed && !item.removing && this.current(binding, item.revision);
  }
  retains(binding: PreparedSoundBinding): boolean {
    const key = bindingKey(binding);
    return !!key && Array.from(this.owned.values()).some(item => item.key === key);
  }
  // The caller re-reads owner/source after writing and before the resource becomes
  // acquirable. Its page-current callback is discarded when preparation completes.
  prepare(binding: PreparedSoundBinding, bytes: Uint8Array, current: () => boolean, confirm: () => Promise<boolean>): Promise<void> {
    const captured = { ...binding }, key = bindingKey(captured), revision = this.revision;
    if (!key || !this.current(captured, revision) || this.flight || this.clearing || this.snapshot().cleanupRequired ||
      this.owned.size >= 16 || this.usedHandles.size >= 1000 || !this.ready.has(key) && this.ready.size >= 8 || !current()) return Promise.reject(new Error('当前声音资源暂不能准备'));
    const wav = validateNotificationPcmWav(bytes, 16777216, 600000);
    if (!wav) return Promise.reject(new Error('只接受已核对的PCM16 WAV'));
    this.error = '';
    const check = (): boolean => this.current(captured, revision) && current();
    const job = Promise.resolve().then(async () => {
      if (!check()) throw new Error();
      const asset = await this.storage.create(wav.canonicalBytes);
      // A duplicate handle is a platform contract failure. Never delete an older
      // asset through that handle; it might still be referenced by a notification.
      if (!asset || typeof asset.handle !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(asset.handle) || this.usedHandles.has(asset.handle)) throw new Error();
      this.usedHandles.add(asset.handle);
      const item: OwnedSound = { ticket: ++this.sequence, key, binding: captured, revision, handle: asset.handle, ready: false, failed: asset.cleanupFailed === true, leases: 0 };
      this.owned.set(item.ticket, item);
      try {
        if (asset.ready !== true || !check() || await confirm() !== true || !check()) throw new Error();
        const previous = this.ready.get(key);
        item.ready = true; this.ready.set(key, item);
        if (previous) { previous.ready = false; await this.remove(previous, false); }
      } catch (_) {
        item.ready = false; await this.remove(item, false); throw new Error();
      }
    }).catch(() => { this.error = '声音资源准备未确认；未自动重试'; throw new Error(this.error); })
      .finally(() => { if (this.flight === job) this.flight = undefined; this.changed(); });
    this.flight = job; this.changed(); return job;
  }
  // A lease is lifetime protection, not an account/notification authorization.
  // A future OS caller must freshly prove its source, and confirm card removal
  // before release. No OS caller is enabled by this class itself.
  acquire(binding: PreparedSoundBinding): PreparedSoundLease | undefined {
    const key = bindingKey(binding), item = key ? this.ready.get(key) : undefined;
    if (!item || !item.ready || item.failed || item.removing || !this.current(binding, item.revision) || this.leases.size >= 64) return undefined;
    const token = ++this.leaseSequence; this.leases.set(token, item); ++item.leases; this.changed(); return { token, handle: item.handle };
  }
  handleForLease(token: number): string | undefined { return this.leases.get(token)?.handle; }
  async release(token: number): Promise<void> {
    const item = this.leases.get(token); if (!item) return;
    this.leases.delete(token); --item.leases;
    if (!item.ready) await this.remove(item, false);
    this.changed();
  }
  private remove(item: OwnedSound, retry: boolean): Promise<void> {
    if (item.removing) return item.removing;
    if (!this.owned.has(item.ticket) || item.ready || item.leases || item.failed && !retry) return Promise.resolve();
    const job = Promise.resolve().then(() => this.storage.remove(item.handle)).then(() => {
      this.owned.delete(item.ticket); item.failed = false;
    }).catch(() => { item.failed = true; }).finally(() => { item.removing = undefined; this.changed(); });
    item.removing = job; return job;
  }
  private revoke(): void { ++this.revision; this.ready.forEach(item => { item.ready = false; }); this.ready.clear(); }
  private async cleanup(retry: boolean): Promise<void> {
    for (const item of Array.from(this.owned.values())) await this.remove(item, retry);
  }
  clear(): Promise<void> {
    if (this.clearing) return this.clearingIntent === 'all' ? this.clearing : Promise.reject(new Error('请等待当前单条声音清理结束'));
    if (this.flight) return Promise.reject(new Error('请等待当前声音准备结束'));
    this.revoke(); this.error = '';
    const job = this.cleanup(true).then(() => {
      if (this.owned.size) { this.error = this.leases.size ? '仍有通知占用声音，请先清除相应通知' : '部分声音资源尚未清除，请明确重试'; throw new Error(this.error); }
    }).finally(() => { if (this.clearing === job) this.clearing = undefined; this.changed(); });
    this.clearingIntent = 'all'; this.clearing = job; this.changed(); return job;
  }
  discard(binding: PreparedSoundBinding): Promise<void> {
    const key = bindingKey(binding), intent = 'one:' + key;
    if (this.clearing) return this.clearingIntent === intent ? this.clearing : Promise.reject(new Error('请等待当前声音清理结束'));
    if (!key || this.flight) return Promise.reject(new Error('当前声音暂不能单独清理'));
    const selected = Array.from(this.owned.values()).filter(item => item.key === key);
    if (!selected.length) return Promise.reject(new Error('此声音没有已确认的独立资源'));
    this.ready.delete(key); selected.forEach(item => { item.ready = false; }); this.error = '';
    const job = Promise.resolve().then(async () => {
      for (const item of selected) await this.remove(item, true);
      if (selected.some(item => this.owned.has(item.ticket))) {
        this.error = selected.some(item => item.leases > 0) ? '此声音仍被通知占用，请先清除相应通知' : '此声音部分资源未清除，请明确重试';
        throw new Error(this.error);
      }
    }).finally(() => { if (this.clearing === job) this.clearing = undefined; this.changed(); });
    this.clearingIntent = intent; this.clearing = job; this.changed(); return job;
  }
  stop(): Promise<void> {
    if (this.stopping) return this.stopping;
    this.closed = true; this.connected = false; this.unsubscribe(); this.revoke();
    const pending = this.flight;
    this.stopping = Promise.resolve(pending).catch(() => undefined).then(() => this.clearing?.catch(() => undefined)).then(() => this.cleanup(false)).finally(() => { this.changed(); this.listeners.clear(); });
    return this.stopping;
  }
  private apply(update: TdObject): void {
    if (this.closed) return;
    if (update['@type'] === 'updateConnectionState') {
      const ready = asObject(update.state)['@type'] === 'connectionStateReady';
      if (!ready || this.generation !== this.client.connectionGeneration) { this.revoke(); void this.cleanup(false); }
      this.connected = ready; this.generation = this.client.connectionGeneration; this.changed();
    } else if (update['@type'] === 'updateSavedNotificationSounds' || update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') {
      this.revoke(); void this.cleanup(false); this.changed();
    } else if (update['@type'] === 'updateFile') {
      const id = asObject(update.file).id;
      // Includes uncommitted writes, and continues after the catalogue is closed.
      const matching = Array.from(this.owned.values()).filter(item => item.binding.fileId === id);
      if (matching.length) {
        this.revoke(); void this.cleanup(false); this.changed();
      }
    }
  }
}
