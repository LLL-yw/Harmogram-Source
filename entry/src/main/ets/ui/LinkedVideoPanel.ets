import { MediaSummary } from '../core/Models';
import { ContentScope } from '../core/ContentProtection';
import { AppSession } from '../platform/AppSession';
import { MediaFiles } from '../platform/MediaFiles';
import { GlassStyle } from './GlassStyle';
import { MediaCard } from './MediaCard';
import { MediaViewer } from './MediaViewer';
@Component
export struct LinkedVideoPanel {
  @Prop media: MediaSummary;
  @Prop timestamp: number = 0;
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private viewer: boolean = false;
  @State private error: string = '';
  @State private opened: MediaSummary = { kind: 'video', width: 0, height: 0, duration: 0, caption: '', fileName: '', spoiler: false,
    file: { id: 0, size: 0, expectedSize: 0, downloadedSize: 0, path: '', canDownload: false, downloading: false, completed: false, error: '' } };
  private contentScope: ContentScope | undefined;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.contentScope = AppSession.content?.open(); this.contentScope?.update([this.media.canSave === true ? this.media.sourceChatId || 0 : 0]);
    this.onBackHandler(() => { if (this.viewer) this.viewer = false; else this.onClose(); });
  }
  aboutToDisappear(): void { this.contentScope?.close(); this.onBackHandler(undefined); }
  private open(media: MediaSummary): void {
    if (!media.file.completed || !MediaFiles.available(media.file.path)) { this.error = '本地视频不存在，请重新下载'; return; }
    this.error = ''; this.opened = media; this.viewer = true;
  }
  build() {
    Stack() {
      Column({ space: 16 }) {
        Row({ space: 10 }) {
          Button('返回链接').id('linked-video-back').fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.onClose())
          Text('定位视频').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
        }.width('100%').padding(12).attributeModifier(this.glass)
        Text(`起点 ${this.timestamp} 秒 · 视频准备后暂停在指定位置`).id('linked-video-timestamp').fontSize(13).fontColor('#597CA8').width('100%')
        Scroll() {
          Column({ space: 12 }) {
            MediaCard({ media: this.media, demo: this.demo, onOpen: (media: MediaSummary) => this.open(media) })
            if (this.error) { Text(this.error).id('linked-video-error').fontSize(13).fontColor('#B44739') }
          }.width('100%').padding(18).attributeModifier(this.glass)
        }.layoutWeight(1).width('100%')
      }.padding(12).width('100%').height('100%').visibility(this.viewer ? Visibility.Hidden : Visibility.Visible)
      if (this.viewer) { MediaViewer({ media: this.opened, initialPosition: this.timestamp, closeLabel: '返回定位视频', onClose: () => { this.viewer = false; } }) }
    }.width('100%').height('100%')
  }
}
