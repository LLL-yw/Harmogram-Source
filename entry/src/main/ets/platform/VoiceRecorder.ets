import { common, abilityAccessCtrl } from '@kit.AbilityKit';
import { media } from '@kit.MediaKit';
import { fileIo as fs } from '@kit.CoreFileKit';
import { deviceInfo } from '@kit.BasicServicesKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { VoiceRecordingBackend, VOICE_RECORDING_LIMIT, VOICE_RECORDING_SHORT_LIMIT } from '../core/VoiceRecording';
import { OutgoingAttachment } from '../core/OutgoingAttachment';
import { AttachmentFiles, VoiceFileMetadata } from './AttachmentFiles';
interface RecorderAuditEvent { stage: string; state: string; elapsedMs: number; nativeErrorCode: number; metadata?: VoiceFileMetadata; }
interface RecorderFailure { code?: number; }

// Foreground-only microphone capture. The only persistent copy belongs to
// AttachmentFiles; the private cache recording is deleted on every exit path.
export class VoiceRecorder implements VoiceRecordingBackend {
  private context: common.UIAbilityContext;
  private files: AttachmentFiles;
  private visible: () => boolean;
  private confirmShort: (() => Promise<boolean>) | undefined;
  private recorder: media.AVRecorder | undefined;
  private file: fs.File | undefined;
  private path: string = '';
  private timer: number = -1;
  private finishing: boolean = false;
  private short: boolean = false;
  private startedAt: number = 0;
  private auditEvents: RecorderAuditEvent[] = [];
  private generation: number = 0;
  private static sequence: number = 0;
  constructor(context: common.UIAbilityContext, files: AttachmentFiles, visible: () => boolean, confirmShort?: () => Promise<boolean>) {
    this.context = context; this.files = files; this.visible = visible; this.confirmShort = confirmShort;
  }
  private audit(stage: string, error?: RecorderFailure, metadata?: VoiceFileMetadata): void {
    if (!this.short) return;
    const event: RecorderAuditEvent = { stage, state: this.recorder?.state || 'released', elapsedMs: this.startedAt ? Math.max(0, Date.now() - this.startedAt) : 0,
      nativeErrorCode: typeof error?.code === 'number' && Number.isSafeInteger(error.code) ? error.code : 0 };
    if (metadata) event.metadata = metadata;
    this.auditEvents.push(event); if (this.auditEvents.length > 24) this.auditEvents.shift();
    try {
      const file = fs.openSync(`${this.context.cacheDir}/harmogram-voice-diagnostic.json`, fs.OpenMode.CREATE | fs.OpenMode.WRITE_ONLY | fs.OpenMode.TRUNC);
      try { fs.writeSync(file.fd, JSON.stringify(this.auditEvents)); } finally { fs.closeSync(file); }
    } catch (_) { /* Optional diagnostics never contain audio, paths or SDK messages. */ }
  }
  async start(level: (value: number) => void, interrupted: () => void, completed?: (elapsedMs?: number) => void, limitMs: number = VOICE_RECORDING_LIMIT): Promise<void> {
    const short = limitMs === VOICE_RECORDING_SHORT_LIMIT;
    if (limitMs !== VOICE_RECORDING_LIMIT && !short || short && deviceInfo.sdkApiVersion < 18) throw new Error('原生录音时限不可用');
    const clearing = this.cancel(), generation = this.generation; await clearing;
    if (generation !== this.generation || !this.visible()) throw new Error('录音页面已离开');
    const permission = await abilityAccessCtrl.createAtManager().requestPermissionsFromUser(this.context, ['ohos.permission.MICROPHONE']);
    if (permission.authResults[0] !== 0 || generation !== this.generation || !this.visible()) throw new Error('录音未获授权或页面已离开');
    const recorder = await media.createAVRecorder();
    if (generation !== this.generation || !this.visible()) { await recorder.release(); throw new Error('录音页面已离开'); }
    this.recorder = recorder; this.finishing = false; this.short = short; this.startedAt = 0; this.auditEvents = [];
    recorder.on('error', () => { if (this.recorder === recorder && !this.finishing) interrupted(); });
    recorder.on('stateChange', (state: media.AVRecorderState, reason: media.StateChangeReason) => {
      if (this.recorder !== recorder || this.finishing || generation !== this.generation) return;
      if (state === 'started') this.startedAt = Date.now();
      if (short && state === 'stopped' && reason === media.StateChangeReason.BACKGROUND && this.visible()) {
        this.audit('duration-stop');
        hilog.info(0x0000, 'Harmogram', 'ShortRecording native duration stop capSeconds=2');
        clearInterval(this.timer); this.timer = -1; completed?.(this.startedAt ? Date.now() - this.startedAt : 0);
      } else if (['stopped', 'paused', 'error'].includes(state)) interrupted();
    });
    this.path = `${this.context.cacheDir}/harmogram-voice-${Date.now()}-${++VoiceRecorder.sequence}.m4a`;
    this.file = await fs.open(this.path, fs.OpenMode.CREATE | fs.OpenMode.READ_WRITE | fs.OpenMode.TRUNC);
    if (generation !== this.generation || !this.visible()) throw new Error('录音页面已离开');
    const config: media.AVRecorderConfig = { audioSourceType: media.AudioSourceType.AUDIO_SOURCE_TYPE_MIC,
      profile: { audioBitrate: 64000, audioChannels: 1, audioCodec: media.CodecMimeType.AUDIO_AAC, audioSampleRate: 48000, fileFormat: media.ContainerFormatType.CFT_MPEG_4 },
      url: `fd://${this.file.fd}` };
    if (deviceInfo.sdkApiVersion >= 18) config.maxDuration = short ? 2 : 65;
    await recorder.prepare(config);
    if (generation !== this.generation || !this.visible()) throw new Error('录音页面已离开');
    const actual = await recorder.getAVRecorderConfig();
    this.audit('prepared');
    if (actual.profile.audioCodec !== media.CodecMimeType.AUDIO_AAC || actual.profile.audioChannels !== 1) throw new Error('录音编码不可用');
    // Some native versions omit maxDuration from the JS result. Never fabricate
    // a readback; preserve an explicit prepared-before-capture confirmation gate.
    // The emulator QA additionally inspects the actual RecorderServer cap here.
    if (short && actual.maxDuration !== undefined && actual.maxDuration !== 2) throw new Error('原生短录时限不匹配');
    if (short && (!this.confirmShort || !await this.confirmShort())) throw new Error('短录未开始');
    if (short) hilog.info(0x0000, 'Harmogram', 'ShortRecording configured capSeconds=2 channels=1 codec=AAC');
    if (generation !== this.generation || !this.visible()) throw new Error('录音页面已离开');
    if (short) hilog.info(0x0000, 'Harmogram', 'ShortRecording start requested');
    this.startedAt = Date.now(); this.audit('start-requested');
    await recorder.start();
    if (generation !== this.generation || !this.visible()) throw new Error('录音页面已离开');
    let sampling: boolean = false;
    this.timer = setInterval(() => {
      if (this.recorder !== recorder || generation !== this.generation || sampling || this.finishing) return;
      sampling = true;
      recorder.getAudioCapturerMaxAmplitude().then((value: number) => {
        if (this.recorder === recorder && generation === this.generation && !this.finishing && Number.isFinite(value)) level(Math.sqrt(Math.max(0, Math.min(32767, value)) / 32767));
      }).catch(() => undefined).finally(() => { sampling = false; });
    }, 200);
  }
  async finish(): Promise<OutgoingAttachment> {
    const recorder = this.recorder, path = this.path;
    if (!recorder || !path || !['started', 'stopped'].includes(recorder.state)) throw new Error('录音未就绪');
    let prepared: OutgoingAttachment | undefined;
    try {
      this.finishing = true; clearInterval(this.timer); this.timer = -1; this.audit('stop');
      if (recorder.state === 'started') await recorder.stop();
      this.audit('release'); await recorder.release(); this.recorder = undefined;
      if (this.short) hilog.info(0x0000, 'Harmogram', 'ShortRecording native stopped and released');
      this.audit('close'); if (this.file) { await fs.fsync(this.file.fd); await fs.close(this.file); this.file = undefined; }
      this.audit('prepare-file'); prepared = await this.files.fromRecording(path, (metadata: VoiceFileMetadata) => this.audit('metadata', undefined, metadata));
      if (fs.accessSync(path)) await fs.unlink(path);
      if (this.path === path) this.path = '';
      this.audit('ready'); return prepared;
    } catch (error) { this.audit('failed', error as RecorderFailure); if (prepared) await this.files.release(prepared).catch(() => undefined); throw new Error('录音保存失败'); }
  }
  async cancel(): Promise<void> {
    ++this.generation; this.finishing = true; clearInterval(this.timer); this.timer = -1;
    const recorder = this.recorder; this.recorder = undefined;
    this.audit('cancel');
    try { await recorder?.release().catch(() => undefined); }
    finally {
      const file = this.file; this.file = undefined;
      try { if (file) await fs.close(file); }
      finally { const path = this.path; this.path = ''; if (path && fs.accessSync(path)) await fs.unlink(path); }
    }
  }
  invalidate(): void { ++this.generation; }
}
