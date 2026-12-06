import { ScheduledRescheduling, ReschedulingSnapshot, emptyRescheduling } from '../core/ScheduledRescheduling';
import { AppSession } from '../platform/AppSession';
import { ContentScope } from '../core/ContentProtection';
import { scheduledDateText, scheduledRepeatText } from '../core/ScheduledTimeText';
import { GlassStyle } from './GlassStyle';
import { LocalScheduledTime, localScheduledParts, localScheduledTimestamp, localScheduledText } from '../core/LocalScheduledTime';

@Component
export struct ScheduledReschedulePanel {
  @Prop chatId:number=0;
  @Prop messageId:number=0;
  @Prop demo:boolean=false;
  onClose:()=>void=()=>{};
  onProtectionReady:()=>void=()=>{};
  onBackHandler:(handler:(()=>void)|undefined)=>void=()=>{};
  @State private state:ReschedulingSnapshot=emptyRescheduling();
  @State private error:string='';
  @State private custom:boolean=false;
  @State private customDate:Date=new Date(0);
  @State private customTime:Date=new Date(0);
  @State private customParts:LocalScheduledTime={year:2004,month:1,day:1,hour:0,minute:0};
  @State private customStart:Date=new Date(0);
  @State private customEnd:Date=new Date(0);
  private actor:ScheduledRescheduling|undefined;
  private content:ContentScope|undefined;
  private unsubscribe:(()=>void)|undefined;
  private active:boolean=false;
  private glass:GlassStyle=new GlassStyle(false,false,26);
  aboutToAppear():void{
    this.active=true;this.actor=AppSession.current?.scheduledRescheduling;this.content=AppSession.content?.open();this.content?.update([0]);this.onProtectionReady();
    this.unsubscribe=this.actor?.subscribe(()=>{if(this.active&&this.actor){const next=this.actor.snapshot();this.content?.update(next.sources.length?next.sources:[0]);this.state=next;if(next.status!=='editing')this.cancelCustom();}});
    this.onBackHandler(()=>this.back());this.read();
  }
  aboutToDisappear():void{this.active=false;this.cancelCustom();this.unsubscribe?.();this.actor?.close(this.state.scope);this.content?.close();this.onBackHandler(undefined);}
  private back():void{if(!this.state.busy){if(this.custom)this.cancelCustom();else this.onClose();}}
  private async read():Promise<void>{try{await this.actor?.open(this.chatId,this.messageId);}catch(_){if(this.active)this.error='当前不能读取此消息的改期，请返回队列刷新';}}
  private async choose(minutes:number):Promise<void>{this.error='';try{await this.actor?.choose(this.state.scope,minutes);}catch(_){if(this.active)this.error='请返回队列重新核对消息与时间';}}
  private async action(confirm:boolean):Promise<void>{this.error='';try{if(confirm)await this.actor?.confirm(this.state.scope);else await this.actor?.review(this.state.scope);}catch(error){if(this.active)this.error=error instanceof Error?error.message:'请重新核对发送时间';}}
  private cancelCustom():void{this.custom=false;this.customDate=new Date(0);this.customTime=new Date(0);this.customStart=new Date(0);this.customEnd=new Date(0);this.customParts={year:2004,month:1,day:1,hour:0,minute:0};this.error='';}
  private async openCustom():Promise<void>{
    const scope=this.state.scope;this.error='';try{const window=await this.actor?.prepareCustom(scope);if(window&&this.active&&this.state.scope===scope&&this.state.status==='editing'){this.customStart=new Date(window.clock*1000);this.customEnd=new Date(Math.min(window.clock+2592000,2147483647)*1000);const parts=localScheduledParts(window.selected);this.customParts=parts;this.customDate=new Date(parts.year,parts.month-1,parts.day,12);this.customTime=new Date(2000,0,15,parts.hour,parts.minute);this.custom=true;}}
    catch(error){if(this.active)this.error=error instanceof Error?error.message:'日期来源无法确认';}
  }
  // Seed native selected values only on opening. Writing them back during a wheel callback
  // can restart its animation and advance the date on an unrelated state refresh.
  private dateChanged(value:Date):void{this.customParts={year:value.getFullYear(),month:value.getMonth()+1,day:value.getDate(),hour:this.customParts.hour,minute:this.customParts.minute};this.error='';}
  private timeChanged(value:TimePickerResult):void{this.customParts={year:this.customParts.year,month:this.customParts.month,day:this.customParts.day,hour:value.hour,minute:value.minute};this.error='';}
  private async applyCustom():Promise<void>{
    this.error='';try{const parts:LocalScheduledTime={year:this.customParts.year,month:this.customParts.month,day:this.customParts.day,hour:this.customParts.hour,minute:this.customParts.minute};localScheduledTimestamp(parts);await this.actor?.chooseDate(this.state.scope,parts);if(this.active&&this.state.status==='editing')this.cancelCustom();}
    catch(error){if(this.active)this.error=error instanceof Error?error.message:'请选择有效的本地日期与时间';}
  }
  build(){
    Column({space:14}){
      Row({space:8}){Button(this.custom?'返回调整':'返回队列').id('reschedule-back').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.busy).onClick(()=>this.back());Text('调整发送时间').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)}.padding(10).width('100%').attributeModifier(this.glass)
      Scroll(){Column({space:16}){
        if(this.demo){Text('合成演示 · 不会按时发送真实消息').id('reschedule-demo').fontSize(12).fontColor('#A46B1F').width('100%')}
        if(this.state.loading||this.state.busy){LoadingProgress().width(32).height(32)}
        if(this.state.title){
          Text(this.state.title).id('reschedule-chat-title').fontSize(23).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
          Text(this.state.text).id('reschedule-text').fontSize(16).fontColor('#233650').width('100%')
          if(!this.custom){
            Text('正文保持原样 · 此处最多预览500字').fontSize(11).fontColor('#718298').width('100%')
            Text(`原时间：${scheduledDateText(this.state.originalDate)}`).id('reschedule-original-date').fontSize(14).fontColor('#718298').width('100%')
            if(this.state.repeatPeriod){Text(`保留重复：${scheduledRepeatText(this.state.repeatPeriod)}`).id('reschedule-repeat').fontSize(13).fontColor('#718298').width('100%')}
            Text('显示设备本地时间 · 24小时制。快捷时间从本次读取的 TDLib 当前时间起算。').id('reschedule-time-zone').fontSize(12).fontColor('#718298').width('100%')
          }
          if(this.state.status==='editing'&&this.custom){
            Text('自定义日期与时间').id('reschedule-custom-title').fontSize(18).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
            Text(`候选：${localScheduledText(this.customParts)}`).id('reschedule-custom-preview').fontSize(16).fontColor('#336798').width('100%')
            DatePicker({start:this.customStart,end:this.customEnd,selected:this.customDate}).id('reschedule-custom-date').height(160).width('100%').enabled(!this.state.busy).onDateChange((value:Date)=>this.dateChanged(value))
            TimePicker({selected:this.customTime}).id('reschedule-custom-time').useMilitaryTime(true).height(140).width('100%').enabled(!this.state.busy).onChange((value:TimePickerResult)=>this.timeChanged(value))
            Text('选择设备本地日期与时间，精确到分钟。须在本次核对时间的3分钟后、30天内；夏令时缺失或重复的本地时间不能使用。').id('reschedule-custom-hint').fontSize(12).fontColor('#718298').width('100%')
          }
          if(this.state.status==='editing'&&!this.custom){
            Row({space:8}){
              Button('30分钟后').id('reschedule-preset-30').layoutWeight(1).height(42).fontSize(12).fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.busy).onClick(()=>this.choose(30))
              Button('2小时后').id('reschedule-preset-120').layoutWeight(1).height(42).fontSize(12).fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.busy).onClick(()=>this.choose(120))
              Button('24小时后').id('reschedule-preset-1440').layoutWeight(1).height(42).fontSize(12).fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.busy).onClick(()=>this.choose(1440))
            }.width('100%')
            Button('选择日期与时间…').id('reschedule-custom-open').width('100%').fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.busy).onClick(()=>this.openCustom())
          }
          if(!this.custom&&this.state.selectedDate!==this.state.originalDate){Text(`新时间：${scheduledDateText(this.state.selectedDate)}`).id('reschedule-new-date').fontSize(18).fontColor('#336798').padding(14).width('100%').backgroundColor('#EDF4FC').borderRadius(18)}
          if(this.state.status==='editing'&&!this.custom){
            Text('仅修改这条已定时文字的发送时间，保留内容与重复设置。不立即发送、不新增或删除消息；相册、转发与无法核对的批量范围暂不支持。').id('reschedule-scope').fontSize(13).fontColor('#718298').width('100%')
            Button('核对新时间').id('reschedule-review').width('100%').enabled(!this.state.busy&&this.state.selectedDate!==this.state.originalDate).onClick(()=>this.action(false))
          }
          if(this.state.status==='review'){
            Text('确认会修改这条现有消息的计划时间，并重新核对完整定时队列。其他消息保持原计划。').id('reschedule-reviewed').fontSize(13).fontColor('#718298').width('100%')
            Button('返回调整').id('reschedule-edit').width('100%').fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.busy).onClick(()=>{this.error='';this.actor?.edit(this.state.scope);})
            Button(this.state.busy?'正在改期并核对队列…':'确认修改发送时间').id('reschedule-confirm').width('100%').enabled(!this.state.busy).onClick(()=>this.action(true))
          }
          if(this.state.status==='rescheduled'){
            Text('新发送时间已回读，完整队列已核对一致').id('reschedule-accepted').fontSize(18).fontColor('#317D54').width('100%')
            Text('返回队列可查看当前计划；实际送达、服务器与其他设备同步仍需另行确认。').fontSize(13).fontColor('#718298').width('100%')
          }
        }
        if(this.state.error||this.error){Text(this.state.error||this.error).id('reschedule-error').fontSize(13).fontColor('#B44739').width('100%')}
      }.padding(18).width('100%').alignItems(HorizontalAlign.Start).attributeModifier(this.glass)}.width('100%').layoutWeight(1).align(Alignment.Top).scrollBar(BarState.Auto)
      if(this.custom&&this.state.status==='editing'){
        Row({space:8}){
          Button('取消选择').id('reschedule-custom-cancel').layoutWeight(1).fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.busy).onClick(()=>this.cancelCustom())
          Button('使用此时间').id('reschedule-custom-apply').layoutWeight(1).enabled(!this.state.busy).onClick(()=>this.applyCustom())
        }.padding(10).width('100%').attributeModifier(this.glass)
      }
    }.width('100%').height('100%').padding(12)
  }
}
