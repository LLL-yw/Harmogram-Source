import { ChatSummary, MediaSummary } from '../core/Models';
import { MessageDeepLinks, MessageLinkSnapshot, copyOpenedVoice } from '../core/MessageDeepLinks';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';
import { ForumPanel } from './ForumPanel';
import { ContentScope } from '../core/ContentProtection';
import { LinkedVideoPanel } from './LinkedVideoPanel';
import { LinkedAudioPanel } from './LinkedAudioPanel';

@Component
export struct MessageLinkPanel {
  @Prop initialLink: string = '';
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onConsumed: () => void = () => {};
  onOpen: (chat: ChatSummary, messageId: number) => Promise<void> = async () => {};
  onBusyChange: (busy: boolean) => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: MessageLinkSnapshot = { scope: 0, busy: false, loaded: false, chatId: 0, messageId: 0, title: '', text: '', topicKind: '', topicId: 0, canOpen: false, canReadTopic: false, notice: '', error: '' };
  @State private forumChat: number = 0;
  @State private forumTopic: number = 0;
  @State private forumMessage: number = 0;
  private forumBack: (() => void) | undefined;
  private videoBack: (() => void) | undefined;
  private audioBack: (() => void) | undefined;
  private stopAudio: (() => Promise<void>) | undefined;
  @State private audioShown: boolean = false;
  @State private audioOutgoing: boolean = false;
  @State private audioTimestamp: number = 0;
  @State private audio: MediaSummary = { kind: 'audio', width: 0, height: 0, duration: 0, caption: '', fileName: '', spoiler: false,
    file: { id: 0, size: 0, expectedSize: 0, downloadedSize: 0, path: '', canDownload: false, downloading: false, completed: false, error: '' } };
  @State private videoShown: boolean = false;
  @State private videoTimestamp: number = 0;
  @State private video: MediaSummary = { kind: 'video', width: 0, height: 0, duration: 0, caption: '', fileName: '', spoiler: false,
    file: { id: 0, size: 0, expectedSize: 0, downloadedSize: 0, path: '', canDownload: false, downloading: false, completed: false, error: '' } };
  @State private opening: boolean = false;
  @State private error: string = '';
  private links: MessageDeepLinks | undefined;
  private unsubscribe: (() => void) | undefined;
  private active: boolean = false;
  private contentScope: ContentScope | undefined;
  private scope: number = 0;
  private input: string = '';
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.input = this.initialLink; this.onConsumed(); this.links = AppSession.current?.links;
    this.contentScope = AppSession.content?.open();
    this.onBackHandler(() => this.back());
    this.unsubscribe = this.links?.subscribe(() => {
      if (!this.active) return;
      const state = this.links!.snapshot();
      if (state.scope === this.scope && this.audioShown && this.audio.kind === 'voice' && state.canPlayVoice && state.voiceListened === true && this.audio.listened !== true &&
        state.chatId === this.audio.sourceChatId && state.messageId === this.audio.sourceMessageId && state.mediaFileId === this.audio.file.id) this.audio = copyOpenedVoice(this.audio);
      if (!state.canPlayVideo) this.videoShown = false;
      if (!(this.audio.kind === 'voice' ? state.canPlayVoice : state.canPlayAudio) && this.audioShown) {
        this.audioShown = false;
        this.stopAudio?.().catch(() => undefined);
      }
      this.contentScope?.update(state.scope === this.scope && state.loaded ? [state.chatId].concat(state.messageId && state.requiresPrivacy !== false ? [0] : []) : []);
      if (state.scope === this.scope) { this.state = state; this.onBusyChange(state.busy || this.opening); }
      else { this.state = { scope: this.scope, busy: false, loaded: false, chatId: 0, messageId: 0, title: '', text: '', topicKind: '', topicId: 0, canOpen: false, canReadTopic: false, notice: '', error: '预览已失效，请返回' }; this.onBusyChange(false); }
    });
    this.load();
  }
  aboutToDisappear(): void { this.active = false; this.contentScope?.close(); this.unsubscribe?.(); this.links?.close(this.scope); this.input = ''; this.onBusyChange(false); this.onBackHandler(undefined); }
  private back(): void { if (this.audioShown) this.audioBack?.(); else if (this.videoShown) this.videoBack?.(); else if (this.forumChat) this.forumBack?.(); else if (!this.state.busy && !this.opening) this.onClose(); }
  private async load(): Promise<void> {
    this.error = '';
    try {
      if (!this.links) throw new Error('连接不可用');
      const work = this.links.prepare(this.input); this.scope = this.links.snapshot().scope; this.state = this.links.snapshot(); this.onBusyChange(this.state.busy);
      await work; if (this.active) this.state = this.links.snapshot();
    } catch (_) { if (this.active) this.error = '无法读取链接，请重新连接后再试'; }
    finally { if (this.active) this.onBusyChange(false); }
  }
  private async open(): Promise<void> {
    if (!this.links || this.opening || this.state.busy) return;
    this.opening = true; this.error = ''; this.onBusyChange(true);
    try { const target = await this.links.confirm(this.scope); if (this.active) await this.onOpen(target.chat, target.messageId); }
    catch (_) { if (this.active) this.error = '消息已变化或无法定位，请刷新后重试'; }
    finally { if (this.active) { this.opening = false; this.onBusyChange(false); } }
  }
  private async openTopic(): Promise<void> {
    if (!this.links || this.opening || this.state.busy) return;
    this.opening = true; this.error = ''; this.onBusyChange(true);
    try { const target = await this.links.topicTarget(this.scope); if (this.active) { this.forumTopic = target.topicId; this.forumMessage = target.messageId; this.forumChat = target.chatId; } }
    catch (_) { if (this.active) this.error = '话题已变化，请刷新后重试'; }
    finally { if (this.active) { this.opening = false; this.onBusyChange(false); } }
  }
  private async openVideo(): Promise<void> {
    if (!this.links || this.opening || this.state.busy) return;
    this.opening = true; this.error = ''; this.onBusyChange(true);
    try { const target = await this.links.videoTarget(this.scope); if (this.active) { this.video = target.media; this.videoTimestamp = target.timestamp; this.videoShown = true; } }
    catch (_) { if (this.active) this.error = '视频目标已变化，请刷新后重试'; }
    finally { if (this.active) { this.opening = false; this.onBusyChange(false); } }
  }
  private async openAudio(voice: boolean = false): Promise<void> {
    if (!this.links || this.opening || this.state.busy) return;
    this.opening = true; this.error = ''; this.onBusyChange(true);
    try { const target = voice ? await this.links.voiceTarget(this.scope) : await this.links.audioTarget(this.scope); if (this.active) { this.stopAudio = undefined; this.audio = target.media; this.audioOutgoing = this.links.snapshot().messageOutgoing === true; this.audioTimestamp = target.timestamp; this.audioShown = true; } }
    catch (_) { if (this.active) this.error = '音频目标已变化，请刷新后重试'; }
    finally { if (this.active) { this.opening = false; this.onBusyChange(false); } }
  }
  private async refreshVoice(): Promise<void> {
    if (!this.active || !this.audioShown || this.audio.kind !== 'voice' || !this.links) return;
    try {
      const target = await this.links.voiceTarget(this.scope);
      if (this.active && this.audioShown && target.media.file.id === this.audio.file.id) { this.audio = target.media; this.audioOutgoing = this.links.snapshot().messageOutgoing === true; }
    } catch (_) { if (this.active) this.error = '语音内容已变化，请刷新链接'; }
  }
  build() {
    Column({ space: 14 }) {
      if (this.audioShown) {
        LinkedAudioPanel({ media: this.audio, timestamp: this.audioTimestamp, demo: this.demo, outgoing: this.audioOutgoing,
          onPlayback: (stopOwned: () => Promise<void>) => { this.stopAudio = stopOwned; }, onRefresh: () => { this.refreshVoice(); }, onClose: () => { this.audioShown = false; }, onBackHandler: (handler: (() => void) | undefined) => { this.audioBack = handler; } })
      } else if (this.videoShown) {
        LinkedVideoPanel({ media: this.video, timestamp: this.videoTimestamp, demo: this.demo, onClose: () => { this.videoShown = false; }, onBackHandler: (handler: (() => void) | undefined) => { this.videoBack = handler; } })
      } else if (this.forumChat) {
        ForumPanel({ chatId: this.forumChat, topicId: this.forumTopic, messageId: this.forumMessage, demo: this.demo,
          onClose: () => { this.forumChat = 0; }, onBusyChange: this.onBusyChange,
          onBackHandler: (handler: (() => void) | undefined) => { this.forumBack = handler; } })
      } else {
      Row({ space: 10 }) {
        Button('返回').id('deep-link-back').enabled(!this.state.busy && !this.opening).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.back())
        Text('消息链接').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.width('100%').padding(12).attributeModifier(this.glass)
      Scroll() {
        Column({ space: 16 }) {
          if (this.demo) { Text('合成消息预览，不访问真实聊天。').id('deep-link-demo').fontSize(12).fontColor('#A85D28').width('100%') }
          if (this.state.busy || this.opening) { LoadingProgress().width(32).height(32) }
          if (this.state.loaded) {
            Text(this.state.title).id('deep-link-title').fontSize(22).fontWeight(FontWeight.Bold).fontColor('#233650').width('100%')
            Text(this.state.text || '媒体消息').id('deep-link-text').fontSize(15).fontColor('#415976').width('100%')
            if (this.state.topicId) { Text(`话题目标 · ${this.state.topicId}`).id('deep-link-topic').fontSize(12).fontColor('#718298').width('100%') }
            Text(this.state.notice).id('deep-link-notice').fontSize(13).fontColor('#718298').width('100%')
            Button(this.opening ? '定位中…' : '定位原消息').id('deep-link-open').width('100%').enabled(this.state.canOpen && !this.state.busy && !this.opening).onClick(() => this.open())
            if (this.state.canReadTopic) { Button('查看话题消息').id('deep-link-topic-open').width('100%').enabled(!this.state.busy && !this.opening).onClick(() => this.openTopic()) }
            if (this.state.canPlayVideo) { Button('查看定位视频').id('deep-link-video-open').width('100%').enabled(!this.state.busy && !this.opening).onClick(() => this.openVideo()) }
            if (this.state.canPlayAudio) { Button('查看定位音频').id('deep-link-audio-open').width('100%').enabled(!this.state.busy && !this.opening).onClick(() => this.openAudio()) }
            if (this.state.canPlayVoice) { Button('查看定位语音').id('deep-link-voice-open').width('100%').enabled(!this.state.busy && !this.opening).onClick(() => this.openAudio(true)) }
          }
          if (this.state.error || this.error) { Text(this.error || this.state.error).id('deep-link-error').fontSize(14).fontColor('#B44739').width('100%') }
          Button('刷新链接预览').id('deep-link-refresh').width('100%').enabled(!this.state.busy && !this.opening).backgroundColor('#EAF2FF').fontColor('#187CFF').onClick(() => this.load())
        }.width('100%').padding(22).constraintSize({ maxWidth: 620 }).attributeModifier(this.glass)
      }.layoutWeight(1).width('100%')
      }
    }.width('100%').height('100%')
  }
}
