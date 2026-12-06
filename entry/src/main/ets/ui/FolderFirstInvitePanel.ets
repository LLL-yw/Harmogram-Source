import {FolderFirstInviteCreation,FirstInviteSnapshot,FirstInviteRow,emptyFirstInvite} from '../core/FolderFirstInviteCreation';
import {validInviteName} from '../core/FolderInviteRenaming';
import {ContentScope} from '../core/ContentProtection';
import {AppSession} from '../platform/AppSession';
import {GlassStyle} from './GlassStyle';
@Component
export struct FolderFirstInvitePanel {
 @Prop folderId:number=0;
 @Prop demo:boolean=false;
 onClose:()=>void=()=>{};
 onProtectionReady:()=>void=()=>{};
 onBackHandler:(handler:(()=>void)|undefined)=>void=()=>{};
 @State private state:FirstInviteSnapshot=emptyFirstInvite();
 @State private error:string='';
 private actor:FolderFirstInviteCreation|undefined;
 private content:ContentScope|undefined;
 private unsubscribe:(()=>void)|undefined;
 private active:boolean=false;
 private controller:TextInputController=new TextInputController();
 private glass:GlassStyle=new GlassStyle(false,false,24);
 aboutToAppear():void{this.active=true;this.actor=AppSession.current?.folderFirstInviteCreation;this.content=AppSession.content?.open();this.content?.update([0]);this.onProtectionReady();this.unsubscribe=this.actor?.subscribe(()=>{if(this.active&&this.actor)this.state=this.actor.snapshot();});this.onBackHandler(()=>this.back());this.open();}
 aboutToDisappear():void{this.active=false;this.controller.stopEditing();this.unsubscribe?.();this.actor?.close(this.state.scope);this.content?.close();this.onBackHandler(undefined);}
 private back():void{if(!this.state.busy&&!this.state.loading){this.controller.stopEditing();this.onClose();}}
 private async open():Promise<void>{try{await this.actor?.open(this.folderId);}catch(_){if(this.active)this.error='来源暂不可用，请返回文件夹刷新';}}
 private toggle(scope:number,id:number):void{this.controller.stopEditing();this.error='';try{this.actor?.toggle(scope,id);}catch(_){this.error='选择已失效或已达到数量限制';}}
 private async review():Promise<void>{this.controller.stopEditing();this.error='';try{await this.actor?.review(this.state.scope);}catch(_){if(this.active)this.error='请选择适用会话，并核对链接名称';}}
 private edit():void{try{this.actor?.edit(this.state.scope);}catch(_){this.error='确认已失效，请返回刷新';}}
 private async confirm():Promise<void>{this.error='';try{await this.actor?.confirm(this.state.scope);}catch(_){if(this.active)this.error='确认已失效，请返回刷新';}}
 build(){
  Column({space:12}){
   Row({space:8}){Button('返回文件夹').id('first-invite-back').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.busy&&!this.state.loading).onClick(()=>this.back());Text('首次分享文件夹').id('first-invite-title').fontSize(21).fontColor('#233650').layoutWeight(1)}.padding(10).width('100%').attributeModifier(this.glass)
   if(this.demo){Text('合成演示 · 不创建真实链接').id('first-invite-demo').fontSize(12).fontColor('#A46B1F').width('100%')}
   if(this.state.error||this.error){Text(this.state.error||this.error).id('first-invite-error').fontSize(13).fontColor('#A74A24').padding(12).width('100%').backgroundColor('#FFF1E5').borderRadius(16)}
   if(this.state.loading){Text('正在核对原目录、适用会话与数量…').id('first-invite-loading').fontSize(13).fontColor('#718298')}
   Scroll(){Column({space:14}){
    if(this.state.title){Text(this.state.title).id('first-invite-folder').fontSize(22).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')}
    if(['editing','review'].includes(this.state.status)){
     Column({space:7}){Text('创建后，文件夹将转为共享').id('first-invite-impact-title').fontSize(16).fontWeight(FontWeight.Medium).fontColor('#8B612A').width('100%');Text('共享文件夹只支持固定会话，之后不能使用自动类型、状态筛选或排除规则。本次保留原名称、顺序和全部固定会话，只生成一条链接。').id('first-invite-impact').fontSize(13).fontColor('#8B612A').width('100%')}.padding(14).width('100%').backgroundColor('#FFF3DE').borderRadius(18)
     Text(`已选 ${this.state.count} 个 · 链接上限 ${this.state.limit}`).id('first-invite-count').fontSize(14).fontColor('#718298').width('100%')
    }
    if(this.state.status==='editing'){
     TextInput({text:this.state.name,placeholder:'链接名称可留空，最多32字',controller:this.controller}).id('first-invite-input').maxLength(64).height(50).backgroundColor('#99FFFFFF').enabled(!this.state.busy).onChange((value:string)=>{try{this.actor?.setName(this.state.scope,value);}catch(_){this.error='页面已失效';}}).onSubmit(()=>this.controller.stopEditing())
     Text('选择这条链接可访问的超级群或频道。含普通群、自动规则或保护来源的文件夹暂不可首次分享。').fontSize(13).fontColor('#718298').width('100%')
     ForEach(this.state.rows,(row:FirstInviteRow)=>{
      Button(){Row({space:12}){Text(row.selected?'✓':'○').fontSize(23).fontColor('#187CFF').width(30);Column({space:6}){Text(row.title).fontSize(16).fontColor('#233650').width('100%');Text(row.channel?'频道':'超级群').fontSize(12).fontColor('#718298').width('100%')}.layoutWeight(1)}.padding(15).width('100%')}.id(`first-invite-chat-${row.chatId}`).type(ButtonType.Normal).width('100%').padding(0).backgroundColor(row.selected?'#DCEBFF':'#99FFFFFF').borderRadius(18).enabled(!this.state.busy&&(row.selected||this.state.count<Math.min(500,this.state.chosenLimit))).onClick(()=>this.toggle(row.scope,row.chatId))
     },(row:FirstInviteRow)=>`${row.scope}:${row.chatId}:${row.selected}:${this.state.busy}`)
     if(!this.state.rows.length){Text('当前没有可用于邀请的会话，请返回核对文件夹。').id('first-invite-empty').fontSize(14).fontColor('#718298').width('100%')}
    }else if(this.state.status==='review'){
     Text(`链接名称：${this.state.name||'未命名链接'}`).id('first-invite-reviewed-name').fontSize(19).fontColor('#233650').width('100%')
     ForEach(this.state.rows.filter((row:FirstInviteRow)=>row.selected),(row:FirstInviteRow)=>{Text(row.title).id(`first-invite-reviewed-${row.chatId}`).fontSize(16).fontColor('#233650').width('100%')},(row:FirstInviteRow)=>`${row.scope}:${row.chatId}`)
     Text('请确认共享影响及本条链接的会话名单。返回修改或取消不会创建链接。').id('first-invite-preserve').fontSize(14).fontColor('#718298').width('100%')
     Button('返回修改').id('first-invite-edit').width('100%').fontColor('#187CFF').backgroundColor('#E4EFFB').enabled(!this.state.busy).onClick(()=>this.edit())
    }else if(this.state.status==='submitting'){
     Text('正在提交首个链接，请等待完整核对…').id('first-invite-submitting').fontSize(16).fontColor('#718298').width('100%')
    }else if(this.state.status==='accepted'){
     Text('已转为共享，首个链接与完整目录核对一致').id('first-invite-accepted').fontSize(17).fontColor('#2F805B').width('100%')
     Text('返回文件夹后，可从“查看我的邀请链接”读取详情。').fontSize(14).fontColor('#718298').width('100%')
    }
   }.padding(18).width('100%').attributeModifier(this.glass)}.layoutWeight(1).width('100%').align(Alignment.Top)
   if(this.state.status==='editing'){Button(this.state.busy?'正在核对…':'核对首次分享').id('first-invite-review').height(48).width('100%').enabled(!this.state.busy&&validInviteName(this.state.name)&&this.state.count>0).onClick(()=>this.review())}
   else if(this.state.status==='review'){Button(this.state.busy?'正在核对…':'确认共享并创建链接').id('first-invite-confirm').height(48).width('100%').enabled(!this.state.busy).onClick(()=>this.confirm())}
  }.width('100%').height('100%').padding(12)
 }
}
