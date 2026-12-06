import { common } from '@kit.AbilityKit';
import { VoiceRecording, VoiceRecordingSnapshot, VOICE_RECORDING_LIMIT, VOICE_RECORDING_SHORT_LIMIT } from '../core/VoiceRecording';
import { OutgoingAttachment } from '../core/OutgoingAttachment';
import { decodeVoiceWaveform } from '../core/VoiceWaveform';
import { VoiceRecorder } from '../platform/VoiceRecorder';
import { AppSession } from '../platform/AppSession';
import { AttachmentFiles } from '../platform/AttachmentFiles';
import { VoiceWaveform } from './VoiceWaveform';
import { GlassStyle } from './GlassStyle';
import { MusicPanel } from './MusicPanel';

@Component
export struct VoiceRecorderPanel {
  @Prop chatId: number = 0;
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onUse: (file: OutgoingAttachment) => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: VoiceRecordingSnapshot = { state: 'idle', elapsed: 0, levels: [], error: '' };
  @State private previewing: boolean = false;
  @State private shortPrepared: boolean = false;
  private shortDecision: ((allowed: boolean) => void) | undefined;
  private recording: VoiceRecording | undefined;
  private files: AttachmentFiles | undefined;
  private unsubscribe: (() => void) | undefined;
  private timer: number = -1;
  private active: boolean = false;
  private previewId: string = '';
  private previewSequence: number = 0;
  private cancelOnBackground: (() => void) | undefined;
  private glass: GlassStyle = new GlassStyle(false, false, 30);
  aboutToAppear(): void {
    this.active = true; this.files = AppSession.attachments;
    if (this.files) {
      const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
      this.recording = new VoiceRecording(new VoiceRecorder(context, this.files, () => this.active && AppSession.visible, () => this.prepareShortDecision()), this.files);
      this.unsubscribe = this.recording.subscribe(() => { if (this.active && this.recording) this.state = this.recording.snapshot(); });
      this.timer = setInterval(() => this.recording?.tick(), 200);
      this.cancelOnBackground = () => {
        this.decideShort(false);
        this.stopPreview();
        if (this.recording && !['idle', 'error'].includes(this.recording.snapshot().state)) this.recording.cancel('离开前台已丢弃未添加的语音，请重新准备').catch(() => undefined);
      };
      AppSession.recordingCancel = this.cancelOnBackground;
    }
    this.onBackHandler(() => { if (this.previewing) { this.previewing = false; } else this.cancelClose(); });
  }
  aboutToDisappear(): void {
    this.decideShort(false);
    this.active = false; clearInterval(this.timer); this.unsubscribe?.(); this.stopPreview();
    this.recording?.close().catch(() => undefined); this.onBackHandler(undefined);
    if (AppSession.recordingCancel === this.cancelOnBackground) AppSession.recordingCancel = undefined;
  }
  private stopPreview(): void {
    if (this.previewId && AppSession.music?.snapshot().track?.id === this.previewId) AppSession.music.stop().catch(() => undefined);
    this.previewId = ''; this.previewing = false;
  }
  private prepareShortDecision(): Promise<boolean> {
    if (!this.active || !AppSession.visible) return Promise.resolve(false);
    this.shortPrepared = true;
    return new Promise<boolean>((resolve: (allowed: boolean) => void) => { this.shortDecision = resolve; });
  }
  private decideShort(allowed: boolean): void {
    const decide = this.shortDecision; this.shortDecision = undefined; this.shortPrepared = false; decide?.(allowed);
  }
  private async start(short: boolean = false): Promise<void> {
    await AppSession.music?.pause(); AppSession.mediaPause?.();
    if (this.active) await this.recording?.start(short ? VOICE_RECORDING_SHORT_LIMIT : VOICE_RECORDING_LIMIT);
  }
  private async preview(): Promise<void> {
    const file = this.state.file; if (!file || !this.active) return;
    const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
    this.previewId = `local-voice-preview-${Date.now()}-${++this.previewSequence}`; this.previewing = true;
    await AppSession.musicPlayer(context).select({ id: this.previewId, kind: 'voice', title: this.state.source === 'synthetic' ? '演示语音' : '待发送语音', artist: this.state.source === 'synthetic' ? '原创合成测试音' : '本地录音',
      path: file.path, duration: file.duration * 1000, waveform: decodeVoiceWaveform(file.waveform), sourceChatId: this.chatId, sourceCanSave: true });
    if (!this.active) this.stopPreview();
  }
  private async prepareSample(): Promise<void> {
    const files = this.files; if (!this.demo || !files || !this.active) return;
    await AppSession.music?.pause(); AppSession.mediaPause?.();
    if (this.active) await this.recording?.prepareSample(() => files.demoRecording());
  }
  private use(): void {
    this.stopPreview(); const file = this.recording?.take();
    if (file) this.onUse(file);
  }
  private cancelClose(): void {
    // Invalidate pending permission/prepare immediately, before ArkUI removes the panel.
    this.decideShort(false); this.recording?.cancel().catch(() => undefined); this.stopPreview(); this.onClose();
  }
  build() {
    Stack() {
      Column({ space: 22 }) {
        Row({ space: 10 }) {
          Button('取消').id('voice-record-cancel').height(42).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.cancelClose())
          Text('录制语音').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
        }.width('100%').padding(10).attributeModifier(this.glass)
        Blank()
        Column({ space: 20 }) {
          Text(this.state.state === 'recording' ? '正在录音' : this.state.state === 'preparing' ? this.shortPrepared ? '短录已就绪，尚未采集' : this.state.source === 'synthetic' ? '准备演示语音…' : '等待麦克风…' : this.state.state === 'finishing' ? '保存中…' : this.state.state === 'ready' ? this.state.source === 'synthetic' ? '演示语音已准备好' : '语音已准备好' : '点按开始录音')
            .id('voice-record-status').fontSize(23).fontWeight(FontWeight.Medium).fontColor('#31598C')
          Text(`${Math.floor(this.state.elapsed / 1000)} 秒`).id('voice-record-time').fontSize(36).fontColor('#233650')
          VoiceWaveform({ samples: this.state.state === 'ready' ? decodeVoiceWaveform(this.state.file?.waveform) : this.state.levels })
          if (this.state.source === 'synthetic') { Text('原创测试音 · 没有使用麦克风').id('voice-record-synthetic').fontSize(13).fontColor('#B87923').textAlign(TextAlign.Center) }
          Text(this.state.source === 'synthetic' ? '演示语音可先试听，添加到聊天后仍需手动发送。' : this.state.limitMs === VOICE_RECORDING_SHORT_LIMIT ? '本地短录：原生限时 2 秒，停止后仅保存在录音页，不会自动发送。' : '仅在前台录制，最长约一分钟；完成后先试听，再添加到聊天。').id('voice-record-description').fontSize(13).fontColor('#718298').textAlign(TextAlign.Center)
          if (this.state.error) { Text(this.state.error).id('voice-record-error').fontSize(13).fontColor('#B44739') }
          if (this.state.state === 'ready') {
            Row({ space: 12 }) {
              Button('试听').id('voice-record-preview').onClick(() => this.preview())
              Button('添加到聊天').id('voice-record-use').onClick(() => this.use())
            }
            Button(this.state.source === 'synthetic' ? '重新准备' : '重新录制').id('voice-record-redo').fontColor('#718298').backgroundColor(Color.Transparent).onClick(() => { this.stopPreview(); this.recording?.cancel(); })
          } else if (this.shortPrepared) {
            Button('开始 2 秒短录').id('voice-record-short-confirm').height(54).onClick(() => this.decideShort(true))
          } else if (this.state.state === 'recording') {
            Button('完成录音').id('voice-record-finish').height(54).onClick(() => this.recording?.finish())
          } else if (['idle', 'error'].includes(this.state.state)) {
            Button('开始录音').id('voice-record-start').height(54).enabled(!!this.recording).onClick(() => this.start())
            if (this.demo) {
              Button('本地短录测试（2 秒）').id('voice-record-short').fontSize(13).fontColor('#41638C').backgroundColor(Color.Transparent).enabled(!!this.recording).onClick(() => this.start(true))
              Button('体验演示语音（不录音）').id('voice-record-demo').fontSize(13).fontColor('#41638C').backgroundColor(Color.Transparent).enabled(!!this.recording).onClick(() => this.prepareSample())
            }
          }
        }.width('100%').padding(24).attributeModifier(this.glass)
        Text('取消或切到后台会丢弃未添加的录音，不会自动发送消息。').fontSize(12).fontColor('#718298').textAlign(TextAlign.Center)
        Blank()
      }.padding(16).width('100%').height('100%').visibility(this.previewing ? Visibility.Hidden : Visibility.Visible)
      if (this.previewing) { MusicPanel({ closeLabel: '返回录音', onClose: () => { this.previewing = false; } }) }
    }.width('100%').height('100%')
  }
}
