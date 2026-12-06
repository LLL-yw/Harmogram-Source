import { common } from '@kit.AbilityKit';
import { MediaSummary } from '../core/Models';
import { musicTrack } from '../core/MusicPlayer';
import { ContentScope } from '../core/ContentProtection';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';
import { MediaCard } from './MediaCard';
import { MusicPanel } from './MusicPanel';
@Component
export struct LinkedAudioPanel {
  @Prop media: MediaSummary;
  @Prop timestamp: number = 0;
  @Prop demo: boolean = false;
  @Prop outgoing: boolean = false;
  onClose: () => void = () => {};
  onRefresh: () => void = () => {};
  onPlayback: (stopOwned: () => Promise<void>) => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private musicShown: boolean = false;
  @State private opening: boolean = false;
  @State private error: string = '';
  private active: boolean = false;
  private contentScope: ContentScope | undefined;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.contentScope = AppSession.content?.open();
    this.contentScope?.update([this.media.canSave === true ? this.media.sourceChatId || 0 : 0]);
    this.onBackHandler(() => { if (this.musicShown) { this.musicShown = false; this.onRefresh(); } else if (!this.opening) this.onClose(); });
  }
  aboutToDisappear(): void { this.active = false; this.contentScope?.close(); this.onBackHandler(undefined); }
  private async open(media: MediaSummary): Promise<void> {
    if (this.opening) return;
    this.opening = true; this.error = '';
    try {
      const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
      const player = AppSession.musicPlayer(context), track = musicTrack(media);
      AppSession.mediaPause?.(); this.musicShown = true;
      const work = player.selectPausedAt(track, this.timestamp * 1000), playbackId = player.snapshot().playbackId || 0;
      const stopOwned = async (): Promise<void> => { await player.stopOwned(playbackId); };
      this.onPlayback(stopOwned); await work;
      if (!this.active) { await stopOwned(); return; }
      if (player.snapshot().state === 'error') this.error = '无法定位音频，请重新下载或刷新链接';
    } catch (_) { if (this.active) { this.error = '本地音频不可用或定位超出实际时长'; this.musicShown = false; } }
    finally { if (this.active) this.opening = false; }
  }
  build() {
    Stack() {
      Column({ space: 16 }) {
        Row({ space: 10 }) {
          Button('返回链接').id('linked-audio-back').enabled(!this.opening).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.onClose())
          Text(this.media.kind === 'voice' ? '定位语音' : '定位音频').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
        }.width('100%').padding(12).attributeModifier(this.glass)
        Text(`起点 ${this.timestamp} 秒 · ${this.media.kind === 'voice' ? '语音' : '音频'}准备后暂停在指定位置`).id('linked-audio-timestamp').fontSize(13).fontColor('#597CA8').width('100%')
        Scroll() {
          Column({ space: 12 }) {
            MediaCard({ media: this.media, demo: this.demo, outgoing: this.outgoing, onOpen: (media: MediaSummary) => { this.open(media); } })
            if (this.error) { Text(this.error).id('linked-audio-error').fontSize(13).fontColor('#B44739') }
          }.width('100%').padding(18).attributeModifier(this.glass)
        }.layoutWeight(1).width('100%')
      }.padding(12).width('100%').height('100%').visibility(this.musicShown ? Visibility.Hidden : Visibility.Visible)
      if (this.musicShown) { MusicPanel({ closeLabel: this.media.kind === 'voice' ? '返回定位语音' : '返回定位音频', onClose: () => { this.musicShown = false; this.onRefresh(); } }) }
    }.width('100%').height('100%')
  }
}
