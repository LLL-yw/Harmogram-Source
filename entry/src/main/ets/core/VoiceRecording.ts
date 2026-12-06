import type { OutgoingAttachment, AttachmentStorage } from './OutgoingAttachment';
import { validateAttachment } from './OutgoingAttachment';
import { encodeVoiceWaveform } from './VoiceWaveform';

export interface VoiceRecordingBackend {
  start(level: (value: number) => void, interrupted: () => void, completed?: (elapsedMs?: number) => void, limitMs?: number): Promise<void>;
  finish(): Promise<OutgoingAttachment>;
  cancel(): Promise<void>;
  invalidate?(): void;
}
export interface VoiceRecordingSnapshot { state: string; elapsed: number; levels: number[]; error: string; file?: OutgoingAttachment; source?: string; limitMs?: number; }
export const VOICE_RECORDING_LIMIT = 60000;
export const VOICE_RECORDING_SHORT_LIMIT = 2000;

// The panel owns the recording until take() explicitly hands it to the composer.
// Cancellation never sends anything and never deletes a transferred attachment.
export class VoiceRecording {
  private backend: VoiceRecordingBackend;
  private storage: AttachmentStorage;
  private now: () => number;
  private state: string = 'idle';
  private error: string = '';
  private source: string = '';
  private started: number = 0;
  private limitMs: number = VOICE_RECORDING_LIMIT;
  private elapsed: number = 0;
  private levels: number[] = [];
  private file: OutgoingAttachment | undefined;
  private epoch: number = 0;
  private closed: boolean = false;
  private serial: Promise<void> = Promise.resolve();
  private listeners = new Set<() => void>();
  constructor(backend: VoiceRecordingBackend, storage: AttachmentStorage, now: () => number = Date.now) {
    this.backend = backend; this.storage = storage; this.now = now;
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): VoiceRecordingSnapshot { return { state: this.state, elapsed: this.elapsed, levels: this.levels.slice(), error: this.error,
    file: this.file ? { ...this.file } : undefined, source: this.source, limitMs: this.limitMs }; }
  private changed(): void { if (!this.closed) this.listeners.forEach(listener => listener()); }
  private queue(action: () => Promise<void>): Promise<void> {
    const work = this.serial.catch(() => undefined).then(action); this.serial = work.catch(() => undefined); return work;
  }
  start(limitMs: number = VOICE_RECORDING_LIMIT): Promise<void> {
    if (this.closed || !['idle', 'error'].includes(this.state)) return Promise.resolve();
    if (limitMs !== VOICE_RECORDING_LIMIT && limitMs !== VOICE_RECORDING_SHORT_LIMIT) return Promise.reject(new Error('录音时限不可用'));
    this.limitMs = limitMs;
    const epoch = ++this.epoch; this.state = 'preparing'; this.source = 'microphone'; this.error = ''; this.elapsed = 0; this.levels = []; this.changed();
    return this.queue(async () => {
      if (this.closed || epoch !== this.epoch) return;
      try {
        let completedDuringStart = false, nativeElapsed = 0;
        await this.backend.start(value => {
          if (epoch !== this.epoch || this.closed || this.state !== 'recording' || !Number.isFinite(value) || value < 0 || value > 1) return;
          if (this.levels.length < 320) this.levels.push(Math.round(value * 31)); this.changed();
        }, () => { if (epoch === this.epoch && !this.closed) this.cancel('录音已中断，请重新录制').catch(() => undefined); }, (elapsedMs?: number) => {
          if (epoch !== this.epoch || this.closed) return;
          if (this.state === 'preparing') {
            completedDuringStart = true;
            nativeElapsed = typeof elapsedMs === 'number' && Number.isFinite(elapsedMs) ? Math.max(0, Math.min(this.limitMs, elapsedMs)) : 0;
          } else if (this.state === 'recording') this.finish().catch(() => undefined);
        }, limitMs);
        if (epoch !== this.epoch || this.closed) { await this.backend.cancel(); return; }
        this.started = this.now() - (completedDuringStart ? nativeElapsed : 0); this.state = 'recording'; this.changed();
        if (completedDuringStart) this.finish().catch(() => undefined);
      } catch (_) {
        await this.backend.cancel().catch(() => undefined);
        if (epoch === this.epoch && !this.closed) { this.state = 'error'; this.error = '无法开始录音，请检查麦克风权限或稍后重试'; this.changed(); }
      }
    });
  }
  prepareSample(provider: () => Promise<OutgoingAttachment>): Promise<void> {
    if (this.closed || !['idle', 'error'].includes(this.state)) return Promise.resolve();
    const epoch = ++this.epoch; this.state = 'preparing'; this.source = 'synthetic'; this.error = ''; this.elapsed = 0; this.levels = []; this.changed();
    return this.queue(async () => {
      if (this.closed || epoch !== this.epoch) return;
      let file: OutgoingAttachment | undefined;
      try {
        file = await provider(); validateAttachment(file); if (file.kind !== 'voice') throw new Error('语音示例不可用');
        if (this.closed || epoch !== this.epoch) { await this.storage.release(file); file = undefined; return; }
        this.file = { ...file }; this.elapsed = file.duration * 1000; this.levels = []; file = undefined; this.state = 'ready'; this.changed();
      } catch (_) {
        if (file) await this.storage.release(file).catch(() => undefined);
        if (epoch === this.epoch && !this.closed) { this.state = 'error'; this.error = '演示语音准备失败，请稍后重试'; this.changed(); }
      }
    });
  }
  tick(): void {
    if (this.closed || this.state !== 'recording') return;
    this.elapsed = Math.max(0, Math.min(this.limitMs, this.now() - this.started)); this.changed();
    if (this.elapsed >= this.limitMs) this.finish().catch(() => undefined);
  }
  finish(): Promise<void> {
    if (this.closed || this.state !== 'recording') return Promise.resolve();
    this.elapsed = Math.max(0, Math.min(this.limitMs, this.now() - this.started));
    if (this.elapsed < 1000) return this.cancel('录制至少一秒后再完成');
    const epoch = this.epoch; this.state = 'finishing'; this.changed();
    return this.queue(async () => {
      if (epoch !== this.epoch || this.closed) return;
      let file: OutgoingAttachment | undefined;
      try {
        file = await this.backend.finish();
        const count = Math.min(80, Math.floor(this.levels.length / 8) * 8);
        file = { ...file, waveform: count ? encodeVoiceWaveform(Array.from({ length: count }, (_, index) =>
          Math.max(...this.levels.slice(Math.floor(index * this.levels.length / count), Math.floor((index + 1) * this.levels.length / count))))) : '' };
        validateAttachment(file); if (file.kind !== 'voice') throw new Error('录音类型不正确');
        if (epoch !== this.epoch || this.closed) { await this.storage.release(file); file = undefined; return; }
        this.file = { ...file }; file = undefined; this.state = 'ready'; this.error = ''; this.changed();
      } catch (_) {
        if (file) await this.storage.release(file).catch(() => undefined);
        await this.backend.cancel().catch(() => undefined);
        if (epoch === this.epoch && !this.closed) { this.state = 'error'; this.error = '录音保存失败，请重新录制'; this.changed(); }
      }
    });
  }
  take(): OutgoingAttachment | undefined {
    if (this.closed || this.state !== 'ready' || !this.file) return undefined;
    const file = { ...this.file }; this.file = undefined; this.state = 'idle'; this.source = ''; this.error = ''; this.elapsed = 0; this.limitMs = VOICE_RECORDING_LIMIT; this.levels = []; this.changed(); return file;
  }
  cancel(message: string = ''): Promise<void> {
    ++this.epoch; this.backend.invalidate?.(); const file = this.file; this.file = undefined;
    this.state = message ? 'error' : 'idle'; this.source = ''; this.error = message; this.elapsed = 0; this.limitMs = VOICE_RECORDING_LIMIT; this.levels = []; this.changed();
    return this.queue(async () => { try { await this.backend.cancel(); } finally { if (file) await this.storage.release(file); } });
  }
  async close(): Promise<void> { this.closed = true; try { await this.cancel(); } finally { this.listeners.clear(); } }
}
