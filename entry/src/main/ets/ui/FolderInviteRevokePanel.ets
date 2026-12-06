import {FolderInviteRevocation,InviteRevokeSnapshot,emptyInviteRevoke} from '../core/FolderInviteRevocation';
import {ContentScope} from '../core/ContentProtection';
import {AppSession} from '../platform/AppSession';
import {GlassStyle} from './GlassStyle';
@Component
export struct FolderInviteRevokePanel {
 @Prop folderId:number=0;
 @Prop folderTitle:string='';
 @Prop url:string='';
 @Prop original:string='';
 @Prop demo:boolean=false;
 onClose:()=>void=()=>{};
 onBackHandler:(handler:(()=>void)|undefined)=>void=()=>{};
 @State private state:InviteRevokeSnapshot=emptyInviteRevoke();
 @State private error:string='';
 private actor:FolderInviteRevocation|undefined;
 private content:ContentScope|undefined;
 private unsubscribe:(()=>void)|undefined;
 private active:boolean=false;
 private glass:GlassStyle=new GlassStyle(false,false,24);
 aboutToAppear():void{this.active=true;this.actor=AppSession.current?.folderInviteRevocation;this.content=AppSession.content?.open();this.content?.update([0]);this.unsubscribe=this.actor?.subscribe(()=>{if(this.active&&this.actor)this.state=this.actor.snapshot();});this.onBackHandler(()=>this.back());this.open();}
 aboutToDisappear():void{this.active=false;this.unsubscribe?.();this.actor?.close(this.state.scope);this.content?.close();this.onBackHandler(undefined);}
 private back():void{if(!this.state.busy&&!this.state.loading)this.onClose();}
 private async open():Promise<void>{try{await this.actor?.open(this.folderId,this.folderTitle,this.url,this.original);}catch(_){if(this.active)this.error='来源已变化，请返回刷新';}}
 private async review():Promise<void>{this.error='';try{await this.actor?.review(this.state.scope);}catch(_){if(this.active)this.error='来源已失效，请返回刷新';}}
 private edit():void{try{this.actor?.edit(this.state.scope);}catch(_){this.error='页面已失效，请返回刷新';}}
 private async confirm():Promise<void>{this.error='';try{await this.actor?.confirm(this.state.scope);}catch(_){if(this.active)this.error='核对已失效，请返回刷新';}}
 build(){
  Column({space:12}){
   Row({space:8}){Button('返回链接').id('invite-revoke-back').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.busy&&!this.state.loading).onClick(()=>this.back());Text('撤销邀请链接').id('invite-revoke-title').fontSize(21).fontColor('#233650').layoutWeight(1)}.padding(10).width('100%').attributeModifier(this.glass)
   if(this.demo){Text('合成演示 · 不撤销真实链接').id('invite-revoke-demo').fontSize(12).fontColor('#A46B1F').width('100%')}
   if(this.state.error||this.error){Text(this.state.error||this.error).id('invite-revoke-error').fontSize(13).fontColor('#B44739').padding(12).width('100%').backgroundColor('#FFF1E5').borderRadius(16)}
   if(this.state.loading){Text('正在核对确切链接和完整来源…').id('invite-revoke-loading').fontSize(13).fontColor('#718298')}
   Scroll(){Column({space:16}){
    if(this.state.title){Text(this.state.title).id('invite-revoke-folder').fontSize(22).fontColor('#233650').width('100%')}
    if(['ready','review','accepted'].includes(this.state.status)){
     Text(this.state.name||'未命名链接').id('invite-revoke-name').fontSize(20).fontColor('#233650').width('100%')
     Text(`此链接原关联 ${this.state.count} 个会话`).id('invite-revoke-count').fontSize(14).fontColor('#718298').width('100%')
    }
    if(this.state.status==='ready'||this.state.status==='review'){
     Text('仅撤销这一条邀请链接').id('invite-revoke-effect').fontSize(19).fontWeight(FontWeight.Medium).fontColor('#B44739').width('100%')
     Text('保留文件夹、已有聊天和其他邀请链接。撤销后不能恢复原链接。').id('invite-revoke-preserve').fontSize(15).fontColor('#233650').width('100%')
     if(this.state.status==='review'){
      Text('已重新核对当前账号及完整链接列表，请确认撤销。').id('invite-revoke-reviewed').fontSize(14).fontColor('#718298').width('100%')
      Button('返回核对').id('invite-revoke-edit').width('100%').fontColor('#187CFF').backgroundColor('#E4EFFB').enabled(!this.state.busy).onClick(()=>this.edit())
     }
    }else if(this.state.status==='accepted'){
     Text('链接已撤销，其他链接和文件夹已回读一致').id('invite-revoke-accepted').fontSize(17).fontColor('#2F805B').width('100%')
    }
   }.padding(18).width('100%').attributeModifier(this.glass)}.layoutWeight(1).width('100%').align(Alignment.Top)
   if(this.state.status==='ready'){Button(this.state.busy?'正在核对…':'核对撤销范围').id('invite-revoke-review').height(48).width('100%').enabled(!this.state.busy).onClick(()=>this.review())}
   else if(this.state.status==='review'){Button(this.state.busy?'正在撤销…':'确认撤销此链接').id('invite-revoke-confirm').height(48).width('100%').fontColor(Color.White).backgroundColor('#BA433A').enabled(!this.state.busy).onClick(()=>this.confirm())}
  }.width('100%').height('100%').padding(12)
 }
}
