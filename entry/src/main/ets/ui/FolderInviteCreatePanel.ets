import {FolderInviteCreation,InviteCreateSnapshot,InviteCreateRow,emptyInviteCreate} from '../core/FolderInviteCreation';
import {validInviteName} from '../core/FolderInviteRenaming';
import {ContentScope} from '../core/ContentProtection';
import {AppSession} from '../platform/AppSession';
import {GlassStyle} from './GlassStyle';
@Component
export struct FolderInviteCreatePanel {
 @Prop folderId:number=0;
 @Prop folderTitle:string='';
 @Prop demo:boolean=false;
 onClose:()=>void=()=>{};
 onBackHandler:(handler:(()=>void)|undefined)=>void=()=>{};
 @State private state:InviteCreateSnapshot=emptyInviteCreate();
 @State private error:string='';
 private actor:FolderInviteCreation|undefined;
 private content:ContentScope|undefined;
 private unsubscribe:(()=>void)|undefined;
 private active:boolean=false;
 private controller:TextInputController=new TextInputController();
 private glass:GlassStyle=new GlassStyle(false,false,24);
 aboutToAppear():void{this.active=true;this.actor=AppSession.current?.folderInviteCreation;this.content=AppSession.content?.open();this.content?.update([0]);this.unsubscribe=this.actor?.subscribe(()=>{if(this.active&&this.actor)this.state=this.actor.snapshot();});this.onBackHandler(()=>this.back());this.open();}
 aboutToDisappear():void{this.active=false;this.controller.stopEditing();this.unsubscribe?.();this.actor?.close(this.state.scope);this.content?.close();this.onBackHandler(undefined);}
 private back():void{if(!this.state.busy&&!this.state.loading){this.controller.stopEditing();this.onClose();}}
 private async open():Promise<void>{try{await this.actor?.open(this.folderId,this.folderTitle);}catch(_){if(this.active)this.error='来源已变化，请返回刷新';}}
 private toggle(scope:number,id:number):void{this.controller.stopEditing();this.error='';try{this.actor?.toggle(scope,id);}catch(_){this.error='此会话暂不可选，或已达到数量限制';}}
 private async review():Promise<void>{this.controller.stopEditing();this.error='';try{await this.actor?.review(this.state.scope);}catch(_){if(this.active)this.error='请选择可共享会话，并核对名称和剩余数量';}}
 private edit():void{try{this.actor?.edit(this.state.scope);}catch(_){this.error='页面已失效，请返回刷新';}}
 private async confirm():Promise<void>{this.error='';try{await this.actor?.confirm(this.state.scope);}catch(_){if(this.active)this.error='核对已失效，请返回刷新';}}
 build(){
  Column({space:12}){
   Row({space:8}){Button('返回链接').id('invite-create-back').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.busy&&!this.state.loading).onClick(()=>this.back());Text('创建邀请链接').id('invite-create-title').fontSize(21).fontColor('#233650').layoutWeight(1)}.padding(10).width('100%').attributeModifier(this.glass)
   if(this.demo){Text('合成演示 · 不创建真实链接').id('invite-create-demo').fontSize(12).fontColor('#A46B1F').width('100%')}
   if(this.state.error||this.error){Text(this.state.error||this.error).id('invite-create-error').fontSize(13).fontColor('#B44739').padding(12).width('100%').backgroundColor('#FFF1E5').borderRadius(16)}
   if(this.state.loading){Text('正在核对完整来源、邀请权限和数量…').id('invite-create-loading').fontSize(13).fontColor('#718298')}
   Scroll(){Column({space:14}){
    if(this.state.title){Text(this.state.title).id('invite-create-folder').fontSize(22).fontColor('#233650').width('100%')}
    if(['editing','review'].includes(this.state.status)){
     Text(`已有 ${this.state.existing} / 上限 ${this.state.limit} 个链接`).id('invite-create-capacity').fontSize(13).fontColor('#718298').width('100%')
     Text(`已选 ${this.state.count} 个会话`).id('invite-create-count').fontSize(16).fontColor('#233650').width('100%')
     if(this.state.existing>=this.state.limit){Text('已达到链接数量限制，请返回查看或撤销已有链接。').id('invite-create-limit').fontSize(14).fontColor('#A46B1F').width('100%')}
    }
    if(this.state.status==='editing'){
     TextInput({text:this.state.name,placeholder:'链接名称可留空，最多32字',controller:this.controller}).id('invite-create-input').maxLength(64).height(50).backgroundColor('#99FFFFFF').enabled(!this.state.busy).onChange((value:string)=>{try{this.actor?.setName(this.state.scope,value);}catch(_){this.error='页面已失效';}}).onSubmit(()=>this.controller.stopEditing())
     Text('选择此链接可访问的会话。普通群本次不可选，以免自动升级。').id('invite-create-scope').fontSize(13).fontColor('#718298').width('100%')
     ForEach(this.state.rows,(row:InviteCreateRow)=>{
      Button(){Row({space:12}){Text(row.selected?'✓':'○').id(`invite-create-selected-${row.chatId}`).fontSize(23).fontColor(row.eligible?'#187CFF':'#9BA8B9').width(30);Column({space:6}){Text(row.title).fontSize(16).fontColor('#233650').width('100%');Text(row.reason).id(`invite-create-reason-${row.chatId}`).fontSize(12).fontColor('#718298').width('100%')}.layoutWeight(1)}.padding(15).width('100%')}.id(`invite-create-chat-${row.chatId}`).type(ButtonType.Normal).width('100%').padding(0).backgroundColor(row.selected?'#DCEBFF':'#99FFFFFF').borderRadius(18).enabled(row.eligible&&!this.state.busy&&(row.selected||this.state.count<Math.min(this.state.chosenLimit,500))).onClick(()=>this.toggle(row.scope,row.chatId))
     },(row:InviteCreateRow)=>`${row.scope}:${row.chatId}:${row.selected}:${row.eligible}:${!this.state.busy&&(row.selected||row.eligible&&this.state.count<Math.min(this.state.chosenLimit,500))}`)
     if(!this.state.rows.some((row:InviteCreateRow)=>row.eligible)){Text('没有可直接共享的超级群或频道').id('invite-create-empty').fontSize(14).fontColor('#718298').width('100%')}
    }else if(this.state.status==='review'){
     Text(`链接名称：${this.state.name||'未命名链接'}`).id('invite-create-reviewed-name').fontSize(19).fontColor('#233650').width('100%')
     ForEach(this.state.rows.filter((row:InviteCreateRow)=>row.selected),(row:InviteCreateRow)=>{Text(row.title).id(`invite-create-reviewed-${row.chatId}`).fontSize(16).fontColor('#233650').width('100%')},(row:InviteCreateRow)=>`${row.scope}:${row.chatId}:${row.selected}:${row.eligible}:${!this.state.busy&&(row.selected||row.eligible&&this.state.count<Math.min(this.state.chosenLimit,500))}`)
     Text('仅创建一条新链接；保留文件夹、已有聊天和其他邀请链接。').id('invite-create-preserve').fontSize(14).fontColor('#718298').width('100%')
     Button('返回修改').id('invite-create-edit').width('100%').fontColor('#187CFF').backgroundColor('#E4EFFB').enabled(!this.state.busy).onClick(()=>this.edit())
    }else if(this.state.status==='accepted'){
     Text('新链接已创建，完整列表与原会话已回读一致').id('invite-create-accepted').fontSize(17).fontColor('#2F805B').width('100%')
     Text('返回链接列表可查看新链接详情。').fontSize(14).fontColor('#718298').width('100%')
    }
   }.padding(18).width('100%').attributeModifier(this.glass)}.layoutWeight(1).width('100%').align(Alignment.Top)
   if(this.state.status==='editing'){Button(this.state.busy?'正在核对…':'核对新链接').id('invite-create-review').height(48).width('100%').enabled(!this.state.busy&&validInviteName(this.state.name)&&this.state.count>0&&this.state.existing<this.state.limit).onClick(()=>this.review())}
   else if(this.state.status==='review'){Button(this.state.busy?'正在创建…':'确认创建链接').id('invite-create-confirm').height(48).width('100%').enabled(!this.state.busy).onClick(()=>this.confirm())}
  }.width('100%').height('100%').padding(12)
 }
}
