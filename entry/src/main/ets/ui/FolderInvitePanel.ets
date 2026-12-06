import {FolderInviteRenamePanel} from './FolderInviteRenamePanel';
import {FolderInviteRevokePanel} from './FolderInviteRevokePanel';
import {FolderInviteCreatePanel} from './FolderInviteCreatePanel';
import {FolderInviteAssociationsPanel} from './FolderInviteAssociationsPanel';
import {FolderInviteLinks,FolderInviteSnapshot,FolderInviteRow,emptyFolderInvites,filterFolderInvites} from '../core/FolderInviteLinks';
import {FolderFixedRow} from '../core/FolderFixedChats';
import {ContentScope} from '../core/ContentProtection';
import {AppSession} from '../platform/AppSession';
import {GlassStyle} from './GlassStyle';

@Component
export struct FolderInvitePanel {
 @Prop folderId:number=0;
 @Prop originalName:string='';
 @Prop demo:boolean=false;
 onClose:()=>void=()=>{};
 onProtectionReady:()=>void=()=>{};
 onBackHandler:(handler:(()=>void)|undefined)=>void=()=>{};
 @State private state:FolderInviteSnapshot=emptyFolderInvites();
 @State private query:string='';
 @State private renaming:boolean=false;
 @State private revoking:boolean=false;
 @State private creating:boolean=false;
 @State private associating:boolean=false;
 private associationsBack:(()=>void)|undefined;
 private createBack:(()=>void)|undefined;
 private renameBack:(()=>void)|undefined;
 private revokeBack:(()=>void)|undefined;
 @State private error:string='';
 private actor:FolderInviteLinks|undefined;
 private content:ContentScope|undefined;
 private unsubscribe:(()=>void)|undefined;
 private active:boolean=false;
 private controller:TextInputController=new TextInputController();
 private glass:GlassStyle=new GlassStyle(false,false,24);
 aboutToAppear():void{
  this.active=true;this.actor=AppSession.current?.folderInvites;this.content=AppSession.content?.open();this.content?.update([0]);this.onProtectionReady();
  this.unsubscribe=this.actor?.subscribe(()=>{if(this.active&&this.actor){const next=this.actor.snapshot();this.content?.update(next.active?next.sources:[0]);this.state=next;if(!next.active){this.query='';this.controller.stopEditing();}}});
  this.onBackHandler(()=>this.back());this.read();
 }
 aboutToDisappear():void{this.active=false;this.controller.stopEditing();this.query='';this.unsubscribe?.();this.actor?.close(this.state.scope);this.content?.close();this.onBackHandler(undefined);}
 private back():void{if(this.associating){this.associationsBack?.();return;}if(this.creating){this.createBack?.();return;}if(this.renaming){this.renameBack?.();return;}if(this.revoking){this.revokeBack?.();return;}if(this.state.loading)return;this.controller.stopEditing();if(this.state.selected){try{this.actor?.list(this.state.scope);}catch(_){this.error='来源已变化，请刷新';}}else this.onClose();}
 private async read():Promise<void>{this.controller.stopEditing();this.query='';this.error='';try{await this.actor?.open(this.folderId,this.originalName);}catch(_){if(this.active)this.error='邀请链接来源不可用，请返回目录';}}
 private async select(scope:number,key:number):Promise<void>{this.controller.stopEditing();this.error='';try{await this.actor?.select(scope,key);}catch(_){if(this.active)this.error='链接条目已失效，请刷新';}}
 build(){
  if(this.associating){
   FolderInviteAssociationsPanel({folderId:this.folderId,folderTitle:this.originalName,url:this.state.link,original:this.state.rows.find((row:FolderInviteRow)=>row.key===this.state.selected)?.name||'',demo:this.demo,onClose:()=>{this.associating=false;this.read();},onBackHandler:(handler:(()=>void)|undefined)=>this.associationsBack=handler})
  }else if(this.creating){
   FolderInviteCreatePanel({folderId:this.folderId,folderTitle:this.originalName,demo:this.demo,onClose:()=>{this.creating=false;this.read();},onBackHandler:(handler:(()=>void)|undefined)=>this.createBack=handler})
  }else if(this.revoking){
   FolderInviteRevokePanel({folderId:this.folderId,folderTitle:this.originalName,url:this.state.link,original:this.state.rows.find((row:FolderInviteRow)=>row.key===this.state.selected)?.name||'',demo:this.demo,onClose:()=>{this.revoking=false;this.read();},onBackHandler:(handler:(()=>void)|undefined)=>this.revokeBack=handler})
  }else if(this.renaming){
   FolderInviteRenamePanel({folderId:this.folderId,folderTitle:this.originalName,url:this.state.link,original:this.state.rows.find((row:FolderInviteRow)=>row.key===this.state.selected)?.name||'',demo:this.demo,onClose:()=>{this.renaming=false;this.read();},onBackHandler:(handler:(()=>void)|undefined)=>this.renameBack=handler})
  }else{
  Column({space:12}){
   Row({space:8}){
    Button(this.state.selected?'返回链接':'返回成员').id('folder-invites-back').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.loading).onClick(()=>this.back())
    Text(this.state.selected?'邀请链接详情':'我的邀请链接').id('folder-invites-title').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
    Button('刷新').id('folder-invites-refresh').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.loading).onClick(()=>this.read())
   }.padding(10).width('100%').attributeModifier(this.glass)
   if(this.demo){Text('合成演示 · 链接为虚构样例').id('folder-invites-demo').fontSize(12).fontColor('#A46B1F').width('100%')}
   if(this.state.title){Text(this.state.title).id('folder-invites-folder').fontSize(22).fontColor('#233650').width('100%')}
   Text('查看当前账号创建的链接；关联聊天不等于实际成员。创建、改名、撤销分别核对确认。').id('folder-invites-scope').fontSize(12).fontColor('#718298').width('100%')
   if(this.state.error||this.error){Text(this.state.error||this.error).id('folder-invites-error').fontSize(13).fontColor('#B44739').padding(12).width('100%').backgroundColor('#FFF1E5').borderRadius(16)}
   if(this.state.loading){Text('正在核对完整链接与来源…').id('folder-invites-loading').fontSize(13).fontColor('#718298')}
   if(this.state.received&&!this.state.selected){
    Button('创建新邀请链接').id('folder-invites-create-open').height(44).width('100%').fontColor('#187CFF').backgroundColor('#E4EFFB').enabled(!this.state.loading).onClick(()=>{this.controller.stopEditing();this.creating=true;})
    Row({space:8}){
     TextInput({placeholder:'筛选链接名称',text:this.query,controller:this.controller}).id('folder-invites-query').maxLength(80).height(46).layoutWeight(1).backgroundColor('#99FFFFFF').enabled(!this.state.loading).onChange((value:string)=>this.query=value).onSubmit(()=>this.controller.stopEditing())
     if(this.query){Button('清除').id('folder-invites-clear').fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(()=>{this.controller.stopEditing();this.query='';})}
    }.width('100%')
    Text(`显示 ${filterFolderInvites(this.state.rows,this.query).length} / 已读取 ${this.state.rows.length} 个链接`).id('folder-invites-count').fontSize(12).fontColor('#718298').width('100%')
   }
   Scroll(){Column({space:12}){
    if(this.state.selected){
     Column({space:14}){
      Text(this.state.rows.find((row:FolderInviteRow)=>row.key===this.state.selected)?.name||'未命名链接').id('folder-invites-selected-name').fontSize(20).fontColor('#233650').width('100%')
      Text('链接包含访问凭据，请谨慎展示。本页已启用屏幕保护，返回成员后释放。').id('folder-invites-token-note').fontSize(13).fontColor('#A46B1F').width('100%')
      Text(this.state.link).id('folder-invites-url').fontSize(15).fontColor('#336798').width('100%').wordBreak(WordBreak.BREAK_ALL).copyOption(CopyOptions.None)
      Button('编辑链接名称').id('folder-invites-rename-open').height(42).width('100%').fontColor('#187CFF').backgroundColor('#E4EFFB').enabled(!this.state.loading).onClick(()=>this.renaming=true)
      Button('调整关联会话').id('folder-invites-associations-open').height(42).width('100%').fontColor('#187CFF').backgroundColor('#E4EFFB').enabled(!this.state.loading).onClick(()=>this.associating=true)
      Button('撤销此链接').id('folder-invites-revoke-open').height(42).width('100%').fontColor('#B44739').backgroundColor('#FFF1EC').enabled(!this.state.loading).onClick(()=>this.revoking=true)
      Text(`此链接关联 ${this.state.chats.length} 个会话`).id('folder-invites-chat-count').fontSize(13).fontColor('#718298').width('100%')
     }.padding(18).width('100%').attributeModifier(this.glass)
     ForEach(this.state.chats,(row:FolderFixedRow)=>{
      Column({space:6}){
       Text(row.title).id(`folder-invites-chat-${row.chatId}`).fontSize(16).fontColor('#233650').width('100%')
       Text(!row.known?'来源暂无法核对':row.protected?'受保护来源':row.chatKind==='private'?'私聊':row.chatKind==='channel'?'频道':'群组').fontSize(12).fontColor('#718298').width('100%')
      }.padding(16).width('100%').attributeModifier(this.glass)
     },(row:FolderFixedRow)=>String(row.chatId))
    }else if(this.state.received){
     ForEach(filterFolderInvites(this.state.rows,this.query),(row:FolderInviteRow)=>{
      Button(){Row({space:12}){
       Text('↗').fontSize(24).fontColor('#187CFF').width(36)
       Column({space:7}){Text(row.name||'未命名链接').id(`folder-invites-name-${row.key}`).fontSize(17).fontColor('#233650').width('100%');Text(`${row.count} 个关联会话`).id(`folder-invites-associated-${row.key}`).fontSize(12).fontColor('#718298')}.layoutWeight(1).alignItems(HorizontalAlign.Start)
       Text('›').fontSize(25).fontColor('#718298')
      }.padding(18).width('100%')}.id(`folder-invites-detail-${row.key}`).type(ButtonType.Normal).padding(0).width('100%').attributeModifier(this.glass).borderRadius(24).enabled(!this.state.loading).onClick(()=>this.select(row.scope,row.key))
     },(row:FolderInviteRow)=>`${row.scope}:${row.key}`)
     if(!this.state.rows.length){Text('当前账号尚未创建邀请链接').id('folder-invites-empty').fontSize(15).fontColor('#718298').padding(24)}
     else if(!filterFolderInvites(this.state.rows,this.query).length){Text('没有匹配名称的链接').id('folder-invites-filter-empty').fontSize(15).fontColor('#718298').padding(24)}
    }
   }.width('100%').padding({bottom:18})}.layoutWeight(1).width('100%').align(Alignment.Top).scrollBar(BarState.Auto)
  }.width('100%').height('100%').padding(12)
  }
 }
}
