import {animationPlayback} from '../core/AnimationMedia';
import { AnimationRemovalTicket } from '../core/SavedAnimationRemoval';
import { SavedAnimations, SavedAnimationSnapshot, SavedAnimationRow, emptySavedAnimations, filterSavedAnimations } from '../core/SavedAnimations';
import { MediaSummary } from '../core/Models';
import { TelegramService } from '../core/TelegramService';
import { ContentScope } from '../core/ContentProtection';
import { AppSession } from '../platform/AppSession';
import { MediaFiles } from '../platform/MediaFiles';
import { MediaCard } from './MediaCard';
import { MediaViewer } from './MediaViewer';
import { GlassStyle } from './GlassStyle';
import {SavedAnimationSendPanel} from './SavedAnimationSendPanel';

@Component
export struct SavedAnimationsPanel {
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: SavedAnimationSnapshot = emptySavedAnimations();
  @State private query: string = '';
  @State private selected: MediaSummary | undefined = undefined;
  @State private preview: MediaSummary | undefined = undefined;
  @State private error: string = '';
  @State private notice: string = '';
  @State private removal: AnimationRemovalTicket | undefined = undefined;
  @State private removing: boolean = false;
  @State private sendingOpen: boolean = false;
  private operation: number = 0;
  private selectedScope: number = 0;
  private service: TelegramService | undefined;
  private actor: SavedAnimations | undefined;
  private content: ContentScope | undefined;
  private unsubscribe: (() => void) | undefined;
  private active: boolean = false;
  private input: TextInputController = new TextInputController();
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.service = AppSession.current; this.actor = this.service?.savedAnimations;
    this.content = AppSession.content?.open(); this.content?.update([0]);
    this.onBackHandler(() => this.back());
    this.unsubscribe = this.actor?.subscribe(() => {
      if (!this.active) return;
      this.state = this.actor!.snapshot();
      if (!this.removing && this.removal && !this.service?.savedAnimationRemoval.valid(this.removal.token)) this.removal = undefined;
      if (!this.state.active || !this.state.received || this.state.selected !== this.selected?.file.id && !(this.sendingOpen && this.state.loading)) { this.preview = undefined; this.selected = undefined; this.sendingOpen = false; }
    });
    this.refresh();
  }
  aboutToDisappear(): void {
    this.active = false; ++this.operation; this.removal = undefined; this.service?.savedAnimationRemoval.suspend(); this.input.stopEditing(); this.onBackHandler(undefined); this.unsubscribe?.();
    this.actor?.close(this.state.scope); this.content?.close(); this.preview = undefined; this.selected = undefined;
    this.actor = undefined; this.service = undefined;
  }
  private async refresh(): Promise<void> {
    if (this.state.loading || this.removing) return;
    ++this.operation; this.service?.savedAnimationRemoval.suspend(); this.removal = undefined;
    this.input.stopEditing(); this.preview = undefined; this.selected = undefined; this.error = ''; this.notice = '';
    try { await this.actor?.open(); }
    catch (_) { if (this.active) this.error = '当前无法读取保存的动图，请重新连接'; }
  }
  private back(): void {
    if(this.sendingOpen){this.sendingOpen=false;this.service?.savedAnimationSending.suspend();return;}
    this.input.stopEditing(); this.error = ''; this.notice = '';
    ++this.operation; this.service?.savedAnimationRemoval.suspend();
    if (this.removal) { this.removal = undefined; return; }
    if (this.preview) { this.preview = undefined; return; }
    if (this.selected) { this.selected = undefined; return; }
    this.actor?.close(this.state.scope); this.onClose();
  }
  private async choose(scope: number, fileId: number, open: boolean = false): Promise<void> {
    this.input.stopEditing(); this.error = ''; this.notice = '';
    try {
      if (!this.actor || this.service !== AppSession.current) throw new Error('连接已变化');
      const media = await this.actor.select(scope, fileId);
      if (!this.active || this.service !== AppSession.current || this.actor.snapshot().scope !== scope) return;
      this.selectedScope = scope; this.selected = media;
      if (open) {
        const file = this.service?.store.getFile(fileId) || media.file;
        if (!file.completed || !MediaFiles.available(file.path)) throw new Error('本地文件尚未就绪，请先下载');
        this.preview = { kind: media.kind, file, thumbnail: media.thumbnail, width: media.width, height: media.height, duration: media.duration, fileName: media.fileName, caption: media.caption, spoiler: media.spoiler, mimeType: media.mimeType, canSave: false, sourceChatId: 0, sourceMessageId: 0 };
      }
    } catch (_) { if (this.active) this.error = '动图、账号或本地文件已变化，请刷新后重新选择'; }
  }
  private async prepareRemoval(scope: number, fileId: number): Promise<void> {
    if (this.removing || !this.service || this.service !== AppSession.current || scope !== this.state.scope) return;
    const operation = ++this.operation; const service = this.service;
    this.removing = true; this.preview = undefined; this.error = ''; this.notice = '';
    try {
      await service.savedAnimations.select(scope, fileId);
      if (!this.active || operation !== this.operation || service !== AppSession.current) return;
      const source = service.savedAnimations.removalSource(scope, fileId);
      const ticket = await service.savedAnimationRemoval.prepare(fileId, source);
      if (this.active && operation === this.operation && service === AppSession.current && service.savedAnimationRemoval.valid(ticket.token)) this.removal = ticket;
    } catch (_) { if (this.active && operation === this.operation) this.error = '动图来源已变化，请刷新后重新选择'; }
    finally { if (this.active) this.removing = false; }
  }
  private async confirmRemoval(token: number): Promise<void> {
    if (this.removing || this.removal?.token !== token || !this.service || this.service !== AppSession.current) return;
    const operation = ++this.operation; const service = this.service;
    this.removing = true; this.removal = undefined; this.selected = undefined; this.preview = undefined; this.error = ''; this.notice = '';
    let message = ''; let succeeded = false;
    try { const result = await service.savedAnimationRemoval.confirm(token); succeeded = result === 'removed'; message = result === 'removed' ? '已从保存的动图移除，聊天消息仍保留' : '结果暂无法确认，请重新连接后核对；不会自动重试'; }
    catch (_) { message = '动图来源已变化，未确认移除，请刷新核对'; }
    finally {
      if (this.active) this.removing = false;
      if (this.active && operation === this.operation && service === AppSession.current) { const refreshOperation = this.operation + 1; await this.refresh(); if (this.active && this.operation === refreshOperation && service === AppSession.current) { if (succeeded) this.notice = message; else this.error = message; } }
    }
  }
  @Builder private removalConfirmation(ticket: AnimationRemovalTicket) {
    Column({ space: 16 }) {
      Text('从保存的动图移除？').fontSize(21).fontWeight(FontWeight.Bold).id('saved-removal-title').width('100%')
      Scroll() {
        Column({ space: 12 }) {
          Text(ticket.name).fontSize(16).width('100%').id('saved-removal-name')
          Text(`文件编号 ${ticket.fileId}`).fontSize(13).fontColor('#63758C').width('100%').id('saved-removal-file-id')
          Text('仅取消这条收藏，聊天中的消息和已下载文件仍保留。').fontSize(14).width('100%')
        }.width('100%').alignItems(HorizontalAlign.Start)
      }.id('saved-removal-details').width('100%').layoutWeight(1).align(Alignment.Top)
      Column({ space: 12 }) {
        Button('确认移除').id('saved-removal-confirm').width('100%').enabled(!this.removing).onClick(() => this.confirmRemoval(ticket.token))
        Button('取消').id('saved-removal-cancel').width('100%').enabled(!this.removing).onClick(() => { this.service?.savedAnimationRemoval.cancel(ticket.token); this.removal = undefined; })
      }.width('100%')
    }.width('100%').layoutWeight(1).padding(20).attributeModifier(this.glass)
  }
  @Builder private removeButton(scope: number, fileId: number) {
    Button('从保存的动图移除').id('saved-animation-remove').enabled(!this.removing && !this.state.loading).onClick(() => this.prepareRemoval(scope, fileId))
  }
  @Builder private selectedCard(media: MediaSummary, scope: number) {
    MediaCard({ media, demo: this.demo, onOpen: (value: MediaSummary) => this.choose(scope, value.file.id, true) })
  }
  @Builder private row(item: SavedAnimationRow) {
    Button() {
      Row({ space: 14 }) {
        Text(item.format === 'MP4动图' ? '▶' : 'GIF').fontSize(19).fontColor('#187CFF').width(44).height(44).textAlign(TextAlign.Center)
          .backgroundColor('#E5F0FF').borderRadius(16)
        Column({ space: 6 }) {
          Text(item.name).fontSize(16).fontWeight(FontWeight.Medium).fontColor('#233650').maxLines(2).textOverflow({ overflow: TextOverflow.Ellipsis }).width('100%')
          Text(`${item.format} · ${item.width} × ${item.height} · ${item.duration} 秒`).fontSize(12).fontColor('#78889C').width('100%')
        }.layoutWeight(1).alignItems(HorizontalAlign.Start)
        Text('›').fontSize(28).fontColor('#78889C')
      }.width('100%').padding(16)
    }.id(`saved-animation-${item.fileId}`).width('100%').height('auto').padding(0).backgroundColor(Color.Transparent)
      .attributeModifier(this.glass).enabled(this.state.received && !this.state.loading).onClick(() => this.choose(item.scope, item.fileId))
  }
  build() {
    if(this.sendingOpen&&this.selected){
      SavedAnimationSendPanel({media:this.selected,sourceScope:this.selectedScope,onClose:()=>{this.sendingOpen=false;}})
    } else if (this.preview) {
      MediaViewer({ media: this.preview, closeLabel: '返回动图', onClose: () => { this.preview = undefined; } })
    } else {
      Column({ space: 14 }) {
        Row({ space: 10 }) {
          Button(this.selected ? '目录' : '返回').id('saved-animations-back').backgroundColor(Color.Transparent).fontColor('#187CFF').onClick(() => this.back())
          Text('保存的动图').id('saved-animations-title').fontSize(23).fontWeight(FontWeight.Bold).fontColor('#233650').layoutWeight(1)
          Button('刷新').id('saved-animations-refresh').enabled(!this.state.loading && !this.removing).backgroundColor(Color.Transparent).fontColor('#187CFF').onClick(() => this.refresh())
        }.width('100%')
        Text(this.demo ? '合成演示 · 原创媒体样例' : '当前账号的动图收藏').fontSize(12).fontColor(this.demo ? '#B87923' : '#78889C').width('100%')
        if (this.notice) { Text(this.notice).id('saved-animations-notice').fontSize(13).fontColor('#24815A').width('100%') }
        if (this.error || this.state.error) { Text(this.error || this.state.error).id('saved-animations-error').fontSize(13).fontColor('#B44739').width('100%') }
        if (this.state.loading || this.removing) { LoadingProgress().width(30).height(30) }
        if (this.removal) {
          this.removalConfirmation(this.removal)
        } else if (this.selected) {
          Scroll() {
            Column({ space: 16 }) {
              Text(this.selected.fileName).id('saved-animation-selected-name').fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
              Text('下载后可预览；也可单独选择目标并确认发送。此目录不提供保存到应用外。').fontSize(13).fontColor('#63758C').width('100%')
              this.selectedCard(this.selected, this.selectedScope)
              if(animationPlayback(this.selected)!=='none'){Button('发送到聊天…').id('saved-animation-send').enabled(!this.removing&&!this.state.loading).width('100%').onClick(()=>{this.preview=undefined;this.sendingOpen=true;})}
              this.removeButton(this.selectedScope, this.selected.file.id)
            }.width('100%').padding(18).attributeModifier(this.glass)
          }.width('100%').layoutWeight(1).align(Alignment.Top)
        } else {
          Row({ space: 8 }) {
            TextInput({ text: this.query, placeholder: '按名称或格式筛选', controller: this.input }).id('saved-animations-filter').layoutWeight(1).maxLength(80).onChange((value: string) => { this.query = value; })
            Button('清除').id('saved-animations-filter-clear').enabled(this.query.length > 0).fontSize(12).backgroundColor(Color.Transparent).fontColor('#187CFF')
              .onClick(() => { this.input.stopEditing(); this.query = ''; })
          }.width('100%')
          Text(`显示 ${filterSavedAnimations(this.state.rows, this.query).length} / 已读取 ${this.state.rows.length} 个动图`).id('saved-animations-count').fontSize(12).fontColor('#78889C').width('100%')
          if (this.state.received && !this.state.rows.length) { Text('还没有保存的动图').id('saved-animations-empty').fontSize(16).fontColor('#78889C') }
          Scroll() {
            Column({ space: 12 }) {
              ForEach(filterSavedAnimations(this.state.rows, this.query), (item: SavedAnimationRow) => { this.row(item) }, (item: SavedAnimationRow) => `${item.scope}:${item.fileId}:${this.state.loading}`)
            }.width('100%')
          }.width('100%').layoutWeight(1).align(Alignment.Top)
        }
      }.width('100%').height('100%').constraintSize({ maxWidth: 640 }).alignItems(HorizontalAlign.Start)
    }
  }
}
