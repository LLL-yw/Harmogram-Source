import type { MusicTrack } from './MusicPlayer';
import type { ChatSummary } from './Models';
import { displayUserText } from './UserIdentity';
export interface SystemMusicData { assetId: string; title: string; artist: string; duration: number; }
export interface SystemMusicRequest extends SystemMusicData { private: boolean; }
export interface SystemMusicDisplay { private: boolean; title: string; artist: string; confirmed: boolean; busy: boolean; error: string; }
export interface SystemMusicAdapter { write(data: SystemMusicData): Promise<void>; read(): Promise<SystemMusicData>; }
export function emptySystemMusic(): SystemMusicDisplay { return { private: false, title: '', artist: '', confirmed: false, busy: false, error: '' }; }
export function musicNeedsPrivacy(track: MusicTrack, manual: boolean, chat: ChatSummary | undefined): boolean {
  return manual || !Number.isSafeInteger(track.sourceChatId) || !track.sourceChatId || track.sourceCanSave !== true ||
    !chat || chat.id !== track.sourceChatId || chat.hasProtectedContent !== false || !['private', 'group', 'supergroup', 'channel'].includes(chat.kind || '');
}
export function systemMusicData(track: MusicTrack, hidden: boolean, duration: number): SystemMusicRequest {
  const publicId = typeof track.id === 'string' && /^[A-Za-z0-9_-]{1,96}$/.test(track.id) ? track.id : 'harmogram-audio';
  return { private: hidden, assetId: hidden ? 'harmogram-private-audio' : publicId,
    title: hidden ? '受保护的音频' : displayUserText(track.title, 128) || '未命名音频',
    artist: hidden ? 'Harmogram' : displayUserText(track.artist, 128) || '未知艺术家',
    duration: Number.isFinite(duration) ? Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(duration))) : 0 };
}
interface MetadataWaiter { revision: number; resolve: () => void; reject: (error: Error) => void; }
// Only confirms the latest desired metadata; older queued writes cannot follow a newer redaction.
export class SystemMusicMetadata {
  private adapter: SystemMusicAdapter;
  private desired: SystemMusicRequest | undefined; private key: string = ''; private revision: number = 0; private applied: number = 0; private failed: number = 0;
  private state: SystemMusicDisplay = emptySystemMusic(); private stopped: boolean = false; private working: boolean = false;
  private waiters: MetadataWaiter[] = []; private latest: Promise<void> | undefined; private listeners = new Set<() => void>();
  constructor(adapter: SystemMusicAdapter) { this.adapter = adapter; }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): SystemMusicDisplay { return { ...this.state }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  set(data: SystemMusicRequest): Promise<void> {
    if (this.stopped) return Promise.reject(new Error('系统播控已关闭'));
    const key = JSON.stringify([data.private, data.assetId, data.title, data.artist, data.duration]);
    if (key === this.key && this.state.confirmed) return Promise.resolve();
    if (key === this.key && this.state.busy && this.latest) return this.latest;
    this.desired = { ...data }; this.key = key; const revision = ++this.revision;
    this.state = { ...emptySystemMusic(), private: data.private, busy: true };
    const work = new Promise<void>((resolve, reject) => { this.waiters.push({ revision, resolve, reject }); }); this.latest = work;
    this.pump(); this.changed(); return work;
  }
  private settle(revision: number, error?: Error): void {
    const ready = this.waiters.filter(waiter => waiter.revision <= revision); this.waiters = this.waiters.filter(waiter => waiter.revision > revision);
    ready.forEach(waiter => error ? waiter.reject(error) : waiter.resolve());
  }
  private fail(revision: number): void {
    this.failed = revision; this.latest = undefined;
    this.state = { ...emptySystemMusic(), private: this.desired?.private === true, error: '系统播控标题暂未确认' };
    this.settle(revision, new Error('系统播控标题暂未确认')); this.changed();
  }
  private pump(): void {
    if (this.stopped || this.working || !this.desired || this.applied === this.revision || this.failed === this.revision) return;
    this.working = true;
    Promise.resolve().then(() => this.drive()).catch(() => { if (!this.stopped) this.fail(this.revision); }).finally(() => { this.working = false; this.pump(); });
  }
  private async drive(): Promise<void> {
    while (!this.stopped && this.desired && this.applied !== this.revision) {
      const revision = this.revision, data = { ...this.desired };
      try {
        await this.adapter.write(data); if (this.stopped) return;
        const actual = await this.adapter.read(); if (this.stopped) return;
        if (revision !== this.revision) continue;
        if (actual.assetId !== data.assetId || actual.title !== data.title || actual.artist !== data.artist || actual.duration !== data.duration) throw new Error('Metadata readback mismatch');
        this.applied = revision; this.state = { private: data.private, title: actual.title, artist: actual.artist, confirmed: true, busy: false, error: '' }; this.changed();
        if (revision === this.revision) this.settle(revision);
      } catch (_) { if (this.stopped) return; if (revision !== this.revision) continue; this.fail(revision); return; }
    }
  }
  stop(): void {
    if (this.stopped) return; this.stopped = true; this.latest = undefined; this.desired = undefined; this.state = emptySystemMusic();
    this.settle(this.revision, new Error('系统播控已关闭')); this.changed(); this.listeners.clear();
  }
}
