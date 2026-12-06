import { ChannelComments, CommentsSnapshot, emptyComments } from '../core/ChannelComments';
import { MessageSummary } from '../core/Models';
import { TelegramService } from '../core/TelegramService';
import { ContentScope, messageSources } from '../core/ContentProtection';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';
import { MessageText } from './MessageText';
import { UnsupportedContentCard } from './UnsupportedContentCard';

@Component
export struct ChannelCommentsPanel {
  @Prop channelId: number = 0;
  @Prop postId: number = 0;
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onSelect: (message: MessageSummary) => Promise<void> = async () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: CommentsSnapshot = emptyComments();
  @State private revealed: boolean = false;
  @State private error: string = '';
  @State private opening: boolean = false;
  @State private listWidth: number = 320;
  private actor: ChannelComments | undefined;
  private service: TelegramService | undefined;
  private scope: number = 0;
  private active: boolean = false;
  private content: ContentScope | undefined;
  private unsubscribers: (() => void)[] = [];
  private input: TextAreaController = new TextAreaController();
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  private scroller: Scroller = new Scroller();
  aboutToAppear(): void {
    this.active = true; this.service = AppSession.current; this.actor = this.service?.comments;
    this.content = AppSession.content?.open(); this.content?.update([0]);
    if (this.service && this.actor) this.unsubscribers = [this.actor.subscribe(() => this.refresh()), this.service.subscribe(() => this.refresh())];
    this.unsubscribers.push(AppSession.privacy.subscribe(() => this.refresh()));
    this.onBackHandler(() => { if (!this.opening) { this.input.stopEditing(); this.onClose(); } });
    this.load('open');
  }
  aboutToDisappear(): void {
    this.active = false; this.input.stopEditing(); this.unsubscribers.forEach(fn => fn()); this.unsubscribers = [];
    this.actor?.close(this.scope); this.content?.close(); this.onBackHandler(undefined);
    this.actor = undefined; this.service = undefined; this.state = emptyComments();
  }
  private refresh(): void {
    if (!this.active) return;
    if (!this.service || this.service !== AppSession.current || !AppSession.visible || this.service.auth.state !== 'authorizationStateReady') {
      this.revealed = false; this.state = emptyComments(); return;
    }
    const state = this.actor?.snapshot();
    if (!state || state.scope !== this.scope) { this.revealed = false; this.state = emptyComments(); return; }
    this.state = state;
    this.content?.update(state.chatId ? [this.channelId, state.chatId].concat(messageSources(state.messages)) : [0]);
    const privacy = AppSession.privacy.snapshot();
    this.revealed = !privacy.required || privacy.canRevealProtected;
  }
  private async load(action: string): Promise<void> {
    const actor = this.actor;
    if (!actor || !this.active || this.state.busy || this.opening) return;
    this.input.stopEditing(); this.error = '';
    try {
      const work = action === 'open' ? actor.open(this.channelId, this.postId) : action === 'send' ? actor.send() : actor.refresh(action === 'older');
      this.scope = actor.snapshot().scope; this.refresh(); await work;
      if (this.active) this.scroller.scrollEdge(action === 'older' ? Edge.Top : Edge.Bottom);
    } catch (_) { if (this.active) this.error = '评论操作未完成，请刷新核对后再试。发送结果不明时，请先查看最新评论。'; }
    finally { this.refresh(); }
  }
  private async locate(message: MessageSummary): Promise<void> {
    if (this.opening || this.state.busy || !this.revealed || this.state.stale || !this.state.loaded) return;
    this.input.stopEditing(); this.opening = true; this.error = '';
    try { await this.onSelect(message); }
    catch (_) { if (this.active) this.error = '未能定位，请刷新后重试'; }
    finally { if (this.active) this.opening = false; }
  }
  build() {
    Column({ space: 10 }) {
      Row({ space: 8 }) {
        Button('返回帖子').id('comments-back').enabled(!this.opening).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => { this.input.stopEditing(); this.onClose(); })
        Text('帖子评论').fontSize(22).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
        if (this.state.busy) { LoadingProgress().width(24).height(24) }
      }.width('100%').padding(10).attributeModifier(this.glass)
      if (this.demo) { Text('离线演示 · 仅修改合成评论').fontSize(12).fontColor('#A16E31').width('100%') }
      if (this.error || this.state.error) { Text(this.error || this.state.error).id('comments-error').fontSize(13).fontColor('#B44739').width('100%') }
      if (this.state.notice) { Text(this.state.notice).id('comments-notice').fontSize(13).fontColor('#187CFF').width('100%') }
      if (!this.revealed) { Text('评论已隐藏；返回帖子后可重新打开').fontSize(14).fontColor('#718298').layoutWeight(1) }
      else {
        Row({ space: 8 }) {
          Button('更早评论').id('comments-older').enabled(this.state.loaded && !this.state.exhausted && !this.state.stale && !this.state.busy && !this.opening).onClick(() => this.load('older'))
          Button('最新评论').id('comments-refresh').enabled(!this.state.busy && !this.opening).onClick(() => this.load(this.state.chatId ? 'refresh' : 'open'))
        }.width('100%')
        if (this.state.stale) { Text('帖子或评论有变化，请刷新核对。').fontSize(13).fontColor('#A16E31').width('100%') }
        Scroll(this.scroller) {
          Column({ space: 12 }) {
            if (this.state.loaded && !this.state.messages.length) { Text('本页没有更早的评论，可切回最新评论。').fontSize(14).fontColor('#718298') }
            ForEach(this.state.messages, (message: MessageSummary) => {
              Row() {
                if (message.outgoing) { Blank().layoutWeight(1) }
                Column({ space: 6 }) {
                  Text(message.id === this.state.threadId ? '讨论组中的帖子原文' : message.senderName || '群成员').fontSize(12).fontColor('#62758E')
                  if (message.unsupported) { UnsupportedContentCard({ info: message.unsupported }) }
                  if (!message.unsupported || message.unsupported.hasCaption) { MessageText({ text: message.text || '媒体消息', entities: message.textEntities || [], textId: `comment-${message.id}`, maxWidth: Math.max(1, Math.min(460, this.listWidth * 0.88 - 28)), pointSize: 16 }) }
                  if (message.media) { Text('媒体内容可在讨论组中打开').fontSize(12).fontColor('#718298') }
                  Text(`${new Date(message.date * 1000).toLocaleString()}${message.state === 'pending' ? ' · 发送中' : message.state === 'failed' ? ' · 发送失败' : ''}`).fontSize(10).fontColor('#8996A7')
                  Button('在讨论组定位').id(`comment-locate-${message.id}`).height(30).fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent)
                    .enabled(!this.opening && !this.state.busy && !this.state.stale && message.state === 'sent').onClick(() => this.locate(message))
                }.alignItems(HorizontalAlign.Start).padding(14).constraintSize({ maxWidth: Math.max(1, Math.min(488, this.listWidth * 0.88)) }).backgroundColor(message.outgoing ? '#CDE0FB' : '#CEFFFFFF').borderRadius(22)
                if (!message.outgoing) { Blank().layoutWeight(1) }
              }.width('100%')
            }, (message: MessageSummary) => `${message.id}:${message.state}:${message.text}:${JSON.stringify(message.unsupported || null)}`)
          }.width('100%').padding(10)
        }.width('100%').layoutWeight(1).onSizeChange((oldSize: SizeOptions, newSize: SizeOptions) => { this.listWidth = Math.max(1, Number(newSize.width) - 20); })
        Row({ space: 8 }) {
          TextArea({ text: this.state.text, placeholder: this.state.canSend ? '写一条评论' : '当前只读，请核对讨论组权限', controller: this.input })
            .id('comments-text').maxLength(4096).constraintSize({ minHeight: 46, maxHeight: 120 }).layoutWeight(1).backgroundColor('#70FFFFFF')
            .enabled(this.state.loaded && !this.state.busy && !this.opening).onChange((value: string) => this.actor?.changeText(value))
          Button('发送').id('comments-send').enabled(this.state.canSend && !this.state.stale && !this.state.busy && !this.opening && !!this.state.text.trim()).onClick(() => this.load('send'))
        }.width('100%').padding(10).attributeModifier(this.glass)
      }
    }.padding(12).width('100%').height('100%')
  }
}
