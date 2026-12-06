import { ScheduledCancellation, ScheduledCancelSnapshot, emptyScheduledCancel } from '../core/ScheduledCancellation';
import { AppSession } from '../platform/AppSession';
import { ContentScope } from '../core/ContentProtection';
import { GlassStyle } from './GlassStyle';
import { scheduledDateText, scheduledRepeatText } from '../core/ScheduledTimeText';

@Component
export struct ScheduledCancelPanel {
  @Prop chatId: number = 0;
  @Prop messageId: number = 0;
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onProtectionReady: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: ScheduledCancelSnapshot = emptyScheduledCancel();
  private actor: ScheduledCancellation | undefined;
  private unsubscribe: (() => void) | undefined;
  private content: ContentScope | undefined;
  private active: boolean = false;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.actor = AppSession.current?.scheduledCancellation; this.content = AppSession.content?.open(); this.content?.update([0]);
    this.onProtectionReady();
    this.unsubscribe = this.actor?.subscribe(() => { if (this.active && this.actor) { const next = this.actor.snapshot(); this.content?.update(next.sources); this.state = next; } });
    this.onBackHandler(() => { if (!this.state.busy) this.onClose(); }); this.read();
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); this.actor?.close(this.state.scope); this.content?.close(); this.onBackHandler(undefined); }
  private async read(): Promise<void> { try { await this.actor?.open(this.chatId,this.messageId); } catch (_) { if (this.active) { const failed=emptyScheduledCancel(); failed.error='无法读取当前消息，请返回队列检查'; this.state=failed; } } }
  private async confirm(): Promise<void> { try { await this.actor?.confirm(this.state.scope); } catch (_) { if (this.active) { this.state.canCancel=false; this.state.error='请返回队列，重新核对消息'; } } }
  private scheduleLabel(): string {
    if (this.state.schedule?.kind === 'whenOnline') return '对方上线时发送';
    if (this.state.schedule?.kind === 'videoProcessing') return '视频处理完成后发送';
    const period = this.state.schedule?.repeatPeriod || 0;
    const repeat = period ? ` · ${scheduledRepeatText(period)}重复` : '';
    return this.state.schedule ? `原计划：${scheduledDateText(this.state.schedule.sendDate)}${repeat}` : '';
  }
  build() {
    Column({ space: 14 }) {
      Row({ space: 8 }) {
        Button('返回队列').id('scheduled-cancel-back').enabled(!this.state.busy).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.onClose())
        Text('取消定时消息').fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.padding(10).width('100%').attributeModifier(this.glass)
      Scroll() {
        Column({ space: 15 }) {
          if (this.demo) { Text('合成演示 · 只移除本地演示队列项').id('scheduled-cancel-demo').fontSize(12).fontColor('#A46B1F').width('100%') }
          if (this.state.loading || this.state.busy) { LoadingProgress().width(32).height(32) }
          if (this.state.title) {
            Text(this.state.title).id('scheduled-cancel-chat').fontSize(19).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
            Text(this.scheduleLabel()).id('scheduled-cancel-schedule').fontSize(12).fontColor('#718298').width('100%')
            Text('计划时间为设备本地时间 · 24小时制').id('scheduled-cancel-time-zone').fontSize(11).fontColor('#718298').width('100%')
            Text('内容摘要 · 最多预览500字').fontSize(11).fontColor('#718298').width('100%')
            Text(this.state.text).id('scheduled-cancel-text').fontSize(16).fontColor('#233650').maxLines(12).width('100%').padding(14).backgroundColor('#EDF4FC').borderRadius(18)
            if (this.state.schedule?.repeatPeriod) { Text('取消此条也会移除它的后续重复计划，请一并核对。').id('scheduled-cancel-repeat-warning').fontSize(13).fontColor('#A16E31').width('100%') }
          }
          if (this.state.status === 'removed') {
            Text('已从定时队列移除，回读未发现此消息').id('scheduled-cancel-removed').fontSize(16).fontColor('#317D54').width('100%')
            Text('队列结果不能证明此前是否已发生投递，请按需检查聊天记录。').fontSize(12).fontColor('#718298').width('100%')
          } else {
            Text('确认后请求删除当前这1条定时消息。不会把它改为立即发送；取消无法撤销。请核对会话、内容和原计划时间。').id('scheduled-cancel-warning').fontSize(14).fontColor('#A16E31').padding(14).width('100%').backgroundColor('#FFF1DC').borderRadius(18)
            Button(this.state.busy ? '正在核对并取消…' : '确认取消这1条').id('scheduled-cancel-confirm').width('100%').backgroundColor('#BB4E42')
              .enabled(this.state.canCancel && this.state.status === 'ready' && !this.state.loading && !this.state.busy).onClick(() => this.confirm())
          }
          if (this.state.error) { Text(this.state.error).id('scheduled-cancel-error').fontSize(13).fontColor('#B44739').width('100%') }
          if (this.state.status !== 'unconfirmed' && this.state.status !== 'removed') {
            Button('重新核对').id('scheduled-cancel-refresh').width('100%').enabled(!this.state.loading && !this.state.busy).onClick(() => this.read())
          }
        }.padding(18).width('100%').alignItems(HorizontalAlign.Start).attributeModifier(this.glass)
      }.width('100%').layoutWeight(1)
    }.padding(12).width('100%').height('100%')
  }
}
