import { ForumTopicReads, TopicReadSnapshot, emptyTopicRead } from '../core/ForumTopicReads';
import { AppSession } from '../platform/AppSession';
import { ContentScope } from '../core/ContentProtection';
import { GlassStyle } from './GlassStyle';
@Component
export struct ForumTopicReadPanel {
  @Prop chatId: number = 0;
  @Prop topicId: number = 0;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  onBusyChange: (busy: boolean) => void = () => {};
  @State private state: TopicReadSnapshot = emptyTopicRead();
  private actor: ForumTopicReads | undefined;
  private scope: number = 0;
  private active: boolean = false;
  private unsubscribe: (() => void) | undefined;
  private content: ContentScope | undefined;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.actor = AppSession.current?.topicReads;
    this.content = AppSession.content?.open(); this.content?.update([this.chatId]);
    this.onBackHandler(() => { if (!this.state.busy) this.onClose(); });
    this.unsubscribe = this.actor?.subscribe(() => { if (this.active) { const next = this.actor!.snapshot(); this.state = next.scope === this.scope ? next : emptyTopicRead(); this.onBusyChange(this.state.busy); } });
    this.load();
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); this.content?.close(); this.actor?.close(this.scope); this.onBusyChange(false); this.onBackHandler(undefined); }
  private async load(): Promise<void> {
    if (this.state.busy) return;
    try { const work = this.actor?.open(this.chatId, this.topicId); this.scope = this.actor?.snapshot().scope || 0; this.state = this.actor?.snapshot() || emptyTopicRead(); await work; }
    catch (_) { if (this.active) this.state.error = '话题未读范围暂不可用，请返回后重试'; }
  }
  private async confirm(): Promise<void> {
    try { await this.actor?.commit(this.scope); }
    catch (_) { if (this.active) this.state.error = '请重新读取话题范围后再确认'; }
  }
  build() {
    Column({ space: 18 }) {
      Row({ space: 10 }) {
        Button('返回话题').id('topic-read-back').enabled(!this.state.busy).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.onClose())
        Text('话题已读').fontSize(22).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.width('100%').padding(12).attributeModifier(this.glass)
      if (this.state.busy) { LoadingProgress().width(30).height(30) }
      Column({ space: 16 }) {
        Text(this.state.name || '正在确认话题').id('topic-read-name').fontSize(20).fontColor('#233650')
        Text(this.state.unread < 0 ? '未读数待确认' : `未读消息：${this.state.unread}`).id('topic-read-count').fontSize(15).fontColor('#597CA8')
        Text('仅标记当前话题，不改变其他话题；确认前会重新检查最新消息范围。').id('topic-read-scope').fontSize(13).fontColor('#718298')
        if (this.state.ready) {
          Text('将此话题标记为已读？').id('topic-read-confirmation').fontSize(16).fontColor('#233650')
          Button('确认标记已读').id('topic-read-confirm').enabled(!this.state.busy).onClick(() => this.confirm())
        }
        if (this.state.notice) { Text(this.state.notice).id('topic-read-notice').fontSize(14).fontColor('#187CFF') }
        if (this.state.error) { Text(this.state.error).id('topic-read-error').fontSize(13).fontColor('#B44739') }
      }.width('100%').padding(22).attributeModifier(this.glass).alignItems(HorizontalAlign.Start)
      Button('重新读取未读范围').id('topic-read-reload').fontSize(13).enabled(!this.state.busy).onClick(() => this.load())
      Blank().layoutWeight(1)
    }.padding(12).width('100%').height('100%')
  }
}
