import { image } from '@kit.ImageKit';
import { common } from '@kit.AbilityKit';
import { EphemeralPhotos, EphemeralSnapshot, emptyEphemeral } from '../core/EphemeralPhotos';
import { ContentScope } from '../core/ContentProtection';
import { NativePrivatePhoto } from '../platform/PrivatePhoto';
import { NativePrivatePlayer } from '../platform/PrivatePlayer';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';

@Component
export struct EphemeralPhotoPanel {
  @Prop chatId: number = 0;
  @Prop messageId: number = 0;
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: EphemeralSnapshot = emptyEphemeral();
  @State private frame: image.PixelMap | undefined = undefined;
  @State private revealed: boolean = false;
  @State private acting: boolean = false;
  @State private error: string = '';
  private actor: EphemeralPhotos | undefined;
  private renderer: NativePrivatePhoto | undefined;
  private player: NativePrivatePlayer | undefined;
  private surfaceController: XComponentController = new XComponentController();
  private surfaceId: string = '';
  private content: ContentScope | undefined;
  private active: boolean = false;
  private unsubscribers: (() => void)[] = [];
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.actor = AppSession.current?.ephemeralPhotos;
    this.content = AppSession.content?.open(); this.content?.update([0]);
    if (this.actor) this.unsubscribers.push(this.actor.subscribe(() => this.refresh()));
    this.unsubscribers.push(AppSession.privacy.subscribe(() => this.refresh()));
    this.onBackHandler(() => this.leave()); this.refresh();
  }
  aboutToDisappear(): void {
    this.active = false; this.frame = undefined; this.unsubscribers.forEach(fn => fn()); this.actor?.suspend(); this.content?.close(); this.onBackHandler(undefined);
  }
  private refresh(): void {
    if (!this.active) return;
    this.state = this.actor?.snapshot() || emptyEphemeral();
    this.revealed = AppSession.visible && AppSession.current?.ephemeralPhotos === this.actor && AppSession.privacy.snapshot().canRevealProtected;
    this.frame = this.revealed && this.state.phase === 'viewing' ? this.renderer?.frame() : undefined;
    if (!this.revealed && this.actor?.hasResource() && !this.state.cleanupRequired) this.actor.suspend();
  }
  private async prepare(): Promise<void> {
    const actor = this.actor, service = AppSession.current;
    if (!actor || !service || !this.active || !this.revealed || this.acting || this.state.busy || actor.hasResource()) return;
    this.acting = true; this.error = '';
    try {
      await actor.inspect(this.chatId, this.messageId);
      if (!this.active || !this.revealed || AppSession.current !== service) throw new Error();
      const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
      const root = service.synthetic ? `${context.filesDir}/media-demo` : service.mediaDirectory;
      if (actor.snapshot().kind === 'photo') {
        this.renderer = new NativePrivatePhoto(root); await actor.prepare(this.renderer);
      } else {
        await AppSession.music?.stop();
        const scope = actor.snapshot().scope;
        if (actor.snapshot().kind !== 'voice') {
          for (let attempt = 0; attempt < 40 && !this.surfaceId && this.active && this.revealed; ++attempt) await new Promise<void>(resolve => setTimeout(resolve, 50));
          if (!this.surfaceId) throw new Error();
        }
        if (!this.active || !this.revealed || actor.snapshot().scope !== scope || AppSession.current !== service) throw new Error();
        this.player = new NativePrivatePlayer(root, this.surfaceId, () => { if (actor.snapshot().scope === scope) actor.suspend(); });
        await actor.prepare(this.player);
      }
    } catch (_) { if (this.active) this.error = '媒体未准备完成，请先关闭并清理后再核对来源。'; }
    finally { if (this.active) { this.acting = false; this.refresh(); } }
  }
  private async open(): Promise<void> {
    if (!this.actor || !this.revealed || this.acting || this.state.busy) return;
    this.acting = true; this.error = '';
    try { await this.actor.open(); }
    catch (_) { if (this.active) this.error = '未能确认打开，请关闭并清理。不要重复打开同一条消息。'; }
    finally { if (this.active) { this.acting = false; this.refresh(); } }
  }
  private async leave(): Promise<void> {
    if (this.acting || this.state.busy) return;
    this.acting = true; this.frame = undefined; this.error = '';
    try { await this.actor?.close(); if (this.active) this.onClose(); }
    catch (_) { if (this.active) this.error = '查看已隐藏，清理尚未确认，请重试；原生句柄关闭不明时需重新启动后检查。'; }
    finally { if (this.active) { this.acting = false; this.refresh(); } }
  }
  build() {
    Column({ space: 12 }) {
      Row() {
        Button(this.state.cleanupRequired ? '重试清理' : '关闭并清理').id('ephemeral-photo-close').enabled(!this.acting && !this.state.busy)
          .fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.leave())
        Text('一次性媒体').fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.width('100%').padding(10).attributeModifier(this.glass)
      if (this.demo) { Text('离线合成样例 · 不代表真实销毁或原生播放已验收').fontSize(12).fontColor('#A16E31').width('100%') }
      if (this.error || this.state.error) { Text(this.error || this.state.error).fontSize(13).fontColor('#B44739').width('100%') }
      if (this.revealed && ['video', 'videoNote'].includes(this.state.kind) && ['ready', 'prepared', 'opening', 'viewing'].includes(this.state.phase)) {
        Stack() {
          XComponent({ type: XComponentType.SURFACE, controller: this.surfaceController }).enableSecure(true)
            .onLoad(() => { this.surfaceId = this.surfaceController.getXComponentSurfaceId(); })
            .onDestroy(() => { this.surfaceId = ''; this.player?.hide(); this.actor?.suspend(); })
          if (this.state.phase !== 'viewing') { Column() { Text('打开后开始播放').fontColor('#FFFFFF') }.width('100%').height('100%').justifyContent(FlexAlign.Center).backgroundColor('#101822') }
        }.width(this.state.kind === 'videoNote' ? 260 : '100%').height(this.state.kind === 'videoNote' ? 260 : '48%')
          .backgroundColor('#101822').borderRadius(this.state.kind === 'videoNote' ? 130 : 18).clip(true)
      }
      if (this.frame && this.revealed) {
        Image(this.frame).id('ephemeral-photo-image').objectFit(ImageFit.Contain).width('100%').layoutWeight(1).draggable(false)
          .onError(() => { this.frame = undefined; this.error = '图片绘制未确认，已结束本次查看'; this.actor?.suspend(); })
        Text(`本次查看剩余 ${this.state.remaining} 秒`).id('ephemeral-photo-remaining').fontSize(14).fontColor('#62758E')
      } else {
        Blank().layoutWeight(1)
        Text(!this.revealed ? '窗口保护确认前，内容保持隐藏' : this.state.cleanupRequired ? '受限查看已隐藏，资源清理未确认' : this.state.phase === 'prepared' ?
          this.state.immediate ? `一次查看 · 关闭后不可再次打开，本次最长 ${this.state.seconds} 秒` : `打开后开始 ${this.state.seconds} 秒计时` :
          this.state.phase === 'closed' ? '本次查看已结束' : '内容不会进入普通播放器或导出入口').fontSize(16).fontColor('#62758E').textAlign(TextAlign.Center)
        if (this.state.phase === 'viewing') { Text(`正在${this.state.kind === 'voice' ? '收听语音' : '播放'} · 剩余 ${this.state.remaining} 秒`).fontColor('#187CFF').fontSize(16) }
        if (this.acting || this.state.busy) { LoadingProgress().width(32).height(32) }
        if (this.state.phase === 'prepared') {
          Button('打开并开始本次查看').id('ephemeral-photo-open').enabled(this.revealed && !this.acting && !this.state.busy).onClick(() => this.open())
        } else if (!this.actor?.hasResource() && !['error', 'closed', 'cleanup'].includes(this.state.phase)) {
          Button('核对并准备媒体').id('ephemeral-photo-prepare').enabled(this.revealed && !this.acting && !this.state.busy).onClick(() => this.prepare())
        }
        Blank().layoutWeight(1)
      }
      Text('失去窗口保护、进入后台、退出或计时结束后隐藏并释放本次查看资源。').fontSize(11).fontColor('#8996A7').textAlign(TextAlign.Center)
    }.padding(14).width('100%').height('100%')
  }
}
