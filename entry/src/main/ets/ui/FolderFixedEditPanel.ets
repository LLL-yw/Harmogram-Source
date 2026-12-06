import {FolderFixedEditing,FolderFixedEditingSnapshot,emptyFixedEditing} from '../core/FolderFixedEditing';
import {FolderFixedTarget} from '../core/FolderFixedConfiguration';
import {AppSession} from '../platform/AppSession';
import {ContentScope} from '../core/ContentProtection';
import {GlassStyle} from './GlassStyle';

@Component
export struct FolderFixedEditPanel {
 @Prop folderId:number=0;
 @Prop originalName:string='';
 @Prop chatId:number=0;
 @Prop demo:boolean=false;
 onClose:()=>void=()=>{};
 onProtectionReady:()=>void=()=>{};
 onBackHandler:(handler:(()=>void)|undefined)=>void=()=>{};
 @State private state:FolderFixedEditingSnapshot=emptyFixedEditing();
 @State private error:string='';
 private actor:FolderFixedEditing|undefined;
 private content:ContentScope|undefined;
 private unsubscribe:(()=>void)|undefined;
 private active:boolean=false;
 private glass:GlassStyle=new GlassStyle(false,false,24);
 aboutToAppear():void{
  this.active=true;this.actor=AppSession.current?.folderFixedEditing;this.content=AppSession.content?.open();this.content?.update([0]);this.onProtectionReady();
  this.unsubscribe=this.actor?.subscribe(()=>{if(this.active&&this.actor){const next=this.actor.snapshot();this.content?.update(next.active?next.sources:[0]);this.state=next;}});
  this.onBackHandler(()=>this.back());this.read();
 }
 aboutToDisappear():void{this.active=false;this.unsubscribe?.();this.actor?.close(this.state.scope);this.content?.close();this.onBackHandler(undefined);}
 private back():void{if(!this.state.busy)this.onClose();}
 private async read():Promise<void>{try{await this.actor?.open(this.folderId,this.originalName,this.chatId);}catch(_){if(this.active)this.error='无法读取固定名单，请返回刷新';}}
 private label(kind:FolderFixedTarget):string{return kind==='pinned'?'固定置顶':kind==='included'?'固定包含':kind==='excluded'?'固定排除':'移出固定名单';}
 private choose(to:FolderFixedTarget):void{this.error='';try{this.actor?.set(this.state.scope,to);}catch(_){this.error='页面已变化，请返回重新读取';}}
 private movePin(delta:number):void{this.error='';try{this.actor?.setPinPosition(this.state.scope,this.state.pinPosition+delta);}catch(_){this.error='完整置顶顺序已变化，请返回重新读取';}}
 private reviewed():string{return this.state.from==='pinned'&&this.state.to==='pinned'?`固定置顶 · 第${this.state.originalPinPosition}位 → 第${this.state.pinPosition}位`:`${this.label(this.state.from)} → ${this.label(this.state.to)}`;}
 private async action(confirm:boolean):Promise<void>{this.error='';try{if(confirm)await this.actor?.confirm(this.state.scope);else await this.actor?.review(this.state.scope);}catch(error){if(this.active)this.error=error instanceof Error?error.message:'请重新读取完整名单';}}
 @Builder private option(kind:FolderFixedTarget,detail:string){
  Button(){Row({space:12}){
   Text(this.state.to===kind?'✓':'○').fontSize(21).fontColor('#187CFF').width(28)
   Column({space:4}){Text(this.label(kind)).fontSize(16).fontColor('#233650');Text(detail).fontSize(12).fontColor('#718298').maxLines(3)}.alignItems(HorizontalAlign.Start).layoutWeight(1)
  }.width('100%').padding(14)}.id(`folder-fixed-edit-${kind}`).width('100%').type(ButtonType.Normal).padding(0).backgroundColor(this.state.to===kind?'#DDEBFC':'#99FFFFFF').borderRadius(20).enabled(!this.state.busy).onClick(()=>this.choose(kind))
 }
 build(){
  Column({space:12}){
   Row({space:8}){Button('返回名单').id('folder-fixed-edit-back').backgroundColor(Color.Transparent).fontColor('#187CFF').enabled(!this.state.busy).onClick(()=>this.back());Text('调整固定名单').fontSize(21).fontColor('#233650').layoutWeight(1)}.padding(10).width('100%').attributeModifier(this.glass)
   Scroll(){Column({space:14}){
    if(this.demo){Text('合成演示 · 仅修改本地配置').fontSize(12).fontColor('#A46B1F').width('100%')}
    if(this.state.loading||this.state.busy){LoadingProgress().width(32).height(32)}
    if(this.state.title){Text(this.state.title).id('folder-fixed-edit-folder').fontSize(21).fontColor('#233650').width('100%')}
    if(this.state.targetTitle){Text(this.state.targetTitle).id('folder-fixed-edit-target').fontSize(19).fontColor('#233650').width('100%');Text(`原位置：${this.label(this.state.from)}`).id('folder-fixed-edit-original').fontSize(13).fontColor('#718298').width('100%')}
    if(this.state.status==='editing'){
     this.option('pinned',this.state.from==='pinned'?'保持置顶，可在下方调整完整顺序':'放到固定置顶末尾，保留其他置顶顺序')
     if(this.state.from==='pinned'&&this.state.to==='pinned'){
      Row({space:10}){
       Button('上移').id('folder-fixed-edit-pin-up').height(38).fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.busy&&this.state.pinPosition>1).onClick(()=>this.movePin(-1))
       Text(`第 ${this.state.pinPosition} / ${this.state.pinCount} 位`).id('folder-fixed-edit-pin-position').fontSize(14).fontColor('#336798').layoutWeight(1).textAlign(TextAlign.Center)
       Button('下移').id('folder-fixed-edit-pin-down').height(38).fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.busy&&this.state.pinPosition<this.state.pinCount).onClick(()=>this.movePin(1))
      }.width('100%')
      Text('位置按完整置顶名单计算，查询隐藏的条目仍计入顺序。').fontSize(12).fontColor('#718298').width('100%')
     }
     this.option('included','总是包含；取消置顶需明确选择此项')
     this.option('excluded','总是排除；会改变此文件夹的筛选结果')
     this.option('removed','移除固定规则，之后由类型和状态规则决定是否显示')
     Text('仅调整这一项，保留名称、表情、图标、颜色和其他规则。不会删除聊天、退出群聊或更改消息已读状态。').id('folder-fixed-edit-scope').fontSize(12).fontColor('#718298').width('100%')
    }
    if(this.state.status==='review'||this.state.status==='accepted'){
     Text(this.reviewed()).id('folder-fixed-edit-reviewed').fontSize(19).fontColor('#336798').width('100%').padding(16).backgroundColor('#EDF4FC').borderRadius(18)
     if(this.state.status==='review'){
      Text('确认保存这一个固定规则，并重新读取完整配置核对。实际成员以返回后重新读取的列表为准。').id('folder-fixed-edit-review-scope').fontSize(13).fontColor('#718298').width('100%')
      Button('返回调整').id('folder-fixed-edit-adjust').width('100%').backgroundColor('#EDF4FC').fontColor('#187CFF').enabled(!this.state.busy).onClick(()=>this.actor?.edit(this.state.scope))
     }else{Text('固定名单已更新，完整配置已回读一致').id('folder-fixed-edit-accepted').fontSize(17).fontColor('#317D54').width('100%')}
    }
    if(this.state.error||this.error){Text(this.state.error||this.error).id('folder-fixed-edit-error').fontSize(13).fontColor('#B44739').width('100%')}
   }.padding(18).width('100%').alignItems(HorizontalAlign.Start).attributeModifier(this.glass)}.width('100%').layoutWeight(1).align(Alignment.Top)
   if(this.state.status==='editing'){Button('核对名单修改').id('folder-fixed-edit-review').width('100%').enabled(this.state.dirty&&!this.state.busy).onClick(()=>this.action(false))}
   if(this.state.status==='review'){Button(this.state.busy?'正在保存并回读…':'确认保存名单').id('folder-fixed-edit-confirm').width('100%').enabled(!this.state.busy).onClick(()=>this.action(true))}
  }.width('100%').height('100%').padding(12)
 }
}
