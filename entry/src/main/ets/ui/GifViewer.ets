import { common } from '@kit.AbilityKit';
import { MediaSummary, formatBytes } from '../core/Models';
import { GifDecodeLease } from '../core/GifDecodeLease';
import { NativeGifBatch, GifDecoder } from '../platform/GifFrames';
import { MediaFiles } from '../platform/MediaFiles';
import { AppSession } from '../platform/AppSession';
import { TelegramService } from '../core/TelegramService';
import { GlassStyle } from './GlassStyle';
import { AmbientBackdrop } from './AmbientBackdrop';

@Component
export struct GifViewer {
  @Prop media: MediaSummary;
  @Prop closeLabel: string = '返回聊天';
  onClose: () => void = () => {};
  @Prop canPrevious: boolean = false;
  @Prop canNext: boolean = false;
  onPrevious: () => void = () => {};
  onNext: () => void = () => {};
  @State private images: ImageFrameInfo[] = [];
  @State private loadedEpoch: number = 0;
  @State private loading: boolean = true;
  @State private error: string = '';
  @State private saving: boolean = false;
  @State private notice: string = '';
  @State private playbackState: AnimationStatus = AnimationStatus.Initial;
  @State private playing: boolean = false;
  @State private repeats: number = 0;
  @State private cycle: number = 0;
  @State private decodedWidth: number = 0;
  @State private decodedHeight: number = 0;
  @State private fitWidth: number = 1;
  @State private fitHeight: number = 1;
  private canvasWidth: number = 1;
  private canvasHeight: number = 1;
  private active: boolean = false;
  private owner: TelegramService | undefined;
  private lease: GifDecodeLease<NativeGifBatch> | undefined;
  private epoch: number = 0;
  private pauseHandler: () => void = () => { this.pause(); };
  private glass: GlassStyle = new GlassStyle(true, false, 30);
  private button: GlassStyle = new GlassStyle(true, true, 22);
  aboutToAppear(): void {
    this.active = true; this.owner = AppSession.current;
    this.lease = new GifDecodeLease<NativeGifBatch>(() => this.active && this.owner !== undefined && this.owner === AppSession.current);
    AppSession.mediaPause = this.pauseHandler; AppSession.music?.pause(); this.load();
  }
  aboutToDisappear(): void {
    this.active = false; ++this.epoch; this.pause(); this.images = [];
    if (AppSession.mediaPause === this.pauseHandler) AppSession.mediaPause = undefined;
    this.lease?.close().catch(() => {}); this.lease = undefined; this.owner = undefined;
  }
  private pause(): void { this.playbackState = AnimationStatus.Paused; if (!this.images.length) this.playing = false; }
  private fit(): void {
    if (!this.decodedWidth || !this.decodedHeight) return;
    const scale = Math.min(4, this.canvasWidth / this.decodedWidth, this.canvasHeight / this.decodedHeight);
    this.fitWidth = Math.max(1, this.decodedWidth * scale); this.fitHeight = Math.max(1, this.decodedHeight * scale);
  }
  private async load(): Promise<void> {
    const epoch = ++this.epoch, lease = this.lease, decoder = new GifDecoder(this.media.file.path);
    this.pause(); this.images = []; this.playing = false; this.loading = true; this.error = ''; this.notice = ''; this.repeats = 0;
    try {
      if (!lease || this.media.kind !== 'animation' || this.media.mimeType !== 'image/gif' || !this.media.file.completed) throw new Error('格式无效');
      const result = await lease.acquire(() => decoder.inspect(), plan => decoder.decode(plan));
      if (!this.active || epoch !== this.epoch || !lease.current(result.scope)) return;
      this.images = result.batch.maps.map((map, index) => { return { src: map, duration: result.plan.delays[index] } as ImageFrameInfo; });
      this.loadedEpoch = epoch; this.decodedWidth = result.plan.width; this.decodedHeight = result.plan.height; this.cycle = result.plan.duration;
      this.playbackState = AnimationStatus.Initial; this.fit();
    } catch (_) { if (this.active && epoch === this.epoch) this.error = '此 GIF 暂时无法预览，可返回重新下载或保存文件'; }
    finally { try { await decoder.close(); } catch (_) {} if (this.active && epoch === this.epoch) this.loading = false; }
  }
  private async save(): Promise<void> {
    if (this.saving) return; this.pause(); this.saving = true; this.notice = '';
    try { const context = this.getUIContext().getHostContext() as common.UIAbilityContext; const saved = await MediaFiles.save(context, this.media); if (this.active) this.notice = saved ? '已保存到所选位置' : '已取消保存'; }
    catch (_) { if (this.active) this.notice = '保存失败，请返回检查原消息权限'; }
    finally { if (this.active) this.saving = false; }
  }
  @Builder private animationCanvas(frames: ImageFrameInfo[], scope: number) {
    ImageAnimator().images(frames).state(this.playbackState).fixedSize(true).iterations(-1).fillMode(FillMode.Forwards)
              .width(this.fitWidth).height(this.fitHeight).id('gif-animator')
              .onStart(() => { if (this.active && scope === this.epoch && this.playbackState === AnimationStatus.Running) this.playing = true; })
              .onPause(() => { if (this.active && scope === this.epoch) this.playing = false; })
              .onRepeat(() => { if (this.active && scope === this.epoch && this.playbackState === AnimationStatus.Running) ++this.repeats; })
              .onCancel(() => { if (this.active && scope === this.epoch) this.playing = false; })
              .onFinish(() => { if (this.active && scope === this.epoch) this.playing = false; })
  }
  @Builder private collectionHint() {
    if (this.media.canSave === true && this.media.sourceChatId && this.media.sourceMessageId) {
      Text('仅支持将MP4动图添加到收藏；原始GIF可继续浏览或保存文件。').id('gif-collection-format-limit').fontSize(12).fontColor('#AFC2DC').width('100%')
    }
  }
  build() {
    Stack() {
      AmbientBackdrop({ dark: true })
      Column({ space: 16 }) {
        Row({ space: 12 }) {
          Button(this.closeLabel).id('media-viewer-back').height(44).fontColor('#E8F2FF').attributeModifier(this.button).onClick(() => { this.pause(); this.onClose(); })
          Column({ space: 4 }) {
            Text('GIF 动图').id('gif-viewer-title').fontSize(19).fontWeight(FontWeight.Medium).fontColor('#F3F7FF').width('100%')
            Text(`${this.media.width} × ${this.media.height} · ${formatBytes(this.media.file.size)}`).fontSize(11).fontColor('#A6B8D0').width('100%')
          }.layoutWeight(1).alignItems(HorizontalAlign.Start)
        }.width('100%')
        Stack() {
          if (this.images.length) {
            ForEach([this.loadedEpoch], (scope: number) => { this.animationCanvas(this.images, scope) }, (scope: number) => `${scope}`)
          }
          if (this.loading) { LoadingProgress().width(38).height(38) }
        }.width('100%').layoutWeight(1).clip(true).onSizeChange((_old: SizeOptions, size: SizeOptions) => { this.canvasWidth = Number(size.width); this.canvasHeight = Number(size.height); this.fit(); })
        Column({ space: 14 }) {
          if (this.error) { Text(this.error).id('gif-error').fontSize(13).fontColor('#FFB4A9').width('100%') }
          Text(this.loading ? '正在准备 GIF…' : this.images.length ? `${this.playing ? '播放中' : '已暂停'} · ${(this.cycle / 1000).toFixed(1)} 秒` : 'GIF 预览不可用').id('gif-status').fontSize(13).fontColor('#D7E7FC').width('100%')
          if (this.decodedWidth < this.media.width || this.decodedHeight < this.media.height) { Text('预览已缩小，保存时保留原文件').fontSize(11).fontColor('#A6B8D0').width('100%') }
          Text(`已循环 ${this.repeats} 次`).id('gif-repeat-count').fontSize(11).fontColor('#A6B8D0').width('100%')
          Row({ space: 10 }) {
            Button(this.playing ? '暂停' : '播放').id('gif-toggle').height(44).layoutWeight(1).backgroundColor('#517FE5').fontColor(Color.White).enabled(!this.loading && this.images.length > 0)
              .onClick(() => { if (this.playing) this.pause(); else this.playbackState = AnimationStatus.Running; })
            Button('重新加载').id('gif-reload').height(44).layoutWeight(1).attributeModifier(this.button).fontColor('#E8F2FF').enabled(!this.loading).onClick(() => this.load())
          }.width('100%')
          Button(this.saving ? '保存中…' : this.media.canSave === true ? '保存到文件' : '不允许保存').id('media-viewer-save').width('100%').height(44).attributeModifier(this.button).fontColor('#E8F2FF')
            .enabled(!this.saving && this.media.canSave === true).onClick(() => this.save())
          this.collectionHint()
          if (this.canPrevious || this.canNext) {
            Row({ space: 10 }) {
              Button('上一项').id('media-previous').layoutWeight(1).height(40).attributeModifier(this.button).fontColor('#E8F2FF').enabled(this.canPrevious).onClick(() => { this.pause(); this.onPrevious(); })
              Button('下一项').id('media-next').layoutWeight(1).height(40).attributeModifier(this.button).fontColor('#E8F2FF').enabled(this.canNext).onClick(() => { this.pause(); this.onNext(); })
            }.width('100%')
          }
          if (this.notice) { Text(this.notice).fontSize(12).fontColor('#AFC2DC').width('100%') }
          if (this.media.caption) { Text(this.media.caption).fontSize(12).fontColor('#AFC2DC').maxLines(2).textOverflow({ overflow: TextOverflow.Ellipsis }).width('100%') }
        }.width('100%').padding(18).attributeModifier(this.glass)
      }.width('100%').height('100%').padding(16).constraintSize({ maxWidth: 680 })
    }.width('100%').height('100%')
  }
}
