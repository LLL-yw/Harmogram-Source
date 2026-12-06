import { common } from '@kit.AbilityKit';
import { MessageSummary, MediaSummary, messageRenderFingerprint } from '../core/Models';
import { MediaPreviewGuard } from '../core/MediaPreviewGuard';
import { MediaMonth, SharedMedia, SharedMediaSnapshot } from '../core/SharedMedia';
import { musicTrack } from '../core/MusicPlayer';
import { AppSession } from '../platform/AppSession';
import { MediaFiles } from '../platform/MediaFiles';
import { MediaCard } from './MediaCard';
import { MediaViewer } from './MediaViewer';
import { MusicPanel } from './MusicPanel';
import { GlassStyle } from './GlassStyle';
import { ContentScope, messageSources } from '../core/ContentProtection';

@Component
export struct SharedMediaPanel {
  @Prop chatId: number = 0;
  @Prop chatTitle: string = '';
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onSelect: (message: MessageSummary) => Promise<void> = async () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: SharedMediaSnapshot = { chatId: 0, kind: 'photo', busy: false, exhausted: false, limited: false, total: 0, items: [], months: [], error: '' };
  @State private kind: string = 'photo';
  @State private error: string = '';
  @State private notice: string = '';
  @State private opening: boolean = false;
  @State private previewId: number = 0;
  @State private musicShown: boolean = false;
  @State private columns: number = 2;
  @State private preview: MediaSummary = { kind: 'photo', width: 0, height: 0, duration: 0, caption: '', fileName: '', spoiler: false,
    file: { id: 0, size: 0, expectedSize: 0, downloadedSize: 0, path: '', canDownload: false, downloading: false, completed: false, error: '' } };
  private library: SharedMedia | undefined = undefined;
  private active: boolean = false;
  private previewGuard: MediaPreviewGuard = new MediaPreviewGuard();
  private contentScope: ContentScope | undefined;
  private unsubscribe: (() => void) | undefined = undefined;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.library = AppSession.current?.library;
    this.contentScope = AppSession.content?.open(); this.contentScope?.update(this.chatId ? [this.chatId] : []);
    this.onBackHandler(() => this.back());
    this.unsubscribe = this.library?.subscribe(() => {
      if (this.active) { const next = this.library!.snapshot(); this.contentScope?.update(messageSources(next.items).concat(this.chatId ? [this.chatId] : [])); this.state = next;
        if (this.previewId) { const media = this.previewGuard.resolve(next.items); if (media) this.preview = media; else { this.previewId = 0; this.previewGuard.clear(); this.notice = '原消息或本地文件已变化，请重新选择'; } }
      }
    });
    this.load(false);
  }
  aboutToDisappear(): void {
    this.active = false; this.previewGuard.clear(); this.unsubscribe?.(); this.library?.clear(); this.onBackHandler(undefined);
    this.contentScope?.close();
  }
  private async load(more: boolean): Promise<void> {
    this.error = ''; this.notice = '';
    try {
      if (!this.library) throw new Error('连接已关闭');
      if (more) await this.library.more(); else await this.library.open(this.chatId, this.kind);
      if (this.active) this.state = this.library.snapshot();
    } catch (_) { if (this.active) this.error = '无法加载共享媒体，请检查连接后重试'; }
  }
  private back(): void {
    if (this.opening) return;
    if (this.previewId) { this.previewId = 0; this.previewGuard.clear(); return; }
    if (this.musicShown) { this.musicShown = false; return; }
    this.onClose();
  }
  private async original(message: MessageSummary): Promise<void> {
    if (this.opening) return;
    this.opening = true; this.error = '';
    try { await this.onSelect(message); }
    catch (_) { if (this.active) this.error = '无法定位原消息，它可能已删除'; }
    finally { if (this.active) this.opening = false; }
  }
  private async open(message: MessageSummary, media: MediaSummary): Promise<void> {
    if (this.opening) return;
    this.error = ''; this.notice = '';
    if (!media.file.completed || !MediaFiles.available(media.file.path)) { this.error = '本地文件不存在，请重新下载'; return; }
    if (media.kind === 'audio' || media.kind === 'voice') {
      try {
        const tracks = this.state.items.filter(item => item.media?.kind === media.kind && item.media.file.completed && MediaFiles.available(item.media.file.path))
          .map(item => musicTrack(item.media!));
        AppSession.mediaPause?.(); AppSession.music?.select(musicTrack(media), tracks); this.musicShown = true;
      } catch (_) { this.error = '音乐未能打开，请重试'; }
    } else if (media.kind === 'document') {
      this.opening = true;
      try {
        const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
        const saved = await MediaFiles.save(context, media);
        if (this.active) this.notice = saved ? '文件已保存到所选位置' : '已取消保存文件';
      } catch (error) { if (this.active) this.error = (error as Error).message || '文件保存失败，请重试'; }
      finally { if (this.active) this.opening = false; }
    } else {
      try {
        if (this.library !== AppSession.current?.library) throw new Error('连接已变化');
        this.previewGuard.open(message, media);
        const current = this.previewGuard.resolve(this.library!.snapshot().items);
        if (!current) throw new Error('来源已变化');
        this.preview = current; this.previewId = message.id;
      } catch (_) { this.previewId = 0; this.previewGuard.clear(); this.error = '原消息或本地文件已变化，请刷新后重选'; }
    }
  }
  private adjacent(renderedId: number, direction: number): void {
    if (renderedId !== this.previewId) return;
    const next = this.library?.adjacent(this.previewId, direction);
    if (next?.media) this.open(next, next.media);
  }
  @Builder private row(message: MessageSummary) {
    Column({ space: 8 }) {
      if (message.media) {
        MediaCard({ media: message.media, demo: this.demo, onOpen: (media: MediaSummary) => { this.open(message, media); } })
      } else { Text(message.text).fontSize(15).fontColor('#233650').maxLines(5).textOverflow({ overflow: TextOverflow.Ellipsis }).width('100%') }
      if (message.media?.caption) { Text(message.media.caption).fontSize(12).fontColor('#718298').maxLines(2).width('100%') }
      Button('定位原消息').id(`library-original-${message.id}`).fontSize(12).height(34).enabled(!this.opening)
        .backgroundColor(Color.Transparent).fontColor('#187CFF').onClick(() => { this.original(message); })
    }.id(`library-item-${message.id}`).padding(12).width('100%').attributeModifier(this.glass)
  }
  @Builder private footer() {
    Column({ space: 10 }) {
      if (this.state.busy) { Text('加载共享媒体…').id('library-loading').fontSize(13).fontColor('#718298') }
      if (!this.state.items.length && !this.state.busy && !this.state.error) { Text('暂无此类共享媒体').id('library-empty').fontSize(14).fontColor('#718298') }
      if (this.state.limited) { Text('已显示 200 条；可从原消息继续查看历史。').id('library-limit').fontSize(12).fontColor('#718298') }
      if (!this.state.exhausted && !this.state.limited) {
        Button(this.state.error ? '重试加载' : '加载更多').id('library-more').enabled(!this.state.busy && !this.opening).onClick(() => { this.load(true); })
      }
      if (this.state.exhausted && this.state.items.length) { Text('已显示全部匹配结果').id('library-exhausted').fontSize(12).fontColor('#718298') }
    }.width('100%').padding(14)
  }
  build() {
    Column() {
      if (this.previewId) {
        ForEach([this.previewId], (renderedId: number) => {
          MediaViewer({ media: this.preview, closeLabel: '返回共享媒体', canPrevious: !!this.library?.adjacent(this.previewId, -1), canNext: !!this.library?.adjacent(this.previewId, 1),
            onPrevious: () => { this.adjacent(renderedId, -1); }, onNext: () => { this.adjacent(renderedId, 1); }, onClose: () => { if (renderedId === this.previewId) { this.previewId = 0; this.previewGuard.clear(); } } })
        }, (id: number) => `${id}`)
      } else if (this.musicShown) {
        MusicPanel({ onClose: () => { this.musicShown = false; } })
      } else {
        Row({ space: 10 }) {
          Button('返回').id('library-back').backgroundColor(Color.Transparent).fontColor('#187CFF').enabled(!this.opening).onClick(() => this.back())
          Column({ space: 4 }) {
            Text('共享媒体').fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650')
            Text(this.chatTitle).fontSize(12).fontColor('#718298').maxLines(1)
          }.alignItems(HorizontalAlign.Start).layoutWeight(1)
          if (this.demo) { Text('演示').fontSize(12).fontColor('#B87923') }
        }.width('100%').padding(12).attributeModifier(this.glass)
        Row({ space: 12 }) {
          Select([{ value: '图片' }, { value: '视频' }, { value: '音乐' }, { value: '文件' }, { value: '链接' }, { value: '动图' }]).id('library-kind')
            .selected(['photo', 'video', 'audio', 'document', 'url', 'animation'].indexOf(this.kind))
            .value(['图片', '视频', '音乐', '文件', '链接', '动图'][['photo', 'video', 'audio', 'document', 'url', 'animation'].indexOf(this.kind)])
            .enabled(!this.opening).onSelect((index: number) => {
              const kind = ['photo', 'video', 'audio', 'document', 'url', 'animation'][index];
              if (kind && kind !== this.kind) { this.kind = kind; this.load(false); }
            })
          Text(`已加载 ${this.state.items.length} / ${this.state.total}`).id('library-count').fontSize(12).fontColor('#718298').layoutWeight(1)
          Button('刷新').id('library-refresh').fontSize(12).enabled(!this.state.busy && !this.opening).onClick(() => { this.load(false); })
        }.width('100%').padding(12)
        if (this.error || this.state.error) { Text(this.error || this.state.error).id('library-error').fontSize(13).fontColor('#B44739').padding(10).width('100%') }
        if (this.notice) { Text(this.notice).id('library-notice').fontSize(13).fontColor('#187CFF').padding(10).width('100%') }
        if (this.kind === 'photo' || this.kind === 'video') {
          Grid() {
            ForEach(this.state.months, (month: MediaMonth) => {
              GridItem() { Text(month.label).fontSize(14).fontColor('#718298').width('100%').padding(8) }.columnStart(0).columnEnd(this.columns - 1)
              ForEach(month.messages, (message: MessageSummary) => { GridItem() { this.row(message) } }, (message: MessageSummary) => messageRenderFingerprint(message))
            }, (month: MediaMonth) => `${month.label}:${month.messages.map(messageRenderFingerprint).join('|')}`)
            GridItem() { this.footer() }.columnStart(0).columnEnd(this.columns - 1)
          }.columnsTemplate(this.columns === 3 ? '1fr 1fr 1fr' : '1fr 1fr').columnsGap(12).rowsGap(12).padding(12).layoutWeight(1).width('100%')
        } else {
          List({ space: 12 }) {
            ForEach(this.state.months, (month: MediaMonth) => {
              ListItem() { Text(month.label).fontSize(14).fontColor('#718298').width('100%').padding(8) }
              ForEach(month.messages, (message: MessageSummary) => { ListItem() { this.row(message) } }, (message: MessageSummary) => messageRenderFingerprint(message))
            }, (month: MediaMonth) => `${month.label}:${month.messages.map(messageRenderFingerprint).join('|')}`)
            ListItem() { this.footer() }
          }.padding(12).layoutWeight(1).width('100%')
        }
        MusicPanel({ compact: true, onOpen: () => { this.musicShown = true; } })
      }
    }.width('100%').height('100%').onSizeChange((_old: SizeOptions, size: SizeOptions) => { this.columns = Number(size.width) >= 720 ? 3 : 2; })
  }
}
