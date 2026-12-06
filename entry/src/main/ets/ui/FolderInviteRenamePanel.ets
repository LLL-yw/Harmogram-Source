import {FolderInviteRenaming,InviteRenameSnapshot,emptyInviteRename,validInviteName} from '../core/FolderInviteRenaming';
import {ContentScope} from '../core/ContentProtection';
import {AppSession} from '../platform/AppSession';
import {GlassStyle} from './GlassStyle';
@Component
export struct FolderInviteRenamePanel {
 @Prop folderId:number=0;
 @Prop folderTitle:string='';
 @Prop url:string='';
 @Prop original:string='';
 @Prop demo:boolean=false;
 onClose:()=>void=()=>{};
 onBackHandler:(handler:(()=>void)|undefined)=>void=()=>{};
 @State private state:InviteRenameSnapshot=emptyInviteRename();
 @State private error:string='';
 private actor:FolderInviteRenaming|undefined;
 private content:ContentScope|undefined;
 private unsubscribe:(()=>void)|undefined;
 private active:boolean=false;
 private controller:TextInputController=new TextInputController();
 private glass:GlassStyle=new GlassStyle(false,false,24);
 aboutToAppear():void{this.active=true;this.actor=AppSession.current?.folderInviteRenaming;this.content=AppSession.content?.open();this.content?.update([0]);this.unsubscribe=this.actor?.subscribe(()=>{if(this.active&&this.actor)this.state=this.actor.snapshot();});this.onBackHandler(()=>this.back());this.open();}
 aboutToDisappear():void{this.active=false;this.controller.stopEditing();this.unsubscribe?.();this.actor?.close(this.state.scope);this.content?.close();this.onBackHandler(undefined);}
 private back():void{if(!this.state.busy&&!this.state.loading){this.controller.stopEditing();this.onClose();}}
 private async open():Promise<void>{try{await this.actor?.open(this.folderId,this.folderTitle,this.url,this.original);}catch(_){if(this.active)this.error='来源已变化，请返回刷新';}}
 private async review():Promise<void>{this.controller.stopEditing();this.error='';try{await this.actor?.review(this.state.scope);}catch(_){if(this.active)this.error='请输入不同的0至32字名称；清空表示移除名称';}}
 private edit():void{try{this.actor?.edit(this.state.scope);}catch(_){this.error='页面已失效，请返回刷新';}}
 private clear():void{this.controller.stopEditing();try{this.actor?.setName(this.state.scope,'');}catch(_){this.error='页面已失效，请返回刷新';}}
 private async confirm():Promise<void>{this.error='';try{await this.actor?.confirm(this.state.scope);}catch(_){if(this.active)this.error='核对已失效，请返回刷新';}}
 build(){
  Column({space:12}){
   Row({space:8}){Button('返回链接').id('invite-rename-back').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.busy&&!this.state.loading).onClick(()=>this.back());Text('编辑链接名称').id('invite-rename-title').fontSize(21).fontColor('#233650').layoutWeight(1)}.padding(10).width('100%').attributeModifier(this.glass)
   if(this.demo){Text('合成演示 · 不修改真实链接').id('invite-rename-demo').fontSize(12).fontColor('#A46B1F').width('100%')}
   if(this.state.error||this.error){Text(this.state.error||this.error).id('invite-rename-error').fontSize(13).fontColor('#B44739').padding(12).width('100%').backgroundColor('#FFF1E5').borderRadius(16)}
   if(this.state.loading){Text('正在核对完整链接与邀请权限…').id('invite-rename-loading').fontSize(13).fontColor('#718298')}
   Scroll(){Column({space:14}){
    if(this.state.title){Text(this.state.title).id('invite-rename-folder').fontSize(22).fontColor('#233650').width('100%')}
    if(['editing','review','accepted'].includes(this.state.status)){
     Text(`原名称：${this.state.original||'未命名链接'}`).id('invite-rename-original').fontSize(16).fontColor('#233650').width('100%')
     Text(`保留 ${this.state.count} 个原关联会话及原链接`).id('invite-rename-preserve').fontSize(13).fontColor('#718298').width('100%')
    }
    if(this.state.status==='editing'){
     TextInput({text:this.state.name,placeholder:'名称可留空，最多32字',controller:this.controller}).id('invite-rename-input').maxLength(64).height(50).backgroundColor('#99FFFFFF').enabled(!this.state.busy).onChange((value:string)=>{try{this.actor?.setName(this.state.scope,value);}catch(_){this.error='页面已失效';}}).onSubmit(()=>this.controller.stopEditing())
     Button('清空名称').id('invite-rename-clear').width('100%').fontColor('#187CFF').backgroundColor('#E4EFFB').enabled(!this.state.busy&&!!this.state.name).onClick(()=>this.clear())
     Text('仅修改本账号用于辨认链接的名称，不改变链接或关联会话。').fontSize(13).fontColor('#718298').width('100%')
    }else if(this.state.status==='review'){
     Text(this.state.reviewed?`新名称：${this.state.reviewed}`:'清空后显示：未命名链接').id('invite-rename-reviewed').fontSize(19).fontColor('#233650').width('100%')
     Button('返回修改').id('invite-rename-edit').width('100%').fontColor('#187CFF').backgroundColor('#E4EFFB').enabled(!this.state.busy).onClick(()=>this.edit())
    }else if(this.state.status==='accepted'){
     Text('名称已更新，完整链接与原名单已回读一致').id('invite-rename-accepted').fontSize(17).fontColor('#2F805B').width('100%')
    }
   }.padding(18).width('100%').attributeModifier(this.glass)}.layoutWeight(1).width('100%').align(Alignment.Top)
   if(this.state.status==='editing'){Button(this.state.busy?'正在核对…':'核对名称修改').id('invite-rename-review').height(48).width('100%').enabled(!this.state.busy&&validInviteName(this.state.name)&&this.state.name!==this.state.original).onClick(()=>this.review())}
   else if(this.state.status==='review'){Button(this.state.busy?'正在保存…':'确认保存名称').id('invite-rename-confirm').height(48).width('100%').enabled(!this.state.busy).onClick(()=>this.confirm())}
  }.width('100%').height('100%').padding(12)
 }
}
