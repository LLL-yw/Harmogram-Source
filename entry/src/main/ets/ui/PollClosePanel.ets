import { PollClosing, PollCloseSnapshot, emptyPollClose } from '../core/PollClosing';
import { pollStatus } from '../core/PollModels';
import { AppSession } from '../platform/AppSession';
import { ContentScope } from '../core/ContentProtection';
import { GlassStyle } from './GlassStyle';

@Component
export struct PollClosePanel {
  @Prop chatId: number = 0;
  @Prop messageId: number = 0;
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: PollCloseSnapshot = emptyPollClose();
  @State private error: string = '';
  private actor: PollClosing | undefined;
  private scope: number = 0;
  private active: boolean = false;
  private unsubscribe: (() => void) | undefined;
  private content: ContentScope | undefined;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.actor = AppSession.current?.pollClosing;
    this.content = AppSession.content?.open(); this.content?.update([this.chatId]);
    this.onBackHandler(() => { if (!this.state.busy) this.onClose(); });
    this.unsubscribe = this.actor?.subscribe(() => {
      if (!this.active) return;
      const next = this.actor!.snapshot();
      if (!next.chatId) { this.onClose(); return; }
      if (next.scope === this.scope) this.state = next;
    });
    this.load();
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); this.content?.close(); this.actor?.close(this.scope); this.onBackHandler(undefined); }
  private async load(): Promise<void> {
    if (this.state.busy || this.state.loading) return;
    try { this.error = ''; const work = this.actor?.open(this.chatId, this.messageId); this.scope = this.actor?.snapshot().scope || 0; this.state = this.actor?.snapshot() || emptyPollClose(); await work; if (!this.actor) this.error = '连接不可用，请返回后重试'; }
    catch (_) { if (this.active) this.error = '投票暂时不可用，请返回后重试'; }
  }
  private async confirm(): Promise<void> { try { this.error = ''; await this.actor?.confirm(this.scope); } catch (_) { if (this.active) this.error = '请刷新后重新核对'; } }
  build() {
    Column({ space: 14 }) {
      Row() {
        Button('返回聊天').id('poll-close-back').enabled(!this.state.busy).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.onClose())
        Text('结束投票').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.width('100%').padding(10).attributeModifier(this.glass)
      Scroll() {
        Column({ space: 14 }) {
          if (this.demo) { Text('离线演示 · 只结束此合成投票，不发送到Telegram').id('poll-close-demo').fontSize(12).fontColor('#A16E31').width('100%') }
          if (this.state.loading) { LoadingProgress().width(32).height(32) }
          if (this.state.poll) {
            Text(this.state.poll.question).id('poll-close-question').fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
            Text(pollStatus(this.state.poll)).id('poll-close-status').fontSize(12).fontColor('#62758E').width('100%')
            ForEach(this.state.poll.order, (index: number) => {
              Text(this.state.poll?.options[index].text || '').id(`poll-close-option-${index}`).fontSize(15).fontColor('#233650').padding(14).width('100%').backgroundColor('#EEF4FC').borderRadius(12)
            }, (index: number) => `${index}:${this.state.poll?.options[index].text}`)
            if (this.state.status === 'accepted') {
              Text('投票已结束，关闭状态已回读确认').id('poll-close-accepted').fontSize(16).fontColor('#317D54').width('100%')
            } else {
              Text('结束后将停止接收新选择，此操作无法撤销。请核对问题和选项后确认。').id('poll-close-warning').fontSize(14).fontColor('#A16E31').padding(14).width('100%').backgroundColor('#FFF1DC').borderRadius(12)
            }
            Button(this.state.busy ? '正在检查并结束…' : '确认结束此投票').id('poll-close-confirm').width('100%').backgroundColor('#BB4E42')
              .enabled(this.state.canClose && !this.state.stale && !this.state.busy && !this.state.loading && this.state.status === 'ready').onClick(() => this.confirm())
          }
          if (this.error || this.state.error) { Text(this.error || this.state.error).id('poll-close-error').fontSize(13).fontColor('#B44739').width('100%') }
          Button('刷新投票状态').id('poll-close-refresh').width('100%').enabled(!this.state.busy && !this.state.loading).onClick(() => this.load())
        }.padding(16).width('100%').alignItems(HorizontalAlign.Start).attributeModifier(this.glass)
      }.width('100%').layoutWeight(1)
    }.padding(14).width('100%').height('100%')
  }
}
