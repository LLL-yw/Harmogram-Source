import { MusicPlayer, MusicSnapshot, MusicTrack, musicEntryKey } from '../core/MusicPlayer';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';
import { ContentScope } from '../core/ContentProtection';
import { VoiceWaveform } from './VoiceWaveform';
import { TelegramService } from '../core/TelegramService';
import { pasteboard } from '@kit.BasicServicesKit';

@Component
export struct MusicPanel {
  @Prop compact: boolean = false;
  @Prop closeLabel: string = '返回聊天';
  onClose: () => void = () => {};
  onOpen: () => void = () => {};
  @State private state: MusicSnapshot = { queue: [], index: -1, state: 'idle', position: 0, duration: 0, error: '', sessionReady: false,
    backgroundReady: false, mode: 'sequence', canNext: false, canPrevious: false };
  @State private seeking: boolean = false;
  @State private seekPosition: number = 0;
  @State private expanded: boolean = false;
  @State private linkValue: string = '';
  @State private linkSeconds: number = 0;
  @State private linkPublic: boolean = false;
  @State private linkSynthetic: boolean = false;
  @State private linkBusy: boolean = false;
  @State private linkError: string = '';
  @State private linkNotice: string = '';
  private linkRequest: number = 0;
  private linkPlaybackId: number = 0;
  private linkTrack: MusicTrack | undefined;
  private linkService: TelegramService | undefined;
  private player: MusicPlayer | undefined = undefined;
  private duplicateIds: Set<string> = new Set<string>();
  private currentKey: string = '';
  private unsubscribe: (() => void) | undefined = undefined;
  private active: boolean = false;
  private releasePanel: (() => void) | undefined;
  private unsubscribePanel: (() => void) | undefined;
  private contentScope: ContentScope | undefined;
  private glass: GlassStyle = new GlassStyle(false, false, 30);
  private buttonGlass: GlassStyle = new GlassStyle(false, true, 22);
  aboutToAppear(): void {
    this.active = true; this.player = AppSession.music;
    this.expanded = AppSession.musicExpanded;
    this.unsubscribePanel = AppSession.subscribeMusicPanel(() => { if (this.active) this.expanded = AppSession.musicExpanded; });
    if (!this.compact) this.releasePanel = AppSession.expandMusicPanel();
    this.contentScope = AppSession.content?.open();
    this.refresh();
    this.unsubscribe = this.player?.subscribe(() => this.refresh());
  }
  aboutToDisappear(): void { this.active = false; this.clearProgressLink(); this.contentScope?.close(); this.unsubscribe?.(); this.unsubscribePanel?.(); this.releasePanel?.(); }
  private refresh(): void {
    if (!this.active || !this.player) return;
    const next = this.player.snapshot();
    const seen = new Set<string>(); this.duplicateIds = new Set<string>();
    next.queue.forEach((track: MusicTrack) => { if (seen.has(track.id)) this.duplicateIds.add(track.id); seen.add(track.id); });
    this.currentKey = next.track ? musicEntryKey(next.track) : '';
    if (this.linkPlaybackId && (next.playbackId !== this.linkPlaybackId || AppSession.current !== this.linkService || next.systemMetadata?.private === true)) this.clearProgressLink();
    this.contentScope?.update((this.compact ? next.track ? [next.track] : [] : next.queue).map((track: MusicTrack) => track.sourceCanSave === true ? track.sourceChatId || 0 : 0));
    this.state = next;
  }
  private time(value: number): string { const seconds = Math.max(0, Math.floor(value / 1000)); return `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, '0')}`; }
  private entryControl(prefix: string, track: MusicTrack): string { return `${prefix}${track.id}${this.duplicateIds.has(track.id) ? `-${track.sourceChatId || 0}-${track.sourceMessageId || 0}` : ''}`; }
  private modeLabel(): string { return ['顺序播放', '单曲循环', '列表循环', '随机播放'][['sequence', 'single', 'list', 'shuffle'].indexOf(this.state.mode)] || '顺序播放'; }
  private toggle(): void {
    if (this.state.state === 'playing') this.player?.pause();
    else if ((this.state.state === 'error' || this.state.speedConfirmed === false) && this.state.track) this.player?.select(this.state.track, this.state.queue);
    else this.player?.play();
  }
  private clearProgressLink(): void {
    ++this.linkRequest; this.linkPlaybackId = 0; this.linkValue = ''; this.linkBusy = false; this.linkError = ''; this.linkNotice = '';
    this.linkTrack = undefined; this.linkService = undefined; this.linkSynthetic = false;
  }
  private async prepareProgressLink(): Promise<void> {
    const player = this.player, service = AppSession.current, snapshot = player?.snapshot();
    if (!this.active || !player || !service || !snapshot?.track || this.linkBusy) return;
    this.clearProgressLink(); const request = this.linkRequest;
    this.linkPlaybackId = snapshot.playbackId || 0; this.linkSeconds = Math.floor(snapshot.position / 1000);
    this.linkTrack = snapshot.track; this.linkService = service; this.linkSynthetic = service.synthetic; this.linkBusy = true;
    const current = (): boolean => this.active && this.linkRequest === request && AppSession.current === service && AppSession.music === player &&
      player.snapshot().playbackId === this.linkPlaybackId && player.snapshot().systemMetadata?.private !== true;
    try {
      const result = await service.mediaLinks.create(snapshot.track, this.linkSeconds, current);
      if (current()) { this.linkValue = result.url; this.linkPublic = result.isPublic; }
    } catch (_) { if (current()) this.linkError = '暂不能生成此媒体的进度链接，请检查原消息或权限'; }
    finally { if (this.active && this.linkRequest === request) this.linkBusy = false; }
  }
  private async copyProgressLink(): Promise<void> {
    const player = this.player, service = this.linkService, track = this.linkTrack;
    if (!this.active || !player || !service || !track || !this.linkValue || this.linkBusy) return;
    const request = this.linkRequest; this.linkBusy = true; this.linkError = ''; this.linkNotice = '';
    const current = (): boolean => this.active && this.linkRequest === request && AppSession.current === service && AppSession.music === player &&
      player.snapshot().playbackId === this.linkPlaybackId && player.snapshot().systemMetadata?.private !== true;
    try {
      const result = await service.mediaLinks.create(track, this.linkSeconds, current);
      if (!current()) return;
      if (result.url !== this.linkValue || result.isPublic !== this.linkPublic) { this.linkValue = result.url; this.linkPublic = result.isPublic; this.linkNotice = '链接已更新，请确认后再次复制'; return; }
      await pasteboard.getSystemPasteboard().setData(pasteboard.createData(pasteboard.MIMETYPE_TEXT_PLAIN, result.url));
      if (current()) this.linkNotice = '进度链接已复制';
    } catch (_) { if (current()) { this.linkValue = ''; this.linkError = '链接或权限已变化，暂未复制，请重新生成'; } }
    finally { if (this.active && this.linkRequest === request) this.linkBusy = false; }
  }
  @Builder
  private progressLink() {
    if (this.state.track?.sourceMessageId) {
      Column({ space: 8 }) {
        if (this.state.track?.sourceCanSave !== true || this.state.systemMetadata?.private === true) {
          Text('当前音频受保护，不能创建进度链接').id('media-link-restricted').fontSize(12).fontColor('#718298')
        } else {
          Button(this.linkBusy ? '正在检查…' : '生成当前进度链接').id('media-link-create').fontSize(12)
            .enabled(!this.linkBusy && ['paused', 'playing'].includes(this.state.state) && this.state.position >= 1000 && this.state.position < this.state.duration)
            .onClick(() => this.prepareProgressLink())
        }
        if (this.linkValue) {
          Text(`链接起点 ${this.linkSeconds} 秒`).id('media-link-seconds').fontSize(13).fontColor('#41638C')
          Text(this.linkPublic ? '公开链接' : '私有链接，接收者需要访问权限').id('media-link-classification').fontSize(12).fontColor('#718298')
          if (this.linkSynthetic) { Text('离线示例链接，仅供本地验证，不代表线上消息').id('media-link-demo').fontSize(12).fontColor('#B87923') }
          Text(this.linkValue).id('media-link-value').fontSize(12).fontColor('#41638C').maxLines(3).textOverflow({ overflow: TextOverflow.Ellipsis }).copyOption(CopyOptions.None)
          Row({ space: 8 }) {
            Button('复制链接').id('media-link-copy').fontSize(12).enabled(!this.linkBusy).onClick(() => this.copyProgressLink())
            Button('收起').id('media-link-close').fontSize(12).backgroundColor(Color.Transparent).fontColor('#718298').onClick(() => this.clearProgressLink())
          }
        }
        if (this.linkError) { Text(this.linkError).id('media-link-error').fontSize(12).fontColor('#B44739') }
        if (this.linkNotice) { Text(this.linkNotice).id('media-link-notice').fontSize(12).fontColor('#41638C') }
      }.width('100%').padding(12).attributeModifier(this.glass)
    }
  }
  build() {
    if (this.compact) {
      if (this.state.track && !this.expanded) {
        Row({ space: 10 }) {
          Column() {
            Text(this.state.track.title).fontSize(14).maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
            Text(this.state.track.kind === 'voice' ? `语音 · ${this.state.speedConfirmed === false ? '倍率未确认' : `${this.state.speed || 1}×`}` : `${this.state.track.artist} · ${this.modeLabel()}`).fontSize(11).fontColor('#718298').maxLines(1)
          }.alignItems(HorizontalAlign.Start).layoutWeight(1).id('music-mini-open').onClick(() => this.onOpen())
          Button(this.state.state === 'playing' ? '暂停' : '播放').id('music-mini-toggle').fontSize(12).onClick(() => this.toggle())
          Button('关闭').id('music-mini-stop').fontSize(12).backgroundColor(Color.Transparent).fontColor('#718298').onClick(() => this.player?.stop())
        }.id('music-mini-surface').padding(10).width('100%').attributeModifier(this.glass)
      }
    } else {
      Column({ space: 10 }) {
        Row({ space: 8 }) {
          Button(this.closeLabel).id('music-back').fontSize(12).height(42).attributeModifier(this.buttonGlass).borderRadius(22).clip(true).fontColor('#187CFF').onClick(() => this.onClose())
          Text(this.state.track?.kind === 'voice' ? '语音播放' : '音乐播放').id('music-panel-title').fontSize(18).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1).maxLines(1)
          Button('停止').id('music-stop').fontSize(12).height(42).backgroundColor(Color.Transparent).fontColor('#718298').onClick(() => { this.player?.stop(); this.onClose(); })
        }.width('100%').padding(8).attributeModifier(this.glass)
        Scroll() {
        Column({ space: 10 }) {
        if (this.state.track?.kind === 'voice') {
          Column({ space: 10 }) {
            Text('语音消息').fontSize(14).fontColor('#597CA8')
            VoiceWaveform({ samples: this.state.track?.waveform || [], progress: this.state.duration > 0 ? this.state.position / this.state.duration : 0 })
          }.width('100%').padding(22).attributeModifier(this.glass)
        } else {
        Stack() {
          Circle().width(132).height(132).fill('#D8E6FC').stroke('#BFFFFFFF').strokeWidth(1)
          Circle().width(112).height(112).fill('#31578E').stroke('#80B5DAFF').strokeWidth(1)
          Circle().width(86).height(86).fill(Color.Transparent).stroke('#377EB0EC').strokeWidth(1)
          Circle().width(60).height(60).fill('#4F7CCE').stroke('#70CBDEFF').strokeWidth(1)
          Text('♫').fontSize(35).fontColor('#ECF5FF')
        }.id('music-artwork').width(146).height(146).borderRadius(73).clip(true).shadow({ radius: 26, color: '#283B68A7', offsetY: 8 }).accessibilityText('音乐图标')
        }
        Text(this.state.track?.title || '尚未选择音乐').id('music-title').fontSize(23).fontWeight(FontWeight.Bold).maxLines(2).textAlign(TextAlign.Center)
        Text(this.state.track?.kind === 'voice' ? `${Math.round(this.state.duration / 1000)} 秒语音` : this.state.track?.artist || '').id('music-artist').fontSize(15).fontColor('#718298')
        Text(this.state.state === 'loading' ? '准备中…' : `${this.state.state === 'playing' ? '播放中' : this.state.state === 'error' ? '播放失败' : this.state.state === 'completed' ? '播放结束' : '已暂停'} · ${(this.state.position / 1000).toFixed(1)} / ${(this.state.duration / 1000).toFixed(1)} 秒`)
          .id('music-status').fontSize(13).fontColor('#718298')
        Slider({ value: this.seeking ? this.seekPosition : this.state.position, min: 0, max: Math.max(1, this.state.duration), step: 100 })
          .id('music-seek').width('100%').selectedColor('#6196DF').trackColor('#1F557DAA').blockColor('#F6FAFF').trackThickness(3).enabled(this.state.duration > 0 && this.state.state !== 'loading')
          .onChange((value: number, mode: SliderChangeMode) => {
            this.seekPosition = value; this.seeking = mode === SliderChangeMode.Begin || mode === SliderChangeMode.Moving;
            if (mode === SliderChangeMode.End || mode === SliderChangeMode.Click) this.player?.seek(value);
          })
        Row() { Text(this.time(this.state.position)).fontSize(12); Blank(); Text(this.time(this.state.duration)).fontSize(12) }.width('100%')
        if (this.state.track?.kind === 'voice') {
          Row({ space: 8 }) {
            Text(this.state.speedConfirmed === false ? '倍率未确认' : this.state.speedBusy ? '正在调整…' : `播放速度 ${this.state.speed || 1}×`).id('voice-speed-state').fontSize(12).fontColor('#718298').layoutWeight(1)
            ForEach(this.state.speeds || [1], (rate: number) => {
              Button(`${rate}×`).id(`voice-speed-${rate}`).fontSize(12).height(38).padding({ left: 12, right: 12 })
                .backgroundColor((this.state.speed || 1) === rate ? '#31517FE5' : '#14557DAA').fontColor('#31598C').borderRadius(19)
                .enabled(!this.state.speedBusy && this.state.speedConfirmed !== false && this.state.state !== 'loading')
                .onClick(() => this.player?.setSpeed(rate))
            }, (rate: number) => `${rate}`)
          }.width('100%').padding({ top: 4, bottom: 4 })
        }
        Row({ space: 16 }) {
          Button(this.state.track?.kind === 'voice' ? '上一条' : '上一首').id('music-previous').fontSize(12).height(44).attributeModifier(this.buttonGlass).borderRadius(22).clip(true).fontColor('#41638C').enabled(this.state.canPrevious).onClick(() => this.player?.previous())
          Button(this.state.state === 'playing' ? '暂停' : this.state.speedConfirmed === false ? '重新打开' : '播放').id('music-toggle').fontSize(16).fontWeight(FontWeight.Medium).width(94).height(54).backgroundColor('#517FE5').fontColor(Color.White).border({ width: 1, color: '#80B2D1FF' }).shadow({ radius: 14, color: '#24517FE5', offsetY: 5 }).enabled(!!this.state.track && this.state.state !== 'loading').onClick(() => this.toggle())
          Button(this.state.track?.kind === 'voice' ? '下一条' : '下一首').id('music-next').fontSize(12).height(44).attributeModifier(this.buttonGlass).borderRadius(22).clip(true).fontColor('#41638C').enabled(this.state.canNext).onClick(() => this.player?.next())
        }
        if (this.state.track?.kind !== 'voice') {
        Row({ space: 12 }) {
          Text('播放模式').fontSize(13).fontColor('#718298')
          Select([{ value: '顺序播放' }, { value: '单曲循环' }, { value: '列表循环' }, { value: '随机播放' }])
            .id('music-mode').selected(['sequence', 'single', 'list', 'shuffle'].indexOf(this.state.mode)).value(this.modeLabel())
            .layoutWeight(1).onSelect((index: number) => this.player?.setMode(['sequence', 'single', 'list', 'shuffle'][index]))
        }.width('100%')
        }
        if (this.state.error) { Text(this.state.error).id('music-error').fontSize(13).fontColor('#B44739') }
        if (this.state.speedError) { Text(this.state.speedError).id('music-speed-error').fontSize(13).fontColor('#B44739') }
        Text(this.state.sessionReady ? '已接入系统媒体播控' : '系统媒体播控暂不可用').id('music-session-state').fontSize(12).fontColor('#718298')
        Column({ space: 4 }) {
          Text('锁屏与控制中心').fontSize(12).fontColor('#718298')
          Text(this.state.systemMetadata?.confirmed ? this.state.systemMetadata.private ? '系统标题已隐藏' : '系统标题已同步' : '系统标题尚未确认').id('music-system-privacy').fontSize(12).fontColor('#718298')
          if (this.state.systemMetadata?.confirmed) {
            Text(this.state.systemMetadata.title).id('music-system-title').fontSize(13).fontColor('#233650').maxLines(1)
            Text(this.state.systemMetadata.artist).id('music-system-artist').fontSize(11).fontColor('#718298').maxLines(1)
          }
        }.width('100%').padding(12).attributeModifier(this.glass)
        Text(this.state.backgroundReady ? '后台音频任务已启用' : this.state.state === 'playing' ? '仅前台播放，后台音频未启用' : '暂停时释放后台音频任务')
          .id('music-background-state').fontSize(12).fontColor('#718298')
        this.progressLink()
        Text(this.state.track?.kind === 'voice' ? `当前语音队列 · ${this.state.queue.length} 条` : `当前播放队列 · ${this.state.queue.length} 首已下载音乐`).id('music-queue-count').fontSize(13).fontColor('#718298').width('100%')
        List({ space: 4 }) {
          ForEach(this.state.queue, (track: MusicTrack, index: number) => {
            ListItem() {
              Row({ space: 4 }) {
                Text(`${musicEntryKey(track) === this.currentKey ? '♫ ' : ''}${track.title}${this.duplicateIds.has(track.id) ? ` · 第 ${index + 1} 条` : ''}`).fontSize(14).padding(8).layoutWeight(1)
                  .id(this.entryControl('music-track-', track)).onClick(() => this.player?.select(track, this.state.queue))
                Button('↑').id(this.entryControl('music-up-', track)).fontSize(14).width(36).height(40).padding(0).backgroundColor(Color.Transparent).fontColor('#597CA8').accessibilityText('曲目上移').enabled(index > 0).onClick(() => this.player?.move(musicEntryKey(track), -1))
                Button('↓').id(this.entryControl('music-down-', track)).fontSize(14).width(36).height(40).padding(0).backgroundColor(Color.Transparent).fontColor('#597CA8').accessibilityText('曲目下移').enabled(index + 1 < this.state.queue.length).onClick(() => this.player?.move(musicEntryKey(track), 1))
                Button('移除').id(this.entryControl('music-remove-', track)).fontSize(11).height(40).padding({ left: 8, right: 8 }).backgroundColor(Color.Transparent).fontColor('#597CA8').onClick(() => this.player?.remove(musicEntryKey(track)))
              }.width('100%')
            }
          }, (track: MusicTrack, index: number) => `${musicEntryKey(track)}:${index}:${musicEntryKey(track) === this.currentKey}:${this.duplicateIds.has(track.id)}`)
        }.width('100%').height(140)
        }.width('100%').constraintSize({ maxWidth: 680 }).padding({ bottom: 16 })
        }.layoutWeight(1).width('100%')
      }.id('music-player-surface').padding(16).width('100%').height('100%')
    }
  }
}
