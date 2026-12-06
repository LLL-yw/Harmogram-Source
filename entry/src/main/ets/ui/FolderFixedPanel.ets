import { FolderFixedChats, FolderFixedSnapshot, FolderFixedRow, FolderFixedKind, emptyFolderFixed, filterFolderFixedRows } from '../core/FolderFixedChats';
import { AppSession } from '../platform/AppSession';
import { ContentScope } from '../core/ContentProtection';
import { GlassStyle } from './GlassStyle';
import { KeyedDataSource } from './KeyedDataSource';
import { FolderFixedEditPanel } from './FolderFixedEditPanel';
import { FolderFixedAddPanel } from './FolderFixedAddPanel';

@Component
export struct FolderFixedPanel {
  @Prop folderId:number=0;
  @Prop originalName:string='';
  @Prop demo:boolean=false;
  onClose:()=>void=()=>{};
  onProtectionReady:()=>void=()=>{};
  onBackHandler:(handler:(()=>void)|undefined)=>void=()=>{};
  @State private state:FolderFixedSnapshot=emptyFolderFixed();
  @State private query:string='';
  @State private kind:FolderFixedKind='all';
  @State private error:string='';
  @State private editingId:number=0;
  @State private adding:boolean=false;
  private addingReady:boolean=false;
  private addingBack:(()=>void)|undefined;
  private editingBack:(()=>void)|undefined;
  private actor:FolderFixedChats|undefined;
  private content:ContentScope|undefined;
  private unsubscribe:(()=>void)|undefined;
  private active:boolean=false;
  private controller:TextInputController=new TextInputController();
  private rows:KeyedDataSource<FolderFixedRow>=new KeyedDataSource<FolderFixedRow>((row:FolderFixedRow)=>`${row.kind}:${row.chatId}`);
  private glass:GlassStyle=new GlassStyle(false,false,24);
  aboutToAppear():void{
    this.active=true;this.actor=AppSession.current?.folderFixed;this.content=AppSession.content?.open();this.content?.update([0]);this.onProtectionReady();
    this.unsubscribe=this.actor?.subscribe(()=>{if(this.active&&this.actor){const next=this.actor.snapshot();this.content?.update(this.editingId||this.adding&&this.addingReady?[]:next.received?next.sources:[0]);this.state=next;if(!next.active){this.query='';this.kind='all';this.controller.stopEditing();}this.updateRows();}});
    this.onBackHandler(()=>this.back());this.read();
  }
  aboutToDisappear():void{this.active=false;this.controller.stopEditing();this.query='';this.kind='all';this.rows.replace([]);this.unsubscribe?.();this.actor?.close(this.state.scope);this.content?.close();this.onBackHandler(undefined);}
  private back():void{if(this.editingId){this.editingBack?.();return;}if(this.adding){this.addingBack?.();return;}this.controller.stopEditing();this.onClose();}
  private edit(row:FolderFixedRow):void{this.controller.stopEditing();if(this.state.received&&!this.state.shared&&row.known&&row.chatKind!=='secret')this.editingId=row.chatId;}
  private async returnEdit():Promise<void>{this.editingId=0;await this.read();}
  private add():void{this.controller.stopEditing();if(this.state.received&&!this.state.shared&&!this.state.loading){this.addingReady=false;this.adding=true;}}
  private async returnAdd():Promise<void>{this.content?.update([0]);this.addingReady=false;this.adding=false;await this.read();}
  private visibleRows():FolderFixedRow[]{return filterFolderFixedRows(this.state.rows,this.kind,this.query);}
  private updateRows():void{this.rows.replace(this.visibleRows());}
  private async read():Promise<void>{this.controller.stopEditing();this.error='';try{await this.actor?.open(this.folderId,this.originalName);}catch(error){if(this.active)this.error=error instanceof Error?error.message:'固定名单来源暂不可用';}}
  private choose(kind:FolderFixedKind):void{this.controller.stopEditing();this.kind=kind;this.updateRows();}
  private rowLabel(row:FolderFixedRow):string{return row.kind==='pinned'?`固定置顶 · 第${row.rank}位`:row.kind==='included'?'固定包含':'固定排除';}
  private chatLabel(row:FolderFixedRow):string{if(!row.known)return `ID ${row.chatId}`;return row.chatKind==='private'?'私聊':row.chatKind==='secret'?'秘密聊天':row.chatKind==='channel'?'频道':'群组';}
  @Builder private tab(label:string,kind:FolderFixedKind,count:number){
    Button(`${label} ${count}`).id(`folder-fixed-kind-${kind}`).layoutWeight(1).height(38).fontSize(12).padding({left:6,right:6}).fontColor(this.kind===kind?'#FFFFFF':'#336798').backgroundColor(this.kind===kind?'#187CFF':'#E4EFFB').enabled(this.state.received&&!this.state.loading).onClick(()=>this.choose(kind))
  }
  @Builder private row(row:FolderFixedRow){
    Row({space:12}){
      Text(row.kind==='pinned'?'↑':row.kind==='included'?'＋':'−').fontSize(24).fontColor('#4B7EE4').width(40).height(40).textAlign(TextAlign.Center).backgroundColor('#EDF4FC').borderRadius(20)
      Column({space:7}){
        Text(row.title).id(`folder-fixed-name-${row.kind}-${row.chatId}`).fontSize(16).fontColor('#233650').maxLines(3).width('100%')
        Text(`${this.rowLabel(row)} · ${this.chatLabel(row)}`).fontSize(12).fontColor('#718298').width('100%')
        if(row.known&&row.protected){Text('受保护来源').fontSize(11).fontColor('#A46B1F')}
      }.alignItems(HorizontalAlign.Start).layoutWeight(1)
      if(!this.state.shared&&row.known&&row.chatKind!=='secret'){Button('调整').id(`folder-fixed-adjust-${row.chatId}`).height(36).fontSize(12).fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.loading).onClick(()=>this.edit(row))}
    }.id(`folder-fixed-row-${row.kind}-${row.chatId}`).padding(16).width('100%').attributeModifier(this.glass).borderRadius(24).clip(true)
  }
  build(){
    if(this.editingId){
      FolderFixedEditPanel({folderId:this.folderId,originalName:this.originalName,chatId:this.editingId,demo:this.demo,onClose:()=>this.returnEdit(),onProtectionReady:()=>this.content?.update([]),onBackHandler:(handler:(()=>void)|undefined)=>{this.editingBack=handler;}})
    }else if(this.adding){
      FolderFixedAddPanel({folderId:this.folderId,originalName:this.originalName,demo:this.demo,onClose:()=>this.returnAdd(),onProtectionReady:()=>{this.addingReady=true;this.content?.update([]);},onBackHandler:(handler:(()=>void)|undefined)=>{this.addingBack=handler;}})
    }else{
    Column({space:12}){
      Row({space:8}){
        Button('返回成员').id('folder-fixed-back').fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(()=>this.back())
        Text('固定会话名单').id('folder-fixed-title').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
        Button('刷新').id('folder-fixed-refresh').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.loading).onClick(()=>this.read())
      }.padding(10).width('100%').attributeModifier(this.glass)
      if(this.demo){Text('合成演示 · 固定配置名单').id('folder-fixed-demo').fontSize(12).fontColor('#A46B1F').width('100%').padding({left:8})}
      if(this.state.title){Text(this.state.title).id('folder-fixed-folder-name').fontSize(22).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%').padding({left:8})}
      Text('固定置顶、包含与排除是配置名单；实际成员请返回文件夹查看。').id('folder-fixed-scope').fontSize(12).fontColor('#718298').width('100%').padding({left:8,right:8})
      if(this.state.shared&&this.state.received){Text('可共享文件夹 · 只读查看配置').id('folder-fixed-shared').fontSize(12).fontColor('#718298').width('100%').padding({left:8})}
      if(this.state.loading){Text('正在核对固定名单与会话名称…').id('folder-fixed-loading').fontSize(13).fontColor('#718298')}
      if(this.state.error||this.error){Text(this.state.error||this.error).id('folder-fixed-error').fontSize(13).fontColor('#B44739').padding(12).width('100%').backgroundColor('#FFF1E5').borderRadius(16)}
      if(!this.state.active&&!this.state.loading){Text('页面已失效，请返回重新打开').id('folder-fixed-inactive').fontSize(13).fontColor('#718298')}
      if(this.state.received){
        if(!this.state.shared){Button('新增固定会话').id('folder-fixed-add-open').width('100%').height(42).fontColor('#187CFF').backgroundColor('#E4EFFB').enabled(!this.state.loading).onClick(()=>this.add())}
        Text(`置顶 ${this.state.counts.pinned} · 固定包含 ${this.state.counts.included} · 固定排除 ${this.state.counts.excluded}`).id('folder-fixed-count').fontSize(12).fontColor('#718298').width('100%').padding({left:8})
        Row({space:8}){
          this.tab('全部','all',this.state.rows.length)
          this.tab('置顶','pinned',this.state.counts.pinned)
          this.tab('包含','included',this.state.counts.included)
          this.tab('排除','excluded',this.state.counts.excluded)
        }.width('100%')
        if(this.state.rows.length){
          Row({space:8}){
            TextInput({placeholder:'筛选名单中的名称或ID',text:this.query,controller:this.controller}).id('folder-fixed-query').maxLength(80).height(46).layoutWeight(1).backgroundColor('#99FFFFFF').borderRadius(23).enabled(!this.state.loading).onChange((value:string)=>{this.query=value;this.updateRows();}).onSubmit(()=>this.controller.stopEditing())
            if(this.query){Button('清除').id('folder-fixed-query-clear').height(38).fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(()=>{this.controller.stopEditing();this.query='';this.updateRows();})}
          }.width('100%')
          Text(`显示 ${this.visibleRows().length} / 固定配置 ${this.state.rows.length} 项`).id('folder-fixed-filter-count').fontSize(12).fontColor('#718298').width('100%').padding({left:8})
          if(!this.visibleRows().length){Text('当前条件没有匹配项').id('folder-fixed-filter-empty').fontSize(14).fontColor('#718298').width('100%').padding(20).attributeModifier(this.glass)}
        }else{Text('没有配置固定会话').id('folder-fixed-empty').fontSize(17).fontColor('#718298').width('100%').padding(28).attributeModifier(this.glass)}
      }
      List({space:10}){LazyForEach(this.rows,(row:FolderFixedRow)=>{ListItem(){this.row(row)}},(row:FolderFixedRow)=>this.rows.rowKey(row))}.layoutWeight(1).width('100%')
    }.width('100%').height('100%').padding(12)
    }
  }
}
