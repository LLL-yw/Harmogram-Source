import { ScheduledTextCreation, ScheduledTextCreationSnapshot, emptyScheduledTextCreation } from '../core/ScheduledTextCreation';
import { AppSession } from '../platform/AppSession';
import { ContentScope } from '../core/ContentProtection';
import { scheduledDateText } from '../core/ScheduledTimeText';
import { GlassStyle } from './GlassStyle';
import { LocalScheduledTime, localScheduledTimestamp } from '../core/LocalScheduledTime';
import { ScheduledLocalPicker } from './ScheduledLocalPicker';

@Component
export struct ScheduledCreatePanel {
  @Prop chatId:number=0;
  @Prop demo:boolean=false;
  onClose:()=>void=()=>{};
  onProtectionReady:()=>void=()=>{};
  onBackHandler:(handler:(()=>void)|undefined)=>void=()=>{};
  @State private state:ScheduledTextCreationSnapshot=emptyScheduledTextCreation();
  @State private error:string='';
  @State private custom:boolean=false;
  @State private customClock:number=0;
  @State private customSelected:number=0;
  private controller:TextAreaController=new TextAreaController();
  private actor:ScheduledTextCreation|undefined;
  private content:ContentScope|undefined;
  private unsubscribe:(()=>void)|undefined;
  private active:boolean=false;
  private glass:GlassStyle=new GlassStyle(false,false,26);
  aboutToAppear():void{
    this.active=true;this.actor=AppSession.current?.scheduledTextCreation;this.content=AppSession.content?.open();this.content?.update([0]);this.onProtectionReady();
    this.unsubscribe=this.actor?.subscribe(()=>{if(this.active&&this.actor){const next=this.actor.snapshot();this.content?.update(next.sources.length?next.sources:[0]);this.state=next;if(next.status!=='editing'){this.controller.stopEditing();this.cancelCustom();}}});
    this.onBackHandler(()=>this.back());this.read();
  }
  aboutToDisappear():void{this.controller.stopEditing();this.active=false;this.cancelCustom();this.unsubscribe?.();this.actor?.close(this.state.scope);this.content?.close();this.onBackHandler(undefined);}
  private back():void{this.controller.stopEditing();if(!this.state.busy){if(this.custom)this.cancelCustom();else this.onClose();}}
  private async read():Promise<void>{try{await this.actor?.open(this.chatId);}catch(_){if(this.active)this.error='当前不能读取定时创建来源，请返回会话重试';}}
  private async choose(minutes:number):Promise<void>{this.controller.stopEditing();this.error='';try{await this.actor?.choose(this.state.scope,minutes);}catch(error){if(this.active)this.error=error instanceof Error?error.message:'时间选择失败';}}
  private async action(kind:string):Promise<void>{
    this.controller.stopEditing();this.error='';
    try{if(kind==='review')await this.actor?.review(this.state.scope);else if(kind==='confirm')await this.actor?.confirm(this.state.scope);else if(kind==='recovery')await this.actor?.reviewRecovery(this.state.scope);else if(kind==='clear')await this.actor?.confirmRecovery(this.state.scope);}
    catch(error){if(this.active)this.error=error instanceof Error?error.message:'请重新核对当前来源';}
  }
  private cancelCustom():void{this.custom=false;this.customClock=0;this.customSelected=0;this.error='';}
  private async openCustom():Promise<void>{this.controller.stopEditing();this.error='';const scope=this.state.scope;try{const window=await this.actor?.prepareCustom(scope);if(window&&this.active&&this.state.scope===scope&&this.state.status==='editing'){this.customClock=window.clock;this.customSelected=window.selected;this.custom=true;}}catch(error){if(this.active)this.error=error instanceof Error?error.message:'日期来源无法确认';}}
  private async applyCustom(parts:LocalScheduledTime):Promise<void>{this.error='';try{localScheduledTimestamp(parts);await this.actor?.chooseDate(this.state.scope,parts);if(this.active&&this.state.status==='editing')this.cancelCustom();}catch(error){if(this.active)this.error=error instanceof Error?error.message:'请选择有效的本地日期与时间';}}
  build(){
    Column({space:12}){
      Row({space:8}){
        Button(this.custom?'返回编辑':'返回队列').id('scheduled-create-back').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.busy).onClick(()=>this.back())
        Text('新建定时文字').id('scheduled-create-title').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.padding(10).width('100%').attributeModifier(this.glass)
      if(this.custom){
        ScheduledLocalPicker({clock:this.customClock,selected:this.customSelected,title:this.state.title,demo:this.demo,disabled:this.state.busy,error:this.error,onCancel:()=>this.cancelCustom(),onApply:(parts:LocalScheduledTime)=>{this.applyCustom(parts);}}).layoutWeight(1)
      }else{
      Scroll(){Column({space:16}){
        if(this.demo){Text('合成演示 · 不会按时发送真实消息').id('scheduled-create-demo').fontSize(12).fontColor('#A46B1F').width('100%')}
        if(this.state.loading){Text('正在核对普通群与提交保护…').id('scheduled-create-loading').fontSize(14).fontColor('#718298').width('100%')}
        if(this.state.title){Text(this.state.title).id('scheduled-create-chat').fontSize(23).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')}
        if(this.state.status==='editing'){
          Text('单独编写这条消息，聊天输入框的草稿与回复会保留。').id('scheduled-create-scope').fontSize(13).fontColor('#718298').width('100%')
          TextArea({placeholder:'想在之后发送的文字',text:this.state.text,controller:this.controller}).id('scheduled-create-text').height(154).maxLength(8192).fontSize(16).backgroundColor('#EDF4FC').borderRadius(20).enabled(!this.state.busy)
            .onChange((value:string)=>{this.error='';try{this.actor?.setText(this.state.scope,value);}catch(error){this.error=error instanceof Error?error.message:'正文暂不能修改';}})
          Text(`普通文字最多 ${this.state.limit} 个字符 · 不附加回复、媒体或网页预览`).fontSize(11).fontColor('#718298').width('100%')
          Row({space:8}){
            Button('30分钟后').id('scheduled-create-preset-30').layoutWeight(1).height(42).fontSize(12).fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.busy).onClick(()=>this.choose(30))
            Button('2小时后').id('scheduled-create-preset-120').layoutWeight(1).height(42).fontSize(12).fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.busy).onClick(()=>this.choose(120))
            Button('24小时后').id('scheduled-create-preset-1440').layoutWeight(1).height(42).fontSize(12).fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.busy).onClick(()=>this.choose(1440))
          }.width('100%')
          Button('选择日期与时间…').id('scheduled-create-custom-open').width('100%').fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.busy).onClick(()=>this.openCustom())
        }
        if(this.state.selectedDate){Text(`计划于 ${scheduledDateText(this.state.selectedDate)}`).id('scheduled-create-date').fontSize(18).fontColor('#336798').padding(14).width('100%').backgroundColor('#EDF4FC').borderRadius(18)}
        if(this.state.status==='review'){
          Text(this.state.text).id('scheduled-create-preview').fontSize(16).fontColor('#233650').maxLines(12).textOverflow({overflow:TextOverflow.Ellipsis}).width('100%')
          Text('显示设备本地时间 · 只发送一次，不重复。确认时会再次核对群权限、时间和完整定时队列。').id('scheduled-create-reviewed').fontSize(13).fontColor('#718298').width('100%')
          Button('返回修改').id('scheduled-create-edit').width('100%').fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.busy).onClick(()=>{this.error='';this.actor?.edit(this.state.scope);})
        }
        if(this.state.status==='created'){
          Text('定时消息已排队，完整队列已核对一致').id(`scheduled-create-result-${this.state.messageId}`).fontSize(19).fontColor('#317D54').width('100%')
          Text('返回队列可查看和取消这条计划。实际送达与其他设备同步仍需另行确认。').fontSize(13).fontColor('#718298').width('100%')
        }
        if(this.state.status==='unconfirmed'||this.state.status==='recovery-review'){
          Text('此前创建结果未确认').id('scheduled-create-unconfirmed').fontSize(19).fontColor('#A46B1F').width('100%')
          Text(this.state.pendingChatId===this.chatId?'先返回此群定时队列检查实际消息，再进入此页核对解除本地保护。':'请返回聊天列表，打开原目标的定时队列检查；此处不能解除其他目标的标记。').id('scheduled-create-recovery-scope').fontSize(13).fontColor('#718298').width('100%')
          if(this.state.pendingChatId!==this.chatId){Text(`原目标：${this.state.pendingChatId}`).id('scheduled-create-pending-target').fontSize(12).fontColor('#718298').width('100%')}
          Button('返回队列检查').id('scheduled-create-inspect').width('100%').fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.busy).onClick(()=>this.back())
          if(this.state.status==='recovery-review'){Text('解除只移除这一条本地保护，不会发送、取消或修改任何消息。重新创建仍需新的核对与确认。').id('scheduled-create-clear-scope').fontSize(14).fontColor('#A46B1F').width('100%')}
        }
        if(this.state.status==='resolved'){Text('本地保护已解除').id('scheduled-create-resolved').fontSize(19).fontColor('#317D54').width('100%')}
        if(this.state.error||this.error){Text(this.state.error||this.error).id('scheduled-create-error').fontSize(13).fontColor('#B44739').width('100%')}
      }.padding(18).width('100%').alignItems(HorizontalAlign.Start).attributeModifier(this.glass)}.width('100%').layoutWeight(1).align(Alignment.Top).scrollBar(BarState.Auto)
      if(this.state.status==='editing'){Button('核对定时文字').id('scheduled-create-review').width('100%').enabled(!this.state.busy&&!!this.state.text.trim()&&this.state.selectedDate>0).onClick(()=>this.action('review'))}
      if(this.state.status==='review'){Button(this.state.busy?'正在创建并核对队列…':'确认创建定时消息').id('scheduled-create-confirm').width('100%').enabled(!this.state.busy).onClick(()=>this.action('confirm'))}
      if(this.state.status==='unconfirmed'){Button('我已检查队列，核对解除').id('scheduled-create-recovery').width('100%').enabled(!this.state.busy&&this.state.pendingChatId===this.chatId).onClick(()=>this.action('recovery'))}
      if(this.state.status==='recovery-review'){Button('确认只解除本地保护').id('scheduled-create-clear').width('100%').enabled(!this.state.busy).onClick(()=>this.action('clear'))}
      }
    }.width('100%').height('100%').padding(12)
  }
}
