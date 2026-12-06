import { common } from '@kit.AbilityKit';
import { deviceInfo } from '@kit.BasicServicesKit';
import { window } from '@kit.ArkUI';
import { MediaSummary, formatBytes } from '../core/Models';
import { MediaFiles } from '../platform/MediaFiles';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';
import { AmbientBackdrop } from './AmbientBackdrop';
import { GifViewer } from './GifViewer';
import { animationPlayback } from '../core/AnimationMedia';
import { ContentScope } from '../core/ContentProtection';
import { SavedAnimationAdditionPanel } from './SavedAnimationAdditionPanel';

@Component
export struct MediaViewer {
  @Prop @Watch('syncPrivacy') media: MediaSummary;
  onClose: () => void = () => {};
  @Prop closeLabel: string = '返回聊天';
  @Prop initialPosition: number = 0;
  @Prop canPrevious: boolean = false;
  @Prop canNext: boolean = false;
  onPrevious: () => void = () => {};
  onNext: () => void = () => {};
  @State private zoom: number = 1;
  @State private loaded: boolean = false;
  @State private prepared: boolean = false;
  @State private playing: boolean = false;
  @State private playbackTime: number = 0;
  @State private duration: number = 0;
  @State private videoSource: string = '';
  @State private errorText: string = '';
  @State private savedText: string = '';
  @State private saving: boolean = false;
  @State private immersive: boolean = false;
  @State private compact: boolean = false;
  @State private landscape: boolean = false;
  @State private seeking: boolean = false;
  @State private addingAnimation: boolean = false;
  @State private seekTime: number = 0;
  @State private playbackRate: string = '1.0';
  private initialSeekApplied: boolean = false;
  private controller: VideoController = new VideoController();
  private active: boolean = false;
  private contentScope: ContentScope | undefined;
  private syncPrivacy(): void { this.contentScope?.update([this.media.canSave === true ? this.media.sourceChatId || 0 : 0]); }
  private isMoving(): boolean { return this.media.kind === 'video' || animationPlayback(this.media) === 'mp4'; }
  private pinchStart: number = 1;
  private pauseHandler: () => void = () => { this.pause(); };
  private panelGlass: GlassStyle = new GlassStyle(true, false, 30);
  private buttonGlass: GlassStyle = new GlassStyle(true, true, 22);

  aboutToAppear(): void {
    this.active = true;
    this.contentScope = AppSession.content?.open(); this.syncPrivacy();
    AppSession.mediaPause = this.pauseHandler;
    AppSession.windowTone(true);
    if (this.isMoving()) {
      AppSession.music?.pause();
      try { this.videoSource = MediaFiles.uri(this.media.file.path); }
      catch (_) { this.errorText = '无法打开本地视频，请返回后重试下载。'; }
    }
  }
  private pause(): void {
    try { if (this.prepared && this.playing) this.controller.pause(); } catch (_) {}
  }
  aboutToDisappear(): void {
    this.active = false;
    this.contentScope?.close();
    if (AppSession.mediaPause === this.pauseHandler) AppSession.mediaPause = undefined;
    try { if (this.prepared) this.controller.stop(); } catch (_) {}
    AppSession.windowTone(false);
    AppSession.defaultOrientation();
  }
  private play(restart: boolean = false): void {
    if (!this.active || !this.prepared || this.errorText) return;
    try {
      if (restart || this.playbackTime >= this.duration) this.controller.setCurrentTime(0, SeekMode.Accurate);
      this.controller.start();
    } catch (_) { this.errorText = '无法启动播放，请返回后重新打开视频。'; }
  }
  private seek(value: number, mode: SliderChangeMode): void {
    if (!this.prepared || !Number.isFinite(value)) return;
    this.seekTime = Math.max(0, Math.min(this.duration, value));
    this.seeking = mode === SliderChangeMode.Begin || mode === SliderChangeMode.Moving;
    if (mode === SliderChangeMode.End || mode === SliderChangeMode.Click) {
      try { this.playbackTime = this.seekTime; this.controller.setCurrentTime(this.seekTime, SeekMode.Accurate); }
      catch (_) { this.errorText = '跳转播放位置失败，请重试。'; }
    }
  }
  private skip(offset: number): void {
    if (!this.prepared || this.errorText) return;
    const target = Math.max(0, Math.min(this.duration, this.playbackTime + offset));
    try { this.controller.setCurrentTime(target, SeekMode.Accurate); }
    catch (_) { this.errorText = '跳转播放位置失败，请重试。'; }
  }
  private cycleSpeed(): void {
    if (!this.prepared || this.errorText) return;
    const extended = typeof deviceInfo.apiAvailable === 'function' ? deviceInfo.apiAvailable(22) : deviceInfo.sdkApiVersion >= 22;
    const rates = extended ? ['1.0', '1.25', '1.5', '1.75', '2.0', '0.5', '0.75'] : ['1.0', '1.25', '1.75', '2.0', '0.75'];
    this.playbackRate = rates[(rates.indexOf(this.playbackRate) + 1) % rates.length];
  }
  private async rotateVideo(): Promise<void> {
    try {
      await AppSession.mainWindow?.setPreferredOrientation(this.landscape ? window.Orientation.PORTRAIT : window.Orientation.LANDSCAPE);
    } catch (_) { this.savedText = '当前窗口无法切换方向'; }
  }
  private time(value: number): string {
    const seconds = Math.max(0, Math.floor(value));
    return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
  }
  private videoStatus(): string {
    if (this.errorText) return '无法播放此视频';
    if (!this.prepared) return '正在准备视频…';
    return `${this.playing ? '播放中' : this.playbackTime >= this.duration ? '播放结束' : '已暂停'} · ${this.playbackTime.toFixed(1)} / ${this.duration.toFixed(1)} 秒`;
  }
  private async save(): Promise<void> {
    if (this.saving) return;
    this.pause(); this.saving = true; this.savedText = '';
    try {
      const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
      const saved = await MediaFiles.save(context, this.media);
      if (this.active) this.savedText = saved ? '已保存到所选位置' : '已取消保存';
    } catch (error) { if (this.active) this.savedText = `保存失败：${(error as Error).message}`; }
    finally { if (this.active) this.saving = false; }
  }

  @Builder private mediaCanvas() {
    Stack() {
      if (this.media.kind === 'photo') {
        Image(MediaFiles.uri(this.media.file.path)).objectFit(ImageFit.Contain).width('100%').height('100%')
          .autoResize(true).scale({ x: this.zoom, y: this.zoom })
          .onComplete(() => { this.loaded = true; })
          .onError(() => { this.errorText = '图片无法解码，文件可能损坏或格式暂不支持。'; })
          .gesture(PinchGesture().onActionStart(() => { this.pinchStart = this.zoom; })
            .onActionUpdate((event: GestureEvent) => { this.zoom = Math.min(4, Math.max(1, this.pinchStart * event.scale)); }))
      } else if (this.videoSource) {
        Video({ src: this.videoSource, controller: this.controller, currentProgressRate: this.playbackRate }).width('100%').height('100%')
          .objectFit(ImageFit.Contain).autoPlay(false).controls(false).loop(this.media.kind === 'animation').muted(this.media.kind === 'animation')
            .onPrepared((event) => {
              if (!this.active) return;
              this.prepared = true; this.duration = event.duration;
              if (this.initialSeekApplied) return;
              this.initialSeekApplied = true;
              if (!Number.isInteger(this.initialPosition) || this.initialPosition < 0 || this.initialPosition >= this.duration) { this.errorText = '链接时间超出实际视频时长，请返回后刷新'; return; }
              if (this.initialPosition > 0) { try { this.controller.setCurrentTime(this.initialPosition, SeekMode.Accurate); } catch (_) { this.errorText = '无法跳转到链接时间，请返回后重试'; } }
            })
          .onStart(() => { if (this.active) this.playing = true; })
          .onPause(() => { if (this.active) this.playing = false; })
          .onFinish(() => { if (this.active && this.media.kind !== 'animation') this.playing = false; })
          .onUpdate((event) => { if (this.active) this.playbackTime = event.time; })
          .onSeeked((event) => { if (this.active) { this.playbackTime = event.time; this.seeking = false; } })
          .onError(() => { if (this.active) { this.playing = false; this.errorText = '视频播放失败，文件可能损坏或格式暂不支持。'; } })
      }
    }.width('100%').height('100%').clip(true)
  }

  @Builder private viewerHeader() {
    Row({ space: 12 }) {
      Button(this.closeLabel, { type: ButtonType.Capsule }).id('media-viewer-back').height(44).fontSize(12).fontColor('#ECF4FF')
        .attributeModifier(this.buttonGlass).borderRadius(22).clip(true).onClick(() => { this.pause(); this.onClose(); })
      Column({ space: 3 }) {
        Text(this.media.kind === 'photo' ? '图片预览' : this.media.kind === 'animation' ? this.isMoving() ? '动图 · 静音循环' : 'GIF 文件' : '视频播放').fontSize(17).fontWeight(FontWeight.Medium).fontColor('#F3F7FF').maxLines(1)
        Text(`${this.media.width} × ${this.media.height} · ${formatBytes(this.media.file.size)}`).fontSize(10).fontColor('#A6B8D0')
          .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
      }.alignItems(HorizontalAlign.Start).layoutWeight(1)
      if (this.isMoving()) {
        Button(this.landscape ? '竖屏' : '横屏', { type: ButtonType.Capsule }).height(44).fontSize(12).fontColor('#DDEBFC')
          .attributeModifier(this.buttonGlass).borderRadius(22).clip(true).onClick(() => this.rotateVideo())
        Button(this.immersive ? '显示控制' : '沉浸', { type: ButtonType.Capsule }).height(44).fontSize(12).fontColor('#DDEBFC')
          .attributeModifier(this.buttonGlass).borderRadius(22).clip(true).onClick(() => {
            this.getUIContext().animateTo({ duration: 220, curve: Curve.EaseInOut }, () => { this.immersive = !this.immersive; });
          })
      }
    }.width('100%')
  }

  @Builder private saveButton() {
    Button({ type: ButtonType.Capsule }) {
      Row({ space: 6 }) {
        Image($r('app.media.ic_download')).width(16).height(16)
        Text(this.saving ? '保存中…' : this.media.canSave === true ? '保存到文件' : '不允许保存').fontSize(12).fontColor('#E8F2FF')
      }
    }.id('media-viewer-save').height(44).enabled(!this.saving && this.media.canSave === true).attributeModifier(this.buttonGlass).borderRadius(22).clip(true).onClick(() => this.save())
      .accessibilityText(this.saving ? '保存中' : this.media.canSave === true ? '保存到文件' : '此消息不允许保存到应用外')
  }

  @Builder private controlsPanel() {
    Column({ space: this.compact ? 6 : 12 }) {
      if (this.errorText) { Text(this.errorText).fontSize(12).fontColor('#FFB4A9').width('100%') }
      if (this.isMoving()) {
        Row() {
          Text(this.videoStatus()).fontSize(11).fontColor('#BECEE3').layoutWeight(1).id('video-status')
          Text(this.media.kind === 'animation' ? '静音循环 · 手动播放' : '本地视频').id('moving-format').fontSize(10).fontColor('#8EA8C9')
        }.width('100%')
        Row({ space: 8 }) {
          Button('后退 10 秒').id('video-skip-back').fontSize(11).height(36).fontColor('#D7E7FC').layoutWeight(1).attributeModifier(this.buttonGlass)
            .enabled(this.prepared && !this.errorText && this.playbackTime > 0).onClick(() => this.skip(-10))
          Button(`${Number(this.playbackRate)}×`).id('video-speed').fontSize(12).height(36).width(70).fontColor('#B5D8FF').attributeModifier(this.buttonGlass)
            .enabled(this.prepared && !this.errorText).accessibilityText(`播放速度 ${this.playbackRate} 倍，点击切换`).onClick(() => this.cycleSpeed())
          Button('前进 10 秒').id('video-skip-forward').fontSize(11).height(36).fontColor('#D7E7FC').layoutWeight(1).attributeModifier(this.buttonGlass)
            .enabled(this.prepared && !this.errorText && this.playbackTime < this.duration).onClick(() => this.skip(10))
        }.width('100%')
        Row({ space: 8 }) {
          Text(this.time(this.seeking ? this.seekTime : this.playbackTime)).fontSize(11).fontColor('#D7E7FC').width(36)
          Slider({ value: this.seeking ? this.seekTime : this.playbackTime, min: 0, max: Math.max(1, this.duration), step: 0.1 })
            .layoutWeight(1).height(26).blockColor('#EEF6FF').selectedColor('#9BCBFF').trackColor('#35FFFFFF')
            .trackThickness(3).enabled(this.prepared && !this.errorText).onChange((value, mode) => this.seek(value, mode))
            .accessibilityText('视频进度').id('video-seek')
          Text(this.time(this.duration)).fontSize(11).fontColor('#A6B8D0').width(36)
        }.width('100%')
        Row({ space: 8 }) {
          Button('从头播放').fontSize(12).height(44).fontColor('#D7E7FC').backgroundColor('#1FFFFFFF')
            .layoutWeight(1).enabled(this.prepared && !this.errorText).onClick(() => this.play(true))
          Button() {
            Row({ space: 8 }) {
              Image(this.playing ? $r('app.media.ic_pause') : $r('app.media.ic_play')).width(19).height(19)
              Text(this.playing ? '暂停' : '播放').fontSize(14).fontWeight(FontWeight.Medium).fontColor(Color.White)
            }
          }.id('video-toggle').height(48).width(106).backgroundColor('#517FE5').border({ width: 1, color: '#669CC6FF' })
            .shadow({ radius: 12, color: '#335887FF', offsetY: 3 }).enabled(this.prepared && !this.errorText)
            .onClick(() => { if (this.playing) this.pause(); else this.play(); })
            .accessibilityText(this.playing ? '暂停' : '播放')
          this.saveButton()
        }.width('100%')
      } else if (this.media.kind === 'animation') {
        Text('GIF 文件已下载，本版暂不支持 GIF 预览').id('animation-gif-unsupported').fontSize(14).fontColor('#D7E7FC').width('100%')
        Text('文件保留在应用缓存；只有原消息允许时才能保存到文件。').fontSize(12).fontColor('#AFC2DC').width('100%')
        this.saveButton()
      } else {
        Row() {
          Text(this.errorText ? '无法加载此图片' : this.loaded ? '图片已加载' : '正在加载图片…').fontSize(11).fontColor('#BECEE3').layoutWeight(1)
          Text(`${Math.round(this.zoom * 100)}%`).fontSize(13).fontColor('#ECF4FF')
        }.width('100%')
        Row({ space: 8 }) {
          Button('缩小').fontSize(12).height(44).layoutWeight(1).fontColor('#E8F2FF').backgroundColor('#1FFFFFFF')
            .enabled(this.zoom > 1).onClick(() => { this.zoom = Math.max(1, this.zoom - 0.5); })
          Button('放大').fontSize(12).height(44).layoutWeight(1).fontColor('#E8F2FF').backgroundColor('#1FFFFFFF')
            .enabled(this.zoom < 4).onClick(() => { this.zoom = Math.min(4, this.zoom + 0.5); })
          this.saveButton()
        }.width('100%')
      }
      if (this.savedText) { Text(this.savedText).fontColor(this.savedText.startsWith('保存失败') ? '#FFB4A9' : '#99E1C6').fontSize(11).width('100%') }
      if (this.media.kind === 'animation' && this.media.mimeType === 'video/mp4' && this.media.canSave === true && this.media.sourceChatId && this.media.sourceMessageId) {
        Button('添加到保存的动图').id('media-animation-add').height(44).width('100%').fontSize(12).fontColor('#E8F2FF')
          .attributeModifier(this.buttonGlass).onClick(() => { this.pause(); this.addingAnimation = true; })
      }
      if (this.canPrevious || this.canNext) {
        Row({ space: 12 }) {
          Button('上一项').id('media-previous').enabled(this.canPrevious).layoutWeight(1).onClick(() => { this.pause(); this.onPrevious(); })
          Button('下一项').id('media-next').enabled(this.canNext).layoutWeight(1).onClick(() => { this.pause(); this.onNext(); })
        }.width('100%')
      }
      if (this.media.caption && !this.compact) {
        Text(this.media.caption).maxLines(2).textOverflow({ overflow: TextOverflow.Ellipsis }).fontSize(12).fontColor('#AFC2DC').width('100%')
      }
    }.padding(this.compact ? 12 : 18).width('100%').attributeModifier(this.panelGlass)
  }

  build() {
    Stack() {
    if (animationPlayback(this.media) === 'gif') {
      GifViewer({ media: this.media, closeLabel: this.closeLabel, onClose: this.onClose, canPrevious: this.canPrevious, canNext: this.canNext, onPrevious: this.onPrevious, onNext: this.onNext }).enabled(!this.addingAnimation)
    } else {
    Stack() {
      AmbientBackdrop({ dark: true })
      this.mediaCanvas()
      Column() {
        this.viewerHeader()
        Blank().layoutWeight(1)
        if (!this.immersive || this.media.kind === 'photo') { this.controlsPanel() }
      }.padding(this.compact ? 12 : 16).width('100%').height('100%').constraintSize({ maxWidth: 680 })
        .hitTestBehavior(HitTestMode.Transparent).enabled(!this.addingAnimation)
    }.width('100%').height('100%')
      .onSizeChange((oldSize: SizeOptions, newSize: SizeOptions) => {
        this.compact = Number(newSize.height) < 500;
        this.landscape = Number(newSize.width) > Number(newSize.height);
      })
    }
    if (this.addingAnimation) { SavedAnimationAdditionPanel({ media: this.media, onClose: () => { this.addingAnimation = false; } }) }
    }.width('100%').height('100%')
  }
}
