import type { MediaSummary } from './Models';
import type { SystemMusicDisplay } from './SystemMusicMetadata';
import { voiceWaveformBars } from './VoiceWaveform';

export interface MusicTrack { id: string; title: string; artist: string; path: string; duration: number; sourceChatId?: number; sourceMessageId?: number; sourceCanSave?: boolean; kind?: string; waveform?: number[]; }
// A file can occur in several messages with different receipt/privacy context.
// Queue identity stays internal; system metadata still uses the safe asset ID.
export function musicEntryKey(track: MusicTrack): string {
  return Number.isSafeInteger(track.sourceChatId) && track.sourceChatId !== 0 && Number.isSafeInteger(track.sourceMessageId) && (track.sourceMessageId || 0) > 0 ?
    JSON.stringify([track.id, track.sourceChatId, track.sourceMessageId]) : JSON.stringify([track.id]);
}
function copyTrack(track: MusicTrack): MusicTrack { return { ...track, ...(track.waveform ? { waveform: track.waveform.slice() } : {}) }; }
export interface MusicEvent { state: string; position: number; duration: number; }
export interface MusicSnapshot {
  track?: MusicTrack; queue: MusicTrack[]; index: number; state: string; position: number; duration: number;
  error: string; sessionReady: boolean; backgroundReady: boolean; mode: string; canNext: boolean; canPrevious: boolean;
  systemMetadata?: SystemMusicDisplay;
  speed?: number; speeds?: number[]; speedBusy?: boolean; speedConfirmed?: boolean; speedError?: string;
  playbackId?: number;
}
export interface MusicControls { play: () => void; pause: () => void; stop: () => void; next: () => void; previous: () => void; seek: (position: number) => void; setMode: (mode: string) => void; cycleMode: () => void; setSpeed: (speed: number) => void; }
export interface MusicBackend {
  controls(value: MusicControls): void;
  load(track: MusicTrack, notify: (event: MusicEvent) => void): Promise<void>;
  play(): Promise<void>; pause(): Promise<void>; seek(position: number): Promise<void>; release(): Promise<void>;
  publish(state: MusicSnapshot): void;
  sessionReady(): boolean; backgroundReady(): boolean;
  systemMetadata?(): SystemMusicDisplay;
  speeds?(): number[];
  speedKnown?(): boolean;
  setSpeed?(speed: number): Promise<number>;
}
export function musicTrack(media: MediaSummary): MusicTrack {
  if (!['audio', 'voice'].includes(media.kind) || !media.file.completed || !Number.isSafeInteger(media.file.id) || media.file.id <= 0 ||
    !media.file.path.startsWith('/') || media.file.path.includes('\0')) throw new Error('请先下载音乐文件');
  const track: MusicTrack = { id: `${media.file.id}`, title: media.title?.trim() || media.fileName || '未知曲目', artist: media.performer?.trim() || '未知艺术家',
    path: media.file.path, duration: Math.max(0, media.duration * 1000) };
  if (typeof media.sourceChatId === 'number' && Number.isSafeInteger(media.sourceChatId) && media.sourceChatId !== 0) track.sourceChatId = media.sourceChatId;
  if (Number.isSafeInteger(media.sourceMessageId) && (media.sourceMessageId || 0) > 0) track.sourceMessageId = media.sourceMessageId;
  if (typeof media.canSave === 'boolean') track.sourceCanSave = media.canSave;
  if (media.kind === 'voice') {
    track.kind = 'voice'; track.title = '语音消息'; track.artist = '语音消息'; track.waveform = voiceWaveformBars(media.waveform || []);
  }
  return track;
}
export function systemMusicMode(mode: string): number {
  switch (mode) { case 'sequence': return 0; case 'single': return 1; case 'list': return 2; case 'shuffle': return 3;
    default: throw new Error('不支持的播放模式'); }
}
export function musicModeFromSystem(mode: number): string | undefined {
  return Number.isInteger(mode) && mode >= 0 && mode <= 3 ? ['sequence', 'single', 'list', 'shuffle'][mode] : undefined;
}

// Owns the queue and serializes AVPlayer operations. Platform resources survive closing the player UI.
export class MusicPlayer {
  private backend: MusicBackend;
  private listeners: Set<() => void> = new Set<() => void>();
  private queue: MusicTrack[] = [];
  private index: number = -1;
  private state: string = 'idle';
  private position: number = 0;
  private duration: number = 0;
  private error: string = '';
  private epoch: number = 0;
  private closed: boolean = false;
  private serial: Promise<void> = Promise.resolve();
  private mode: string = 'sequence';
  private bag: string[] = [];
  private trail: string[] = [];
  private trailIndex: number = -1;
  private random: () => number;
  private speed: number = 1;
  private voiceSpeed: number = 1;
  private musicSpeed: number = 1;
  private speedJobs: number = 0;
  private speedError: string = '';
  constructor(backend: MusicBackend, random: () => number = Math.random) {
    this.backend = backend;
    this.random = random;
    backend.controls({ play: () => { this.play(); }, pause: () => { this.pause(); }, stop: () => { this.stop(); },
      next: () => { this.next(); }, previous: () => { this.previous(); }, seek: position => { this.seek(position); },
      setMode: mode => { this.setMode(mode); }, cycleMode: () => { this.cycleMode(); }, setSpeed: speed => { this.setSpeed(speed); } });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): MusicSnapshot {
    const metadata = this.backend.systemMetadata?.();
    return { track: this.queue[this.index] ? copyTrack(this.queue[this.index]) : undefined, queue: this.queue.map(track => copyTrack(track)),
      index: this.index, state: this.state, position: this.position, duration: this.duration, error: this.error,
      sessionReady: this.backend.sessionReady(), backgroundReady: this.backend.backgroundReady(), mode: this.mode,
      canNext: !!this.queue.length && (this.mode !== 'sequence' || this.index + 1 < this.queue.length),
      canPrevious: !!this.queue.length, systemMetadata: metadata ? { ...metadata } : undefined,
      speed: this.speed, speeds: this.supportedSpeeds(), speedBusy: this.speedJobs > 0,
      speedConfirmed: this.state !== 'loading' && this.backend.speedKnown?.() !== false, speedError: this.speedError, playbackId: this.epoch };
  }
  private supportedSpeeds(): number[] {
    return this.backend.setSpeed ? (this.backend.speeds?.() || [1]).filter(rate => [1, 1.5, 2].includes(rate)) : [1];
  }
  setSpeed(speed: number): Promise<void> {
    if (this.closed || !this.queue[this.index] || !['playing', 'paused', 'completed'].includes(this.state) ||
      !this.supportedSpeeds().includes(speed) || !this.backend.setSpeed) return Promise.resolve();
    if (speed === this.speed && !this.speedJobs && this.backend.speedKnown?.() !== false) return Promise.resolve();
    const epoch = this.epoch; ++this.speedJobs; this.changed();
    return this.enqueue(async () => {
      try { await this.applySpeed(speed, epoch); }
      finally { if (epoch === this.epoch && !this.closed) { --this.speedJobs; this.changed(); } }
    }, epoch);
  }
  private async applySpeed(speed: number, epoch: number): Promise<boolean> {
    try {
      if (!this.backend.setSpeed) return speed === 1;
      const actual = await this.backend.setSpeed(speed);
      if (epoch !== this.epoch || this.closed) return false;
      if (actual !== speed || !this.supportedSpeeds().includes(actual)) throw new Error('倍速未确认');
      this.speed = actual; this.speedError = '';
      if (this.queue[this.index]?.kind === 'voice') this.voiceSpeed = actual;
      else this.musicSpeed = actual;
      this.changed(); return true;
    } catch (_) {
      if (epoch === this.epoch && !this.closed) { this.speedError = '倍速未确认，请重新打开音频'; this.changed(); }
      return false;
    }
  }
  setMode(mode: string): void {
    if (this.closed || !['sequence', 'single', 'list', 'shuffle'].includes(mode) || mode === this.mode) return;
    this.mode = mode; this.resetShuffle(); this.changed();
  }
  cycleMode(): void {
    const modes = ['sequence', 'single', 'list', 'shuffle'];
    this.setMode(modes[(modes.indexOf(this.mode) + 1) % modes.length]);
  }
  private resetShuffle(): void {
    const id = this.queue[this.index] ? musicEntryKey(this.queue[this.index]) : '';
    this.bag = this.queue.filter(track => musicEntryKey(track) !== id).map(track => musicEntryKey(track));
    this.trail = id ? [id] : []; this.trailIndex = this.trail.length - 1;
  }
  select(track: MusicTrack, queue: MusicTrack[] = [track]): Promise<void> {
    return this.choose(track, queue, true);
  }
  selectPausedAt(track: MusicTrack, position: number, queue: MusicTrack[] = [track]): Promise<void> {
    if (!Number.isSafeInteger(position) || position < 0 || !Number.isFinite(track.duration) || track.duration <= 0 || position >= track.duration) return Promise.reject(new Error('音频定位超出有效时长'));
    return this.choose(track, queue, false, position);
  }
  private choose(track: MusicTrack, queue: MusicTrack[], autoPlay: boolean, initialPosition?: number): Promise<void> {
    if (this.closed) return Promise.resolve();
    if (!track.path.startsWith('/') || track.path.includes('\0') || !track.id) return Promise.reject(new Error('音乐文件无效'));
    const seen = new Set<string>(), selected = musicEntryKey(track);
    this.queue = (queue.some(value => musicEntryKey(value) === selected) ? queue : [track].concat(queue)).map(value => musicEntryKey(value) === selected ? track : value).filter(value => {
      const key = musicEntryKey(value);
      if (seen.has(key) || !value.path.startsWith('/') || value.path.includes('\0')) return false;
      seen.add(key); return true;
    }).slice(0, 100).map(value => copyTrack(value));
    this.index = this.queue.findIndex(value => musicEntryKey(value) === selected);
    if (this.index < 0) { this.queue.unshift(copyTrack(track)); this.queue = this.queue.slice(0, 100); this.index = 0; }
    if (track.kind === 'voice') this.mode = 'sequence';
    this.resetShuffle();
    return this.load(autoPlay, initialPosition);
  }
  private load(autoPlay: boolean = true, initialPosition?: number): Promise<void> {
    const track = this.queue[this.index], epoch = ++this.epoch;
    if (!track || this.closed) return Promise.resolve();
    this.state = 'loading'; this.error = ''; this.position = 0; this.duration = track.duration;
    this.speed = 1; this.speedJobs = 0; this.speedError = ''; this.changed();
    return this.enqueue(async () => {
      await this.backend.load(track, event => {
        if (epoch !== this.epoch || this.closed) return;
        const completed = event.state === 'completed' && this.state !== 'completed';
        this.state = event.state; this.position = Number.isFinite(event.position) ? Math.max(0, event.position) : 0;
        this.duration = Number.isFinite(event.duration) ? Math.max(0, event.duration) : 0;
        if (event.state === 'error') this.error = '音乐播放失败，请重新下载或选择其他文件';
        this.changed();
        if (completed) {
          // Detach this callback immediately: repeated completed/time events must not replay twice.
          if (this.mode === 'single') this.load();
          else this.next();
        }
      });
      if (epoch !== this.epoch || this.closed) return;
      const preferred = track.kind === 'voice' ? this.voiceSpeed : this.musicSpeed;
      let speedReady = true;
      if (preferred !== 1 && this.backend.setSpeed && this.supportedSpeeds().includes(preferred)) {
        ++this.speedJobs; this.changed();
        speedReady = await this.applySpeed(preferred, epoch);
        if (epoch === this.epoch && !this.closed) { --this.speedJobs; this.changed(); }
      }
      if (epoch !== this.epoch || this.closed) return;
      if (initialPosition !== undefined) {
        if (!Number.isFinite(this.duration) || this.duration <= 0 || initialPosition >= this.duration) {
          await this.backend.release(); throw new Error('实际音频时长不支持该定位');
        }
        await this.backend.seek(initialPosition);
      }
      if (epoch === this.epoch && !this.closed && autoPlay && speedReady) await this.backend.play();
    }, epoch);
  }
  play(): Promise<void> {
    const epoch = this.epoch;
    return this.enqueue(async () => {
      if (this.backend.speedKnown?.() === false) return;
      if (this.state === 'completed') await this.backend.seek(0);
      if (this.queue[this.index]) await this.backend.play();
    }, epoch);
  }
  pause(): Promise<void> { return this.enqueue(() => this.backend.pause(), this.epoch); }
  seek(position: number): Promise<void> {
    if (!Number.isFinite(position) || !this.queue[this.index]) return Promise.resolve();
    const target = Math.max(0, Math.min(this.duration, position));
    return this.enqueue(() => this.backend.seek(target), this.epoch);
  }
  next(): Promise<void> {
    if (this.closed || !this.queue.length) return Promise.resolve();
    if (this.mode === 'shuffle') {
      let id: string;
      if (this.trailIndex + 1 < this.trail.length) id = this.trail[++this.trailIndex];
      else {
        if (!this.bag.length) this.bag = this.queue.filter(track => musicEntryKey(track) !== musicEntryKey(this.queue[this.index])).map(track => musicEntryKey(track));
        const value = this.random(), draw = Number.isFinite(value) ? Math.max(0, Math.min(0.999999, value)) : 0;
        id = this.bag.length ? this.bag.splice(Math.floor(draw * this.bag.length), 1)[0] : musicEntryKey(this.queue[this.index]);
        this.trail.push(id); if (this.trail.length > 200) this.trail.shift(); this.trailIndex = this.trail.length - 1;
      }
      this.index = this.queue.findIndex(track => musicEntryKey(track) === id);
    } else if (this.index + 1 < this.queue.length) ++this.index;
    else if (this.mode !== 'sequence') this.index = 0;
    else return Promise.resolve();
    return this.load();
  }
  previous(): Promise<void> {
    if (this.closed || !this.queue.length) return Promise.resolve();
    if (this.position > 3000) return this.seek(0);
    if (this.mode === 'shuffle') {
      if (this.trailIndex <= 0) return this.seek(0);
      --this.trailIndex;
      const previousId = this.trail[this.trailIndex];
      this.index = this.queue.findIndex(track => musicEntryKey(track) === previousId);
    } else if (this.index > 0) --this.index;
    else if (this.mode !== 'sequence') this.index = this.queue.length - 1;
    else return this.seek(0);
    return this.load();
  }
  move(id: string, direction: number): void {
    if (this.closed || (direction !== -1 && direction !== 1)) return;
    const from = this.entryIndex(id), to = from + direction, current = this.queue[this.index] ? musicEntryKey(this.queue[this.index]) : '';
    if (from < 0 || to < 0 || to >= this.queue.length) return;
    const moved = this.queue.splice(from, 1)[0]; this.queue.splice(to, 0, moved);
    this.index = this.queue.findIndex(track => musicEntryKey(track) === current); this.resetShuffle(); this.changed();
  }
  private entryIndex(token: string): number {
    const exact = this.queue.findIndex(track => musicEntryKey(track) === token);
    if (exact >= 0) return exact;
    const matches = this.queue.map((track, index) => track.id === token ? index : -1).filter(index => index >= 0);
    return matches.length === 1 ? matches[0] : -1;
  }
  remove(id: string): Promise<void> {
    if (this.closed) return Promise.resolve();
    const index = this.entryIndex(id), current = this.queue[this.index] ? musicEntryKey(this.queue[this.index]) : '';
    if (index < 0) return Promise.resolve();
    const removingCurrent = musicEntryKey(this.queue[index]) === current;
    const playing = this.state === 'playing' || this.state === 'loading';
    this.queue.splice(index, 1);
    if (!this.queue.length) return this.stop();
    this.index = removingCurrent ? Math.min(index, this.queue.length - 1) : this.queue.findIndex(track => musicEntryKey(track) === current);
    this.resetShuffle();
    if (removingCurrent) return this.load(playing);
    this.changed(); return Promise.resolve();
  }
  stop(): Promise<void> {
    ++this.epoch; this.queue = []; this.index = -1; this.position = 0; this.duration = 0; this.state = 'idle'; this.error = '';
    this.speed = 1; this.speedJobs = 0; this.speedError = '';
    this.resetShuffle();
    const release = this.serial.catch(() => undefined).then(() => this.backend.release());
    this.serial = release.catch(() => undefined); this.changed(); return release;
  }
  stopOwned(playbackId: number): Promise<void> {
    return Number.isSafeInteger(playbackId) && playbackId > 0 && playbackId === this.epoch && !!this.queue[this.index] ? this.stop() : Promise.resolve();
  }
  async close(): Promise<void> { this.closed = true; try { await this.stop(); } finally { this.listeners.clear(); } }
  private enqueue(action: () => Promise<void>, epoch: number): Promise<void> {
    const job = this.serial.catch(() => undefined).then(async () => {
      if (epoch !== this.epoch || this.closed) return;
      try { await action(); }
      catch (_) { if (epoch === this.epoch && !this.closed) { this.state = 'error'; this.error = '音乐播放失败，请重新下载或选择其他文件'; this.changed(); } }
    });
    this.serial = job; return job;
  }
  private changed(): void { const state = this.snapshot(); this.backend.publish(state); this.listeners.forEach(listener => listener()); }
}
