import { LocalScheduledTime, localScheduledParts, localScheduledText } from '../core/LocalScheduledTime';
import { GlassStyle } from './GlassStyle';

// Keep native selected seeds private and stable for this picker lifetime.
// Wheel callbacks update civil fields, never the selected seed of another wheel.
@Component
export struct ScheduledLocalPicker {
  @Prop clock:number=0;
  @Prop selected:number=0;
  @Prop title:string='';
  @Prop demo:boolean=false;
  @Prop disabled:boolean=false;
  @Prop error:string='';
  @Prop prefix:string='scheduled-create-custom';
  onCancel:()=>void=()=>{};
  onApply:(parts:LocalScheduledTime)=>void=()=>{};
  @State private parts:LocalScheduledTime={year:2004,month:1,day:1,hour:0,minute:0};
  @State private dateSeed:Date=new Date(0);
  @State private timeSeed:Date=new Date(0);
  @State private start:Date=new Date(0);
  @State private end:Date=new Date(0);
  @State private issue:string='';
  private glass:GlassStyle=new GlassStyle(false,false,26);
  aboutToAppear():void{
    try{this.parts=localScheduledParts(this.selected);this.dateSeed=new Date(this.parts.year,this.parts.month-1,this.parts.day,12);this.timeSeed=new Date(2000,0,15,this.parts.hour,this.parts.minute);this.start=new Date(this.clock*1000);this.end=new Date(Math.min(this.clock+2592000,2147483647)*1000);}
    catch(_){this.issue='本地日期来源无效，请取消后重新核对';}
  }
  aboutToDisappear():void{this.parts={year:2004,month:1,day:1,hour:0,minute:0};this.dateSeed=new Date(0);this.timeSeed=new Date(0);this.start=new Date(0);this.end=new Date(0);}
  private dateChanged(value:Date):void{this.parts={year:value.getFullYear(),month:value.getMonth()+1,day:value.getDate(),hour:this.parts.hour,minute:this.parts.minute};}
  private timeChanged(value:TimePickerResult):void{this.parts={year:this.parts.year,month:this.parts.month,day:this.parts.day,hour:value.hour,minute:value.minute};}
  build(){
    Column({space:12}){
      Scroll(){Column({space:16}){
        if(this.demo){Text('合成演示 · 不会按时发送真实消息').fontSize(12).fontColor('#A46B1F').width('100%')}
        Text(this.title).id(`${this.prefix}-chat`).fontSize(23).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
        Text('自定义日期与时间').id(`${this.prefix}-title`).fontSize(18).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
        Text(`候选：${localScheduledText(this.parts)}`).id(`${this.prefix}-preview`).fontSize(16).fontColor('#336798').width('100%')
        DatePicker({start:this.start,end:this.end,selected:this.dateSeed}).id(`${this.prefix}-date`).height(160).width('100%').enabled(!this.disabled&&!this.issue).onDateChange((value:Date)=>this.dateChanged(value))
        TimePicker({selected:this.timeSeed}).id(`${this.prefix}-time`).useMilitaryTime(true).height(140).width('100%').enabled(!this.disabled&&!this.issue).onChange((value:TimePickerResult)=>this.timeChanged(value))
        Text('设备本地时间，精确到分钟。须在本次核对时间的3分钟后、30天内；夏令时缺失或重复的本地时间不能使用。').id(`${this.prefix}-hint`).fontSize(12).fontColor('#718298').width('100%')
        if(this.error||this.issue){Text(this.error||this.issue).id(`${this.prefix}-error`).fontSize(13).fontColor('#B44739').width('100%')}
      }.padding(18).width('100%').alignItems(HorizontalAlign.Start).attributeModifier(this.glass)}.width('100%').layoutWeight(1).align(Alignment.Top).scrollBar(BarState.Auto)
      Row({space:8}){
        Button('取消选择').id(`${this.prefix}-cancel`).layoutWeight(1).fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.disabled).onClick(()=>this.onCancel())
        Button('使用此时间').id(`${this.prefix}-apply`).layoutWeight(1).enabled(!this.disabled&&!this.issue).onClick(()=>this.onApply({year:this.parts.year,month:this.parts.month,day:this.parts.day,hour:this.parts.hour,minute:this.parts.minute}))
      }.padding(10).width('100%').attributeModifier(this.glass)
    }.width('100%').height('100%')
  }
}
