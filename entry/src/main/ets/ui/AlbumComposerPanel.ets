import { AlbumComposer, AlbumSnapshot, emptyAlbum } from '../core/AlbumComposer';
import { formatBytes } from '../core/Models';
import { OutgoingAttachment } from '../core/OutgoingAttachment';
import { ContentScope } from '../core/ContentProtection';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';

@Component
export struct AlbumComposerPanel {
  @Prop chatId: number = 0;
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: AlbumSnapshot = emptyAlbum();
  @State private revealed: boolean = false;
  @State private acting: boolean = false;
  @State private error: string = '';
  private actor: AlbumComposer | undefined;
  private active: boolean = false;
  private bound: boolean = false;
  private content: ContentScope | undefined;
  private unsubscribers: (() => void)[] = [];
  private input: TextAreaController = new TextAreaController();
  private glass: GlassStyle = new GlassStyle(false, false, 24);
  aboutToAppear(): void {
    this.active = true; this.actor = AppSession.current?.albums;
    this.content = AppSession.content?.open(); this.content?.update([0]);
    if (this.actor) this.unsubscribers.push(this.actor.subscribe(() => this.refresh()));
    this.unsubscribers.push(AppSession.privacy.subscribe(() => this.refresh()));
    this.onBackHandler(() => this.leave());
    try { if (this.actor) { this.actor.open(this.chatId); this.bound = true; } } catch (_) { this.error = '请先返回原聊天处理已有相册，或确认此会话可发送媒体。'; }
    this.refresh();
  }
  aboutToDisappear(): void { this.active = false; this.input.stopEditing(); if (this.bound) this.actor?.suspend(); this.unsubscribers.forEach(fn => fn()); this.content?.close(); this.onBackHandler(undefined); }
  private refresh(): void {
    if (!this.active) return;
    this.revealed = this.bound && this.actor?.snapshot().chatId === this.chatId && AppSession.visible && AppSession.current?.albums === this.actor && AppSession.privacy.snapshot().canRevealProtected;
    this.state = this.revealed ? this.actor?.snapshot() || emptyAlbum() : emptyAlbum();
    if (!this.revealed && this.bound) this.actor?.suspend();
  }
  private async add(kind: string, sample: boolean): Promise<void> {
    const actor = this.actor, files = AppSession.attachments, service = AppSession.current;
    if (!actor || !files || !this.revealed || this.acting || this.state.busy || this.state.phase !== 'editing') return;
    this.acting = true; this.error = ''; this.input.stopEditing(); const scope = actor.snapshot().scope;
    let selected: OutgoingAttachment[] = [];
    try {
      selected = sample ? [await files.demo(kind)] : await files.pickAlbum(kind, 10 - this.state.files.length);
      if (!this.active || !this.revealed || AppSession.current !== service || actor.snapshot().scope !== scope) throw new Error();
      if (selected.length) actor.add(selected); selected = [];
    } catch (_) { if (this.active) this.error = '附件尚未加入，请检查大小、格式和剩余数量；未提交文件可在存储设置核对。'; }
    finally { for (const file of selected) await files.release(file).catch(() => undefined); if (this.active) { this.acting = false; this.refresh(); } }
  }
  private async remove(index: number): Promise<void> {
    if (!this.actor || !this.revealed || this.acting || this.state.busy) return;
    this.acting = true; this.error = '';
    try { await this.actor.remove(index); } catch (_) { this.error = '附件移除未确认，请重试。'; }
    finally { this.acting = false; this.refresh(); }
  }
  private move(index: number, direction: number): void { try { this.actor?.move(index, direction); } catch (_) { this.error = '当前不能调整相册顺序'; } }
  private async send(): Promise<void> {
    if (!this.actor || !this.revealed || this.acting || this.state.busy) return;
    this.acting = true; this.error = ''; this.input.stopEditing();
    try { await this.actor.send(); } catch (_) { if (this.active) this.error = '相册操作未完成，请查看状态提示后核对。'; }
    finally { if (this.active) { this.acting = false; this.refresh(); } }
  }
  private async leave(): Promise<void> {
    if (this.acting || this.state.busy) return;
    this.input.stopEditing(); this.acting = true;
    try { if (this.bound) await this.actor?.close(); if (this.active) this.onClose(); }
    catch (_) { if (this.active) this.error = '附件清理未确认，请重试关闭'; }
    finally { if (this.active) { this.acting = false; this.refresh(); } }
  }
  build() {
    Column({ space: 10 }) {
      Row() {
        Button(this.state.phase === 'uncertain' ? '返回会话核对' : '关闭相册').enabled(!this.acting && !this.state.busy).onClick(() => this.leave()).backgroundColor(Color.Transparent).fontColor('#187CFF')
        Text('发送相册').fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.width('100%').padding(8).attributeModifier(this.glass)
      if (this.error && !this.revealed) { Text(this.error).fontColor('#B44739').fontSize(13) }
      if (!this.revealed) { Text('窗口保护确认前保持隐藏').fontColor('#62758E') }
      else {
        Text(`发送到 ${this.state.title} · ${this.state.files.length}/10 项`).fontColor('#41638C').fontSize(14)
        if (this.demo) { Text('离线合成上传，不代表真实 Telegram 相册已验收').fontColor('#A16E31').fontSize(12) }
        if (this.error || this.state.error) { Text(this.error || this.state.error).fontColor('#B44739').fontSize(13) }
        if (this.state.phase === 'sent') { Text('相册已提交，可返回聊天查看各条上传状态').fontColor('#187CFF').fontSize(16) }
        Scroll() {
          Column({ space: 8 }) {
            ForEach(this.state.files, (file: OutgoingAttachment, index: number) => {
              Row({ space: 6 }) {
                Text(`${index + 1}. ${file.kind === 'photo' ? '图片' : '视频'} · ${file.fileName}`).fontSize(13).fontColor('#41638C').maxLines(2).layoutWeight(1)
                Text(formatBytes(file.size)).fontSize(11).fontColor('#718298')
                Button('↑').width(30).fontSize(14).enabled(!this.acting && !this.state.busy && this.state.phase === 'editing' && index > 0).onClick(() => this.move(index, -1))
                Button('↓').width(30).fontSize(14).enabled(!this.acting && !this.state.busy && this.state.phase === 'editing' && index + 1 < this.state.files.length).onClick(() => this.move(index, 1))
                Button('移除').fontSize(12).enabled(!this.acting && !this.state.busy && this.state.phase === 'editing').onClick(() => this.remove(index))
              }.padding(10).width('100%').attributeModifier(this.glass)
            }, (file: OutgoingAttachment) => file.path)
          }.width('100%')
        }.layoutWeight(1).width('100%')
        if (this.state.phase === 'editing') {
          Row({ space: 8 }) {
            Button('批量选图片').fontSize(12).enabled(!this.acting && !this.state.busy && this.state.files.length < 10).onClick(() => this.add('photo', false))
            Button('批量选视频').fontSize(12).enabled(!this.acting && !this.state.busy && this.state.files.length < 10).onClick(() => this.add('video', false))
          }
          if (this.demo) { Row({ space: 8 }) {
            Button('演示图片').fontSize(12).enabled(!this.acting && !this.state.busy && this.state.files.length < 10).onClick(() => this.add('photo', true))
            Button('演示视频').fontSize(12).enabled(!this.acting && !this.state.busy && this.state.files.length < 10).onClick(() => this.add('video', true))
          } }
          TextArea({ text: this.state.caption, placeholder: '相册说明（放在第一条）', controller: this.input }).maxLength(1024).height(90)
            .enabled(!this.acting && !this.state.busy).onChange((value: string) => { try { this.actor?.setCaption(value); } catch (_) { this.error = '说明文字未更新'; } })
          Button('确认发送相册').id('album-send').width('100%').enabled(!this.acting && !this.state.busy && this.state.files.length >= 2).onClick(() => this.send())
        }
        if (this.acting || this.state.busy) { LoadingProgress().width(30).height(30) }
      }
      Text('照片和视频可混排，2–10 项；主聊天草稿保持原样。').fontSize(11).fontColor('#8996A7')
    }.padding(14).width('100%').height('100%')
  }
}
