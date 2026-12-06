import {MediaSummary} from '../core/Models';
import {AnimationAdditionTicket,AnimationAdditionLimitError} from '../core/SavedAnimationAddition';
import {TelegramService} from '../core/TelegramService';
import {ContentScope} from '../core/ContentProtection';
import {AppSession} from '../platform/AppSession';
import {AmbientBackdrop} from './AmbientBackdrop';
import {GlassStyle} from './GlassStyle';

@Component
export struct SavedAnimationAdditionPanel {
 @Prop media:MediaSummary;
 onClose:()=>void=()=>{};
 @State private ticket:AnimationAdditionTicket|undefined=undefined;
 @State private processing:boolean=true;
 @State private submitted:boolean=false;
 @State private error:string='';
 @State private notice:string='';
 private active:boolean=false;
 private operation:number=0;
 private service:TelegramService|undefined;
 private content:ContentScope|undefined;
 private glass:GlassStyle=new GlassStyle(true,false,26);
 aboutToAppear():void{this.active=true;this.service=AppSession.current;this.content=AppSession.content?.open();this.content?.update([0]);this.prepare();}
 aboutToDisappear():void{this.active=false;++this.operation;this.service?.savedAnimationAddition.suspend();this.content?.close();this.ticket=undefined;this.service=undefined;}
 private async prepare():Promise<void>{
  const service=this.service,operation=++this.operation;this.processing=true;this.submitted=false;this.error='';this.notice='';
  try{if(!service||service!==AppSession.current)throw new Error('连接已变化');const ticket=await service.savedAnimationAddition.prepare(this.media);
   if(!this.active||operation!==this.operation||service!==AppSession.current)return;this.ticket=ticket;
  }catch(error){if(this.active&&operation===this.operation)this.error=error instanceof AnimationAdditionLimitError?'收藏数量已达当前限额，请先明确移除其他收藏后再添加。':'此动图已在收藏中，或原消息、限额和完整目录无法确认。请返回后刷新。';}
  finally{if(this.active&&operation===this.operation)this.processing=false;}
 }
 private async confirm():Promise<void>{
  const service=this.service,ticket=this.ticket;if(this.processing||!service||service!==AppSession.current||!ticket)return;
  const operation=++this.operation;this.processing=true;this.submitted=true;this.ticket=undefined;this.error='';this.notice='';
  try{const result=await service.savedAnimationAddition.confirm(ticket.token);
   if(!this.active||operation!==this.operation||service!==AppSession.current)return;
   if(result==='added')this.notice='已添加到保存的动图';else this.error='添加结果暂无法确认；本次连接已停止后续添加，请勿重复提交。';
  }catch(error){if(this.active&&operation===this.operation)this.error=error instanceof AnimationAdditionLimitError?'收藏数量已达当前限额，本次未提交添加。请先明确移除其他收藏。':'原消息、账号、限额或收藏目录已变化，请返回后重新核对。';}
  finally{if(this.active&&operation===this.operation)this.processing=false;}
 }
 build(){
  Stack(){
   AmbientBackdrop({dark:true})
   Column({space:16}){
    Text('添加到保存的动图').id('saved-addition-title').fontSize(22).fontWeight(FontWeight.Bold).fontColor('#F3F7FF').width('100%')
    Scroll(){
     Column({space:16}){
      Text(this.ticket?.name||this.media.fileName).id('saved-addition-name').fontSize(16).fontColor('#F3F7FF').width('100%')
      Text(`文件编号 ${this.media.file.id}`).id('saved-addition-file-id').fontSize(12).fontColor('#BECEE3').width('100%')
      Text('将原消息中的 MP4 动图添加到当前账号的收藏，不发送新消息。').fontSize(14).fontColor('#BECEE3').width('100%')
      if(this.ticket){Text(`当前收藏 ${this.ticket.count} / ${this.ticket.limit}，不会主动替换旧收藏。`).id('saved-addition-capacity').fontSize(14).fontColor('#BECEE3').width('100%')}
      if(this.processing){Text(this.submitted?'正在提交并核对添加结果…':'正在核对原消息与收藏目录…').id('saved-addition-loading').fontSize(14).fontColor('#BECEE3').width('100%')}
      if(this.submitted&&this.processing){Text('请求已提交，返回不会撤回。').id('saved-addition-submitted').fontSize(12).fontColor('#BECEE3').width('100%')}
      if(this.error){Text(this.error).id('saved-addition-error').fontSize(14).fontColor('#FFB4A9').width('100%')}
      if(this.notice){Text(this.notice).id('saved-addition-notice').fontSize(16).fontColor('#99E1C6').width('100%')}
     }.width('100%').padding(20).attributeModifier(this.glass)
    }.id('saved-addition-details').layoutWeight(1).width('100%').align(Alignment.Top)
    Button('确认添加').id('saved-addition-confirm').width('100%').height(48).enabled(!this.processing&&this.ticket!==undefined&&!this.notice&&!this.error).onClick(()=>this.confirm())
    Button(this.submitted||this.notice||this.error?'返回动图':'取消').id('saved-addition-cancel').width('100%').height(48).onClick(()=>this.onClose())
   }.width('100%').height('100%').constraintSize({maxWidth:680}).padding({top:24,bottom:24,left:20,right:20})
  }.width('100%').height('100%')
 }
}
