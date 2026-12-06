import {MediaSummary,ChatSummary} from '../core/Models';
import {AnimationSendingTicket} from '../core/SavedAnimationSending';
import {TelegramService} from '../core/TelegramService';
import {ContentScope} from '../core/ContentProtection';
import {AppSession} from '../platform/AppSession';
import {GlassStyle} from './GlassStyle';

@Component
export struct SavedAnimationSendPanel {
 @Prop media:MediaSummary;
 @Prop sourceScope:number=0;
 onClose:()=>void=()=>{};
 @State private chats:ChatSummary[]=[];
 @State private query:string='';
 @State private caption:string='';
 @State private targetId:number=0;
 @State private targetTitle:string='';
 @State private ticket:AnimationSendingTicket|undefined=undefined;
 @State private busy:boolean=false;
 @State private dispatched:boolean=false;
 @State private error:string='';
 @State private notice:string='';
 private active:boolean=false;
 private operation:number=0;
 private service:TelegramService|undefined;
 private content:ContentScope|undefined;
 private unsubscribe:(()=>void)|undefined;
 private input:TextInputController=new TextInputController();
 private text:TextAreaController=new TextAreaController();
 private glass:GlassStyle=new GlassStyle(false,false,26);
 aboutToAppear():void{
  this.active=true;this.service=AppSession.current;this.content=AppSession.content?.open();this.content?.update([0]);
  this.chats=(this.service?.store.listChats()||[]).filter(c=>['private','group','supergroup'].includes(c.kind||''));
  this.unsubscribe=this.service?.savedAnimationSending.subscribe(()=>{if(!this.active)return;this.dispatched=this.service?.savedAnimationSending.wasDispatched()===true;if(this.ticket&&!this.service?.savedAnimationSending.valid(this.ticket.token)&&!this.busy){this.ticket=undefined;this.error='来源或目标已变化，请重新选择并核对。';}});
 }
 aboutToDisappear():void{this.active=false;++this.operation;this.service?.savedAnimationSending.suspend();this.unsubscribe?.();this.content?.close();this.input.stopEditing();this.text.stopEditing();this.ticket=undefined;this.service=undefined;}
 private async prepare():Promise<void>{
  if(this.busy||!this.targetId)return;this.input.stopEditing();this.text.stopEditing();const service=this.service,operation=++this.operation,targetId=this.targetId,caption=this.caption;
  this.busy=true;this.ticket=undefined;this.dispatched=false;this.error='';this.notice='';
  try{if(!service||service!==AppSession.current)throw new Error('连接已变化');await service.savedAnimations.select(this.sourceScope,this.media.file.id);
   if(!this.active||operation!==this.operation||service!==AppSession.current)return;
   const source=service.savedAnimations.selectionSource(this.sourceScope,this.media.file.id),ticket=await service.savedAnimationSending.prepare(this.media.file.id,source,targetId,caption);
   if(this.active&&operation===this.operation&&service===AppSession.current&&service.savedAnimationSending.valid(ticket.token))this.ticket=ticket;
  }catch(_){if(this.active&&operation===this.operation)this.error='原账号、收藏或目标权限无法确认。仅支持无付费要求的私聊和普通群。';}
  finally{if(this.active&&operation===this.operation)this.busy=false;}
 }
 private async confirm():Promise<void>{
  const service=this.service,ticket=this.ticket;if(this.busy||!ticket||!service||service!==AppSession.current)return;
  const operation=++this.operation;this.ticket=undefined;this.busy=true;this.error='';this.notice='';
  try{const result=await service.savedAnimationSending.confirm(ticket.token);
   if(!this.active||operation!==this.operation||service!==AppSession.current)return;
   if(result.status==='submitted')this.notice=`已提交到「${ticket.targetTitle}」，请在目标聊天查看发送状态。`;
   else this.error=result.status==='failed'?'发送失败，消息保留在目标聊天，请核对后处理。':'发送结果无法确认，本次连接已停止后续动图发送；请先检查目标聊天，勿重复提交。';
  }catch(_){if(this.active&&operation===this.operation)this.error='来源或目标已变化，未提交发送，请返回后重新核对。';}
  finally{if(this.active&&operation===this.operation)this.busy=false;}
 }
 private edit():void{++this.operation;this.service?.savedAnimationSending.suspend();this.ticket=undefined;this.error='';this.notice='';this.dispatched=false;}
 build(){
  Column({space:14}){
   Text(this.ticket?'确认发送动图':'发送收藏动图').id('saved-send-title').fontSize(23).fontWeight(FontWeight.Bold).fontColor('#233650').width('100%')
   Scroll(){
    Column({space:14}){
     Text(this.media.fileName).id('saved-send-name').fontSize(17).fontColor('#233650').width('100%')
     if(this.ticket){
      Text(`目标：${this.ticket.targetTitle}`).id('saved-send-review-target').fontSize(18).fontWeight(FontWeight.Medium).width('100%')
      Text(`文件编号 ${this.ticket.fileId}`).id('saved-send-file-id').fontSize(13).fontColor('#63758C').width('100%')
      Text(this.ticket.caption||'无说明文字').id('saved-send-review-caption').fontSize(15).width('100%')
      Text('将向这个聊天发送一条新动图消息，已有聊天草稿会保留。').fontSize(13).fontColor('#63758C').width('100%')
     }else if(!this.busy&&!this.notice&&!this.error){
      if(this.targetId){
       Column({space:10}){
        Text('发送到').fontSize(12).fontColor('#63758C').width('100%')
        Text(this.targetTitle).id('saved-send-selected-target').fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
        Button('更换聊天').id('saved-send-change-target').fontSize(14).fontColor('#386CA8').backgroundColor('#E7F1FA').width('100%').height(44).onClick(()=>{this.text.stopEditing();this.targetId=0;this.targetTitle='';})
       }.width('100%')
       Text('说明文字').fontSize(14).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
       TextArea({text:this.caption,placeholder:'可留空，或为这条动图写一句话',controller:this.text}).id('saved-send-caption').height(120).maxLength(1024).onChange((value:string)=>{this.caption=value;})
       Text('下一步会再次核对目标、原收藏和说明文字。').fontSize(13).fontColor('#63758C').width('100%')
      }else{
       Text('选择一个已加载的私聊或普通群。频道、论坛、秘密聊天及付费目标暂不支持。').fontSize(13).fontColor('#63758C').width('100%')
       TextInput({text:this.query,placeholder:'搜索聊天名称',controller:this.input}).id('saved-send-query').maxLength(80).onChange((value:string)=>{this.query=value;})
       if(this.chats.filter(c=>!this.query.trim()||c.title.toLocaleLowerCase().includes(this.query.trim().toLocaleLowerCase())).length===0){
        Text(this.chats.length?'没有匹配的聊天，请修改名称':'还没有可选择的聊天，请先返回会话列表加载').id('saved-send-no-targets').fontSize(15).fontColor('#63758C').width('100%').padding({top:16,bottom:16})
       }
       ForEach(this.chats.filter(c=>!this.query.trim()||c.title.toLocaleLowerCase().includes(this.query.trim().toLocaleLowerCase())),(chat:ChatSummary)=>{
        Button({type:ButtonType.Normal}){
         Row({space:12}){
          Column({space:4}){
           Text(chat.title).fontSize(16).fontColor('#233650').width('100%').textAlign(TextAlign.Start)
           Text(chat.kind==='private'?'私聊':'群聊').fontSize(12).fontColor('#63758C').width('100%').textAlign(TextAlign.Start)
          }.layoutWeight(1)
          Text('选择').fontSize(13).fontColor('#386CA8')
         }.width('100%').padding(14)
        }.id(`saved-send-target-${chat.id}`).width('100%').constraintSize({minHeight:62}).backgroundColor('#DDEDF6FC').borderRadius(16).border({width:1,color:'#C8DDEAF5'}).onClick(()=>{this.input.stopEditing();this.targetId=chat.id;this.targetTitle=chat.title;})
       },(chat:ChatSummary)=>`${chat.id}`)
      }
     }
     if(this.busy){Text(this.dispatched?'正在核对发送回执…':'正在核对账号、收藏和目标…').id('saved-send-loading').fontSize(14).width('100%')}
     if(this.dispatched){Text('返回不会撤回已发出的请求。').id('saved-send-dispatched').fontSize(13).fontColor('#63758C').width('100%')}
     if(this.error){Text(this.error).id('saved-send-error').fontSize(14).fontColor('#B44739').width('100%')}
     if(this.notice){Text(this.notice).id('saved-send-notice').fontSize(15).fontColor('#24815A').width('100%')}
    }.width('100%').padding(18).attributeModifier(this.glass)
   }.width('100%').layoutWeight(1).align(Alignment.Top)
   if(this.ticket){Button('确认发送').id('saved-send-confirm').width('100%').height(48).enabled(!this.busy).onClick(()=>this.confirm());Button('重新选择').id('saved-send-edit').width('100%').height(44).enabled(!this.busy).onClick(()=>this.edit())}
   else if(!this.notice&&!this.error){Button('核对发送信息').id('saved-send-prepare').width('100%').height(48).enabled(!this.busy&&this.targetId!==0).onClick(()=>this.prepare())}
   Button(this.dispatched||this.notice||this.error?'返回动图':'取消发送').id('saved-send-back').width('100%').height(48).onClick(()=>this.onClose())
  }.width('100%').height('100%').constraintSize({maxWidth:640}).padding(16)
 }
}
