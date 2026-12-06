import {FolderInviteAssociations,InviteAssociationSnapshot,InviteAssociationRow,emptyInviteAssociations} from '../core/FolderInviteAssociations';
import {ContentScope} from '../core/ContentProtection';
import {AppSession} from '../platform/AppSession';
import {GlassStyle} from './GlassStyle';
@Component
export struct FolderInviteAssociationsPanel {
 @Prop folderId:number=0;
 @Prop folderTitle:string='';
 @Prop url:string='';
 @Prop original:string='';
 @Prop demo:boolean=false;
 onClose:()=>void=()=>{};
 onBackHandler:(handler:(()=>void)|undefined)=>void=()=>{};
 @State private state:InviteAssociationSnapshot=emptyInviteAssociations();
 @State private error:string='';
 private actor:FolderInviteAssociations|undefined;
 private content:ContentScope|undefined;
 private unsubscribe:(()=>void)|undefined;
 private active:boolean=false;
 private glass:GlassStyle=new GlassStyle(false,false,24);
 aboutToAppear():void{this.active=true;this.actor=AppSession.current?.folderInviteAssociations;this.content=AppSession.content?.open();this.content?.update([0]);this.unsubscribe=this.actor?.subscribe(()=>{if(this.active&&this.actor)this.state=this.actor.snapshot();});this.onBackHandler(()=>this.back());this.open();}
 aboutToDisappear():void{this.active=false;this.unsubscribe?.();this.actor?.close(this.state.scope);this.content?.close();this.onBackHandler(undefined);}
 private back():void{if(!this.state.busy&&!this.state.loading)this.onClose();}
 private async open():Promise<void>{try{await this.actor?.open(this.folderId,this.folderTitle,this.url,this.original);}catch(_){if(this.active)this.error='来源已变化，请返回刷新';}}
 private toggle(scope:number,id:number):void{this.error='';try{this.actor?.toggle(scope,id);}catch(_){this.error='此会话暂不可加入，或已达到数量限制';}}
 private async review():Promise<void>{this.error='';try{await this.actor?.review(this.state.scope);}catch(_){if(this.active)this.error='请选择不同的名单，并至少保留一个可直接共享的会话';}}
 private edit():void{try{this.actor?.edit(this.state.scope);}catch(_){this.error='页面已失效，请返回刷新';}}
 private async confirm():Promise<void>{this.error='';try{await this.actor?.confirm(this.state.scope);}catch(_){if(this.active)this.error='核对已失效，请返回刷新';}}
 build(){
  Column({space:12}){
   Row({space:8}){Button('返回链接').id('invite-associations-back').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.busy&&!this.state.loading).onClick(()=>this.back());Text('调整关联会话').id('invite-associations-title').fontSize(21).fontColor('#233650').layoutWeight(1)}.padding(10).width('100%').attributeModifier(this.glass)
   if(this.demo){Text('合成演示 · 不修改真实链接').id('invite-associations-demo').fontSize(12).fontColor('#A46B1F').width('100%')}
   if(this.state.error||this.error){Text(this.state.error||this.error).id('invite-associations-error').fontSize(13).fontColor('#B44739').padding(12).width('100%').backgroundColor('#FFF1E5').borderRadius(16)}
   if(this.state.loading){Text('正在核对完整链接、会话和邀请权限…').id('invite-associations-loading').fontSize(13).fontColor('#718298')}
   Scroll(){Column({space:14}){
    if(this.state.title){Text(this.state.title).id('invite-associations-folder').fontSize(22).fontColor('#233650').width('100%')}
    if(['editing','review','accepted'].includes(this.state.status)){
     Text(`保留名称：${this.state.name||'未命名链接'}`).id('invite-associations-name').fontSize(18).fontColor('#233650').width('100%')
     Text(`原关联 ${this.state.originalCount} 个 → 调整后 ${this.state.count} 个`).id('invite-associations-count').fontSize(14).fontColor('#718298').width('100%')
     Text(`新增 ${this.state.added} 个 · 移除 ${this.state.removed} 个`).id('invite-associations-changes').fontSize(16).fontColor('#233650').width('100%')
    }
    if(this.state.status==='editing'){
     Text('至少保留一个可直接共享的超级群或频道。普通群或权限不足的原会话仅可移除，以免自动升级。').id('invite-associations-scope').fontSize(13).fontColor('#718298').width('100%')
     ForEach(this.state.rows,(row:InviteAssociationRow)=>{
      Button(){Row({space:12}){Text(row.selected?'✓':'○').id(`invite-associations-selected-${row.chatId}`).fontSize(23).fontColor(row.eligible?'#187CFF':'#A46B1F').width(30);Column({space:6}){Text(row.title).fontSize(16).fontColor('#233650').width('100%');Text(`${row.original?'原关联':'可新增'} · ${row.reason}`).id(`invite-associations-reason-${row.chatId}`).fontSize(12).fontColor('#718298').width('100%')}.layoutWeight(1)}.padding(15).width('100%')}.id(`invite-associations-chat-${row.chatId}`).type(ButtonType.Normal).width('100%').padding(0).backgroundColor(row.selected?'#DCEBFF':'#99FFFFFF').borderRadius(18).enabled(!this.state.busy&&(row.selected||row.eligible&&this.state.count<Math.min(this.state.limit,500))).onClick(()=>this.toggle(row.scope,row.chatId))
     },(row:InviteAssociationRow)=>`${row.scope}:${row.chatId}:${row.selected}:${row.eligible}:${!this.state.busy&&(row.selected||row.eligible&&this.state.count<Math.min(this.state.limit,500))}`)
    }else if(this.state.status==='review'){
     Text('调整后此链接可访问').fontSize(15).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
     ForEach(this.state.rows.filter((row:InviteAssociationRow)=>row.selected),(row:InviteAssociationRow)=>{Text(`${row.original?'保留':'新增'}：${row.title}`).id(`invite-associations-reviewed-${row.chatId}`).fontSize(15).fontColor(row.original?'#233650':'#2F805B').width('100%')},(row:InviteAssociationRow)=>`${row.scope}:${row.chatId}:${row.selected}:${row.eligible}:${!this.state.busy&&(row.selected||row.eligible&&this.state.count<Math.min(this.state.limit,500))}`)
     ForEach(this.state.rows.filter((row:InviteAssociationRow)=>row.original&&!row.selected),(row:InviteAssociationRow)=>{Text(`移除：${row.title}`).id(`invite-associations-removed-${row.chatId}`).fontSize(15).fontColor('#B44739').width('100%')},(row:InviteAssociationRow)=>`${row.scope}:${row.chatId}:${row.selected}:${row.eligible}:${!this.state.busy&&(row.selected||row.eligible&&this.state.count<Math.min(this.state.limit,500))}`)
     Text('保留原链接和名称、文件夹、已有聊天及其他链接。这里只调整此链接的可访问名单。').id('invite-associations-preserve').fontSize(13).fontColor('#718298').width('100%')
     Button('返回修改').id('invite-associations-edit').width('100%').fontColor('#187CFF').backgroundColor('#E4EFFB').enabled(!this.state.busy).onClick(()=>this.edit())
    }else if(this.state.status==='accepted'){
     Text('关联会话已更新，原链接和完整来源已回读一致').id('invite-associations-accepted').fontSize(17).fontColor('#2F805B').width('100%')
    }
   }.padding(18).width('100%').attributeModifier(this.glass)}.layoutWeight(1).width('100%').align(Alignment.Top)
   if(this.state.status==='editing'){Button(this.state.busy?'正在核对…':'核对关联调整').id('invite-associations-review').height(48).width('100%').enabled(!this.state.busy&&this.state.canReview).onClick(()=>this.review())}
   else if(this.state.status==='review'){Button(this.state.busy?'正在保存…':'确认保存关联').id('invite-associations-confirm').height(48).width('100%').enabled(!this.state.busy).onClick(()=>this.confirm())}
  }.width('100%').height('100%').padding(12)
 }
}
