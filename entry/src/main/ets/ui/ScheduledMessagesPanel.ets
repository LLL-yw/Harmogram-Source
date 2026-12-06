import { ScheduledMessages, ScheduledSnapshot, ScheduledRow, emptyScheduled } from '../core/ScheduledMessages';
import { MessageSchedule } from '../core/MessageSchedule';
import { ContentScope } from '../core/ContentProtection';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';
import { ScheduledCancelPanel } from './ScheduledCancelPanel';
import { ScheduledReschedulePanel } from './ScheduledReschedulePanel';
import { ScheduledCreatePanel } from './ScheduledCreatePanel';
import { scheduledServerIdentity } from '../core/ScheduledMessageIdentity';
import { scheduledDateText, scheduledRepeatText } from '../core/ScheduledTimeText';
import { ScheduledFilterKind, ScheduledFilterChoice, filterScheduledRows, scheduledFilterChoices } from '../core/ScheduledFilter';

@Component
export struct ScheduledMessagesPanel {
  @Prop chatId: number = 0;
  @Prop demo: boolean = false;
  @Prop canCreate:boolean=false;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private cancelId: number = 0;
  @State private rescheduleId:number=0;
  @State private creating:boolean=false;
  private createBack:(()=>void)|undefined;
  private rescheduleBack:(()=>void)|undefined;
  @State private query: string = '';
  @State private filterKind:ScheduledFilterKind='all';
  private queryController: TextInputController = new TextInputController();
  private cancelBack: (() => void) | undefined;
  @State private state: ScheduledSnapshot = emptyScheduled();
  private actor: ScheduledMessages | undefined;
  private unsubscribe: (() => void) | undefined;
  private content: ContentScope | undefined;
  private active: boolean = false;
  private glass: GlassStyle = new GlassStyle(false, false, 24);
  aboutToAppear(): void {
    this.active = true; this.actor = AppSession.current?.scheduled; this.content = AppSession.content?.open();
    this.content?.update([0]); this.unsubscribe = this.actor?.subscribe(() => this.refresh()); this.onBackHandler(() => this.back()); this.read();
  }
  aboutToDisappear(): void { this.queryController.stopEditing();this.filterKind='all'; this.active = false; this.unsubscribe?.(); this.actor?.close(this.state.scope); this.content?.close(); this.onBackHandler(undefined); }
  private refresh(): void { if (this.active && this.actor) { const next = this.actor.snapshot(); this.content?.update(this.creating || this.cancelId || this.rescheduleId ? [] : next.sources); if (!next.active || this.state.chatId && next.chatId !== this.state.chatId) { this.queryController.stopEditing(); this.query = '';this.filterKind='all'; } this.state = next; } }
  private back(): void { this.queryController.stopEditing(); if(this.creating)this.createBack?.();else if(this.rescheduleId)this.rescheduleBack?.();else if(this.cancelId) this.cancelBack?.(); else this.onClose(); }
  private visibleRows(): ScheduledRow[] {return filterScheduledRows(this.state.rows,this.query,this.filterKind);}
  private async read(): Promise<void> {
    this.queryController.stopEditing();
    try { await this.actor?.open(this.chatId); }
    catch (_) { if (this.active) { const failed = emptyScheduled(); failed.active = true; failed.error = '当前无法读取定时队列，请返回会话重新打开'; this.state = failed; } }
  }
  private label(value: MessageSchedule): string {
    if (!value.known) return '未知定时状态 · 等待刷新';
    if (value.kind === 'whenOnline') return '对方上线时发送';
    if (value.kind === 'videoProcessing') return `视频处理完成后发送 · ${this.date(value.sendDate)}`;
    return `计划于 ${this.date(value.sendDate)}`;
  }
  private date(value: number): string { return scheduledDateText(value); }
  private repeat(value: number): string {
    return scheduledRepeatText(value);
  }
  @Builder private row(item: ScheduledRow) {
    Column({ space: 9 }) {
      Row({ space: 8 }) {
        Text(item.schedule.known ? '◷' : '?').fontSize(22).fontColor(item.schedule.known ? '#187CFF' : '#A46B1F')
        Text(this.label(item.schedule)).id(`scheduled-state-${item.id}`).fontSize(13).fontWeight(FontWeight.Medium).fontColor(item.schedule.known ? '#336798' : '#A46B1F').layoutWeight(1)
        Text(item.kind).fontSize(11).fontColor('#718298')
      }.width('100%')
      Text(item.text).id(`scheduled-text-${item.id}`).fontSize(16).fontColor('#233650').maxLines(8).textOverflow({ overflow: TextOverflow.Ellipsis }).width('100%')
      if (item.schedule.repeatPeriod) { Text(`重复：${this.repeat(item.schedule.repeatPeriod)}`).id(`scheduled-repeat-${item.id}`).fontSize(12).fontColor('#718298') }
      if (!item.canSave) { Text('此消息内容受保护').fontSize(11).fontColor('#A46B1F') }
      if(item.schedule.kind==='atDate'&&!!scheduledServerIdentity(item.id)){Button('调整时间…').id(`scheduled-reschedule-open-${item.id}`).fontSize(12).height(32).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(()=>{this.queryController.stopEditing();this.rescheduleId=item.id;})}
      if (item.schedule.known) { Button('取消定时…').id(`scheduled-cancel-open-${item.id}`).fontSize(12).height(32).fontColor('#AF5145').backgroundColor(Color.Transparent).onClick(() => { this.queryController.stopEditing(); this.cancelId = item.id; }) }
    }.id(`scheduled-row-${item.id}`).alignItems(HorizontalAlign.Start).padding(16).width('100%').attributeModifier(this.glass).borderRadius(24).clip(true)
  }
  build() {
    if(this.creating){
      ScheduledCreatePanel({chatId:this.chatId,demo:this.demo,onProtectionReady:()=>this.content?.update([]),onClose:()=>{this.creating=false;this.read();},onBackHandler:(handler:(()=>void)|undefined)=>this.createBack=handler})
    }else if(this.rescheduleId){
      ScheduledReschedulePanel({chatId:this.chatId,messageId:this.rescheduleId,demo:this.demo,onProtectionReady:()=>this.content?.update([]),onClose:()=>{this.rescheduleId=0;this.read();},onBackHandler:(handler:(()=>void)|undefined)=>this.rescheduleBack=handler})
    }else if (this.cancelId) {
      ScheduledCancelPanel({ chatId: this.chatId, messageId: this.cancelId, demo: this.demo,
        onProtectionReady: () => this.content?.update([]),
        onClose: () => { this.cancelId = 0; this.read(); }, onBackHandler: (handler: (() => void) | undefined) => this.cancelBack = handler })
    } else {
    Column({ space: 12 }) {
      Row({ space: 8 }) {
        Button('返回').id('scheduled-back').fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.back())
        Column({ space: 3 }) {
          Text('定时消息').id('scheduled-title').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650')
          Text(this.state.title || '只读队列').id('scheduled-chat-title').fontSize(12).fontColor('#718298').maxLines(1)
        }.alignItems(HorizontalAlign.Start).layoutWeight(1)
        Button('刷新').id('scheduled-refresh').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.loading).onClick(() => this.read())
      }.padding(10).width('100%').attributeModifier(this.glass)
      if (this.demo) { Text('合成演示 · 不会按时发送；取消与改期需单独确认').id('scheduled-demo').fontSize(12).fontColor('#A46B1F').padding(10).width('100%').backgroundColor('#FFF4E2').borderRadius(14) }
      Text('按消息顺序显示 · 文本最多预览500字 · 媒体仅显示类型和说明').fontSize(11).fontColor('#718298').width('100%').padding({ left: 8, right: 8 })
      Text('计划时间为设备本地时间 · 24小时制').id('scheduled-time-zone').fontSize(11).fontColor('#718298').width('100%').padding({ left: 8, right: 8 })
      if(this.canCreate){Button('新建定时文字…').id('scheduled-create-open').height(38).fontSize(13).width('100%').fontColor('#187CFF').backgroundColor('#E4EFFB').enabled(!this.state.loading).onClick(()=>{this.queryController.stopEditing();this.creating=true;})}
      if (this.state.loading) { Text('正在读取定时队列…').id('scheduled-loading').fontSize(13).fontColor('#718298') }
      if (this.state.error) { Text(this.state.error).id('scheduled-error').fontSize(13).fontColor('#A74A24').padding(12).width('100%').backgroundColor('#FFF1E5').borderRadius(16) }
      if (!this.state.active && !this.state.loading) { Text('页面已失效，请返回会话重新打开').id('scheduled-inactive').fontSize(13).fontColor('#718298') }
      if (this.state.received) {
        Text(this.state.limited ? `显示前 ${this.state.rows.length} / 本次读取 ${this.state.loaded} 条，请使用官方客户端查看其余消息` : `本次读取 ${this.state.rows.length} 条`).id('scheduled-count').fontSize(12).fontColor('#718298').width('100%').padding({ left: 8 })
        if (!this.state.rows.length) { Column({ space: 10 }) { Text('◷').fontSize(48).fontColor('#8CAAD2'); Text('暂无定时消息').id('scheduled-empty').fontSize(19).fontColor('#344A65'); Text('刷新可重新读取当前会话的队列').fontSize(12).fontColor('#718298') }.width('100%').padding(30).attributeModifier(this.glass) }
        if (this.state.rows.length || this.query) {
          Row({space:8}) {
            TextInput({placeholder:'筛选已显示的文字或类型',text:this.query,controller:this.queryController}).id('scheduled-query').maxLength(80).height(46).layoutWeight(1).backgroundColor('#99FFFFFF').borderRadius(23)
              .enabled(!this.state.loading).onChange((value:string)=>this.query=value).onSubmit(()=>this.queryController.stopEditing())
            if(this.query){Button('清除').id('scheduled-query-clear').fontSize(12).height(38).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(()=>{this.queryController.stopEditing();this.query='';})}
          }.width('100%')
          Scroll(){Row({space:8}){
            ForEach(scheduledFilterChoices(),(choice:ScheduledFilterChoice)=>{
              Button(`${choice.label}${this.filterKind===choice.kind?' ✓':''}`).id(`scheduled-kind-${choice.kind}`).fontSize(12).height(34)
                .fontColor(this.filterKind===choice.kind?'#FFFFFF':'#336798').backgroundColor(this.filterKind===choice.kind?'#187CFF':'#E4EFFB')
                .enabled(!this.state.loading).onClick(()=>{this.queryController.stopEditing();this.filterKind=choice.kind;})
            },(choice:ScheduledFilterChoice)=>choice.kind)
          }}.width('100%').height(38).scrollable(ScrollDirection.Horizontal).scrollBar(BarState.Off)
          Text(`显示 ${this.visibleRows().length} / 本次预览 ${this.state.rows.length} 条`).id('scheduled-filter-count').fontSize(12).fontColor('#718298').width('100%').padding({left:8})
          if((this.query.trim()||this.filterKind!=='all')&&this.state.rows.length&&!this.visibleRows().length){Text('已显示的消息中没有匹配项，清除筛选可查看其他消息').id('scheduled-filter-empty').fontSize(13).fontColor('#718298').padding(18).width('100%').attributeModifier(this.glass)}
        }
      }
      List({ space: 12 }) { ForEach(this.visibleRows(), (item: ScheduledRow) => { ListItem() { this.row(item) } }, (item: ScheduledRow) => `${this.state.scope}:${item.id}`) }.layoutWeight(1).width('100%')
    }.width('100%').height('100%').padding(12)
    }
  }
}
