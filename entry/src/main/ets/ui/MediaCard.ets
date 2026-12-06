import { MediaSummary, MediaFile, formatBytes, fileProgress, uploadProgress } from '../core/Models';
import { animationTitle } from '../core/AnimationMedia';
import { AppSession } from '../platform/AppSession';
import { MediaFiles } from '../platform/MediaFiles';
import { TelegramService } from '../core/TelegramService';
import { VoiceWaveform } from './VoiceWaveform';

@Component
export struct MediaCard {
  @Prop media: MediaSummary;
  @Prop demo: boolean = false;
  @Prop outgoing: boolean = false;
  @Prop compact: boolean = false;
  onOpen: (media: MediaSummary) => void = () => {};
  @State private fileState: MediaFile = { id: 0, size: 0, expectedSize: 0, downloadedSize: 0, path: '',
    canDownload: false, downloading: false, completed: false, error: '' };
  @State private actionError: string = '';
  private unsubscribe: (() => void) | undefined = undefined;
  private service: TelegramService | undefined = undefined;
  private active: boolean = false;
  private releaseMedia: (() => void) | undefined;

  aboutToAppear(): void {
    this.active = true;
    this.service = AppSession.current;
    this.releaseMedia = this.service?.store.retainMedia(this.media);
    this.fileState = this.service?.store.getFile(this.media.file.id) || this.media.file;
    this.unsubscribe = this.service?.store.subscribe(() => {
      const file = this.service?.store.getFile(this.media.file.id);
      if (this.active && file) this.fileState = file;
    });
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); this.unsubscribe = undefined; this.releaseMedia?.(); this.releaseMedia = undefined; }

  private async action(cancel: boolean): Promise<void> {
    this.actionError = '';
    try {
      if (cancel) await this.service?.downloads.cancel(this.fileState.id);
      else await this.service?.downloads.download(this.fileState.id);
    } catch (error) { if (this.active) this.actionError = (error as Error).message; }
  }
  private open(): void {
    this.onOpen({ kind: this.media.kind, file: this.fileState, thumbnail: this.media.thumbnail,
      width: this.media.width, height: this.media.height, duration: this.media.duration,
      waveform: this.media.waveform?.slice(), listened: this.media.listened, mimeType: this.media.mimeType,
      fileName: this.media.fileName, caption: this.media.caption, spoiler: this.media.spoiler,
      title: this.media.title, performer: this.media.performer, sourceChatId: this.media.sourceChatId, sourceMessageId: this.media.sourceMessageId, canSave: this.media.canSave });
  }

  build() {
    Column({ space: 8 }) {
      if (this.media.kind === 'photo' && this.fileState.completed && !this.media.spoiler) {
        Image(MediaFiles.uri(this.fileState.path)).width('100%').height(this.compact ? 110 : 160).objectFit(ImageFit.Cover)
          .borderRadius(18).onClick(() => this.open())
      } else if (this.media.kind === 'voice') {
        Column({ space: 5 }) {
          Row() {
            Text('语音消息').fontSize(15).fontWeight(FontWeight.Medium).fontColor('#41638C').layoutWeight(1)
            Text(`${this.media.duration} 秒`).fontSize(12).fontColor('#718298')
          }.width('100%')
          VoiceWaveform({ samples: this.media.waveform || [] })
          Text(this.media.listened === true ? this.outgoing ? '接收方已收听' : '已收听' : this.media.listened === false ? this.outgoing ? '接收方未收听' : '未收听' : '收听状态未知').id(`voice-listened-${this.media.file.id}`).fontSize(11).fontColor(this.media.listened === false ? '#187CFF' : '#718298').width('100%')
        }.width('100%').padding(12).backgroundColor('#66FFFFFF').borderRadius(18)
      } else if (this.media.kind === 'document') {
        Row({ space: 10 }) {
          Image($r('app.media.ic_document')).width(32).height(32)
          Text(this.media.fileName || '文件').fontSize(15).fontWeight(FontWeight.Medium).fontColor('#41638C').maxLines(2).layoutWeight(1)
        }.width('100%').padding(12).borderRadius(16).backgroundColor('#66FFFFFF')
      } else {
        Column({ space: 6 }) {
          if (this.media.kind === 'photo') { Image($r('app.media.ic_photo')).width(36).height(36) }
          else {
            Image($r('app.media.ic_play')).width(36).height(36).padding(8).backgroundColor('#6A96CA').borderRadius(18)
          }
          Text(this.media.kind === 'photo' ? '图片' : this.media.kind === 'video' ? '视频' : this.media.kind === 'animation' ? animationTitle(this.media) : this.media.title || this.media.fileName).fontSize(16).fontWeight(FontWeight.Medium).fontColor('#41638C').maxLines(2)
          if (this.media.kind === 'audio') { Text(`${this.media.performer || '未知艺术家'} · ${this.media.duration} 秒`).fontSize(11).fontColor('#8294AC') }
          if ((this.media.kind === 'video' || this.media.kind === 'animation')) { Text(`${this.media.duration} 秒`).fontSize(11).fontColor('#8294AC') }
          if (this.media.spoiler) { Text('含剧透，打开后查看').fontSize(12).fontColor('#78889C') }
        }.width('100%').height(this.compact ? 110 : 128).justifyContent(FlexAlign.Center).borderRadius(18)
          .linearGradient({ angle: 130, colors: [['#E3EDF9', 0], ['#EFF6FA', 1]] })
      }
      Text(this.outgoing && this.fileState.uploading ? `${this.demo ? '演示上传' : '上传中'} ${uploadProgress(this.fileState)}% · ${formatBytes(this.fileState.uploadedSize || 0)}` :
        this.fileState.completed ? `${this.outgoing ? this.fileState.uploadCompleted ? '已上传' : '本地文件' : '已下载'} · ${formatBytes(this.fileState.size)}` :
        this.fileState.downloading ? `${this.demo ? '演示下载' : '下载中'} ${fileProgress(this.fileState)}% · ${formatBytes(this.fileState.downloadedSize)}` :
        formatBytes(Math.max(this.fileState.size, this.fileState.expectedSize))).fontSize(12).fontColor('#78889C')
      if (this.fileState.error || this.actionError) {
        Text(this.fileState.error || this.actionError).fontSize(12).fontColor('#B44739')
      }
      if (this.media.canSave !== true) { Text(this.compact ? '限制保存' : '原消息未允许保存到应用外').id(`media-save-restricted-${this.media.file.id}`).fontSize(11).fontColor('#B87923') }
      if (this.outgoing && this.fileState.uploading) {
        Progress({ value: uploadProgress(this.fileState), total: 100, type: ProgressType.Linear }).width('100%')
      }
      if (this.fileState.completed) {
        Button(this.media.kind === 'photo' ? '查看图片' : this.media.kind === 'video' ? '播放视频' : this.media.kind === 'animation' ? this.media.mimeType === 'video/mp4' ? '播放动图' : '播放 GIF' : this.media.kind === 'voice' ? '播放语音' : this.media.kind === 'audio' ? '播放音乐' : this.media.canSave === true ? '保存文件' : '不允许保存文件').fontSize(13).height(38)
          .id(`media-open-${this.media.file.id}`)
          .backgroundColor('#EAF1FC').fontColor('#3D6EB4').enabled(this.media.kind !== 'document' || this.media.canSave === true).onClick(() => this.open())
      } else if (this.fileState.downloading) {
        Progress({ value: fileProgress(this.fileState), total: 100, type: ProgressType.Linear }).width('100%')
        Button('取消下载').fontSize(13).height(38).backgroundColor('#EAF1FC').fontColor('#3D6EB4').onClick(() => this.action(true))
      } else {
        Button(this.fileState.error ? '重试下载' : this.demo ? '演示下载' : '下载').fontSize(13).height(38)
          .id(`media-download-${this.media.file.id}`)
          .backgroundColor('#EAF1FC').fontColor('#3D6EB4')
          .enabled(this.fileState.canDownload).onClick(() => this.action(false))
      }
    }.width('100%')
  }
}
