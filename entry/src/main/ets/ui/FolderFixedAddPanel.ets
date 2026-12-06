import {FolderFixedAdding,FolderFixedAddingSnapshot,emptyFixedAdding} from '../core/FolderFixedAdding';
import {FolderFixedAdditionKind} from '../core/FolderFixedAddition';
import {FolderFixedRow,filterFolderFixedRows} from '../core/FolderFixedChats';
import {AppSession} from '../platform/AppSession';
import {ContentScope} from '../core/ContentProtection';
import {GlassStyle} from './GlassStyle';
import {KeyedDataSource} from './KeyedDataSource';

@Component
export struct FolderFixedAddPanel {
 @Prop folderId:number=0;
 @Prop originalName:string='';
 @Prop demo:boolean=false;
 onClose:()=>void=()=>{};
 onProtectionReady:()=>void=()=>{};
 onBackHandler:(handler:(()=>void)|undefined)=>void=()=>{};
 @State private state:FolderFixedAddingSnapshot=emptyFixedAdding();
 @State private query:string='';
 @State private error:string='';
 private actor:FolderFixedAdding|undefined;
 private content:ContentScope|undefined;
 private unsubscribe:(()=>void)|undefined;
 private active:boolean=false;
 private controller:TextInputController=new TextInputController();
 private rows:KeyedDataSource<FolderFixedRow>=new KeyedDataSource<FolderFixedRow>((row:FolderFixedRow)=>String(row.chatId));
 private glass:GlassStyle=new GlassStyle(false,false,24);
 aboutToAppear():void{
  this.active=true;this.actor=AppSession.current?.folderFixedAdding;this.content=AppSession.content?.open();this.content?.update([0]);this.onProtectionReady();
  this.unsubscribe=this.actor?.subscribe(()=>{if(this.active&&this.actor){const next=this.actor.snapshot();this.content?.update(next.active?next.sources:[0]);this.state=next;this.rows.replace(filterFolderFixedRows(next.rows,'all',this.query));}});
  this.onBackHandler(()=>this.back());this.read('main');
 }
 aboutToDisappear():void{this.active=false;this.controller.stopEditing();this.query='';this.rows.replace([]);this.unsubscribe?.();this.actor?.close(this.state.scope);this.content?.close();this.onBackHandler(undefined);}
 private back():void{if(!this.state.busy)this.onClose();}
 private async read(range:string):Promise<void>{this.controller.stopEditing();this.query='';this.error='';try{await this.actor?.open(this.folderId,this.originalName,range);}catch(_){if(this.active)this.error='无法读取候选，请返回重新打开';}}
 private label(kind:FolderFixedAdditionKind):string{return kind==='pinned'?'固定置顶末尾':kind==='included'?'固定包含':'固定排除';}
 private select(id:number):void{this.controller.stopEditing();this.error='';try{this.actor?.select(this.state.scope,id);}catch(_){this.error='候选已变化，请返回重新读取';}}
 private choose(kind:FolderFixedAdditionKind):void{this.error='';try{this.actor?.set(this.state.scope,kind);}catch(_){this.error='名单位置无法核对';}}
 private reselect():void{this.error='';try{this.actor?.chooseAgain(this.state.scope);}catch(_){this.error='候选已变化，请返回重新读取';}}
 private edit():void{this.error='';try{this.actor?.edit(this.state.scope);}catch(_){this.error='核对已失效，请返回重新读取';}}
 private async review():Promise<void>{this.controller.stopEditing();this.error='';try{await this.actor?.review(this.state.scope);}catch(error){if(this.active)this.error=(error as Error).message;}}
 private async confirm():Promise<void>{this.error='';try{await this.actor?.confirm(this.state.scope);}catch(_){if(this.active)this.error='确认已失效，请返回重新读取';}}
 @Builder private positionChoice(kind:FolderFixedAdditionKind){
  Button(this.label(kind)).id(`folder-fixed-add-${kind}`).width('100%').height(46).fontColor(this.state.kind===kind?'#FFFFFF':'#336798').backgroundColor(this.state.kind===kind?'#187CFF':'#E4EFFB').enabled(!this.state.busy).onClick(()=>this.choose(kind))
 }
 build(){
  Column({space:12}){
   Row({space:8}){
    Button('返回名单').id('folder-fixed-add-back').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.busy).onClick(()=>this.back())
    Text('新增固定会话').id('folder-fixed-add-title').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
   }.padding(10).width('100%').attributeModifier(this.glass)
   if(this.demo){Text('合成演示 · 不操作真实文件夹').id('folder-fixed-add-demo').fontSize(12).fontColor('#A46B1F').width('100%')}
   if(this.state.title){Text(this.state.title).id('folder-fixed-add-folder').fontSize(21).fontColor('#233650').width('100%')}
   if(this.state.error||this.error){Text(this.state.error||this.error).id('folder-fixed-add-error').fontSize(13).fontColor('#B44739').padding(12).width('100%').backgroundColor('#FFF1E5').borderRadius(16)}
   if(this.state.loading){Text('正在核对已加载的会话与完整名单…').id('folder-fixed-add-loading').fontSize(13).fontColor('#718298')}
   if(this.state.status==='accepted'){
    Text('固定会话已新增，完整配置已回读一致').id('folder-fixed-add-accepted').fontSize(17).fontColor('#187CFF').width('100%').padding(20).attributeModifier(this.glass)
    Text('返回后重新读取名单；实际成员以文件夹列表为准。').fontSize(13).fontColor('#718298').width('100%')
    Blank()
   }else if(this.state.status==='editing'&&!this.state.chatId){
    Text('仅列出所选范围内已加载、未在三份固定名单中的普通会话。秘密或来源不明的候选不显示。').id('folder-fixed-add-scope').fontSize(12).fontColor('#718298').width('100%')
    Row({space:8}){
     Button('主列表').id('folder-fixed-add-main').layoutWeight(1).fontColor(this.state.range==='main'?'#FFFFFF':'#336798').backgroundColor(this.state.range==='main'?'#187CFF':'#E4EFFB').onClick(()=>this.read('main'))
     Button('归档').id('folder-fixed-add-archive').layoutWeight(1).fontColor(this.state.range==='archive'?'#FFFFFF':'#336798').backgroundColor(this.state.range==='archive'?'#187CFF':'#E4EFFB').onClick(()=>this.read('archive'))
    }.width('100%')
    if(this.state.limited){Text('本次仅核对已加载的前200个会话').id('folder-fixed-add-limited').fontSize(12).fontColor('#718298').width('100%')}
    if(this.state.skipped){Text(`另有 ${this.state.skipped} 项来源无法核对`).id('folder-fixed-add-skipped').fontSize(12).fontColor('#718298').width('100%')}
    Row({space:8}){
     TextInput({placeholder:'筛选候选名称或ID',text:this.query,controller:this.controller}).id('folder-fixed-add-query').maxLength(80).height(46).layoutWeight(1).backgroundColor('#99FFFFFF').onChange((value:string)=>{this.query=value;this.rows.replace(filterFolderFixedRows(this.state.rows,'all',value));}).onSubmit(()=>this.controller.stopEditing())
     if(this.query){Button('清除').id('folder-fixed-add-clear').fontSize(12).onClick(()=>{this.controller.stopEditing();this.query='';this.rows.replace(this.state.rows);})}
    }.width('100%')
    Text(`显示 ${filterFolderFixedRows(this.state.rows,'all',this.query).length} / 可选 ${this.state.rows.length} 项`).id('folder-fixed-add-count').fontSize(12).fontColor('#718298').width('100%')
    if(!this.state.rows.length){Text('此范围没有已加载的新候选；可先返回加载会话或归档。').id('folder-fixed-add-empty').fontSize(14).fontColor('#718298').width('100%').padding(16)}
    else if(!filterFolderFixedRows(this.state.rows,'all',this.query).length){Text('当前条件没有匹配候选').id('folder-fixed-add-filter-empty').fontSize(14).fontColor('#718298').width('100%').padding(16)}
    List({space:10}){LazyForEach(this.rows,(row:FolderFixedRow)=>{ListItem(){
     Row({space:10}){
      Column({space:6}){Text(row.title).id(`folder-fixed-add-name-${row.chatId}`).fontSize(16).fontColor('#233650').width('100%');Text(row.protected?'受保护来源':row.chatKind==='private'?'私聊':row.chatKind==='channel'?'频道':'群组').fontSize(12).fontColor('#718298')}.layoutWeight(1).alignItems(HorizontalAlign.Start)
      Button('选择').id(`folder-fixed-add-select-${row.chatId}`).height(36).fontSize(12).fontColor('#187CFF').backgroundColor('#EDF4FC').onClick(()=>this.select(row.chatId))
     }.padding(14).width('100%').attributeModifier(this.glass)
    }},(row:FolderFixedRow)=>this.rows.rowKey(row))}.layoutWeight(1).width('100%')
   }else if(this.state.chatId&&['editing','review'].includes(this.state.status)){
    Scroll(){Column({space:14}){
     Text(this.state.targetTitle).id('folder-fixed-add-target').fontSize(22).fontColor('#233650').width('100%')
     if(this.state.status==='editing'){
      Text('选择加入的位置。此操作不发送消息、不创建会话，也不替代实际成员读取。').fontSize(13).fontColor('#718298').width('100%')
      this.positionChoice('pinned');this.positionChoice('included');this.positionChoice('excluded')
      Button('重新选择会话').id('folder-fixed-add-reselect').width('100%').fontColor('#187CFF').backgroundColor('#E4EFFB').enabled(!this.state.busy).onClick(()=>this.reselect())
     }else{
      Text(`新增到：${this.label(this.state.kind)}`).id('folder-fixed-add-reviewed').fontSize(18).fontColor('#233650').width('100%')
      Text('确认将只新增这一个固定目标，其他规则与会话保持原配置。').fontSize(13).fontColor('#718298').width('100%')
     }
    }.padding(16).width('100%').attributeModifier(this.glass)}.layoutWeight(1).width('100%').align(Alignment.Top)
    if(this.state.status==='review'){
     Button('确认新增').id('folder-fixed-add-confirm').height(48).width('100%').enabled(!this.state.busy).onClick(()=>this.confirm())
     Button('返回修改').id('folder-fixed-add-edit').height(40).width('100%').fontColor('#187CFF').backgroundColor('#E4EFFB').enabled(!this.state.busy).onClick(()=>this.edit())
    }else{Button(this.state.busy?'正在核对…':'核对新增目标').id('folder-fixed-add-review').height(48).width('100%').enabled(!this.state.busy).onClick(()=>this.review())}
   }else{Blank()}
  }.width('100%').height('100%').padding(12)
 }
}
