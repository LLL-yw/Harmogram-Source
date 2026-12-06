import { FolderRename, FolderRenameSnapshot, emptyFolderRename, validFolderRename } from '../core/FolderRename';
import { AppSession } from '../platform/AppSession';
import { ContentScope } from '../core/ContentProtection';
import { GlassStyle } from './GlassStyle';

@Component
export struct FolderRenamePanel {
  @Prop folderId: number = 0;
  @Prop originalName: string = '';
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onProtectionReady: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: FolderRenameSnapshot = emptyFolderRename();
  private actor: FolderRename | undefined;
  private unsubscribe: (() => void) | undefined;
  private content: ContentScope | undefined;
  private active: boolean = false;
  private input: TextInputController = new TextInputController();
  private glass: GlassStyle = new GlassStyle(false,false,26);
  aboutToAppear(): void {
    this.active=true;this.actor=AppSession.current?.folderRename;this.content=AppSession.content?.open();this.content?.update([0]);this.onProtectionReady();
    this.unsubscribe=this.actor?.subscribe(()=>{if(this.active&&this.actor){const next=this.actor.snapshot();this.content?.update(next.active&&!!next.original?[]:[0]);this.state=next;}});
    this.onBackHandler(()=>{if(!this.state.busy){this.input.stopEditing();this.onClose();}});this.read();
  }
  aboutToDisappear(): void { this.input.stopEditing();this.active=false;this.unsubscribe?.();this.actor?.close(this.state.scope);this.content?.close();this.onBackHandler(undefined); }
  private async read(): Promise<void> { try{await this.actor?.open(this.folderId,this.originalName);}catch(_){if(this.active){const state=emptyFolderRename();state.error='无法读取原文件夹，请返回目录刷新';this.state=state;}} }
  private async review(): Promise<void> { this.input.stopEditing();try{await this.actor?.review(this.state.scope);}catch(_){if(this.active)this.state.error='请输入不同的1至12字名称，再核对改名';} }
  private async confirm(): Promise<void> { this.input.stopEditing();try{await this.actor?.confirm(this.state.scope);}catch(_){if(this.active)this.state.error='请返回目录，重新核对当前文件夹';} }
  build() {
    Column({space:14}) {
      Row({space:8}) {
        Button('返回目录').id('folder-rename-back').enabled(!this.state.busy).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(()=>{this.input.stopEditing();this.onClose();})
        Text('重命名文件夹').fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.padding(10).width('100%').attributeModifier(this.glass)
      Scroll() {
        Column({space:15}) {
          if(this.demo){Text('合成演示 · 只修改本地演示文件夹').id('folder-rename-demo').fontSize(12).fontColor('#A46B1F').width('100%')}
          if(this.state.loading||this.state.busy){LoadingProgress().width(32).height(32)}
          if(this.state.original){
            Text('原名称').fontSize(12).fontColor('#718298').width('100%')
            Text(this.state.original).id('folder-rename-original').fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
            if(this.state.status==='editing'||this.state.status==='review'){
              TextInput({placeholder:'输入新名称（1至12字）',text:this.state.name,controller:this.input}).id('folder-rename-input').maxLength(48).height(50).width('100%').backgroundColor('#EDF4FC').borderRadius(18)
                .enabled(!this.state.loading&&!this.state.busy).onChange((value:string)=>this.actor?.setName(this.state.scope,value)).onSubmit(()=>this.input.stopEditing())
              Row(){Text(`${Array.from(this.state.name).length} / 12字`).id('folder-rename-length').fontSize(12).fontColor(validFolderRename(this.state.name)?'#718298':'#B44739').layoutWeight(1)
                if(this.state.name){Button('清空').id('folder-rename-clear').fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.loading&&!this.state.busy).onClick(()=>{this.input.stopEditing();this.actor?.setName(this.state.scope,'');})}
              }.width('100%')
            }
            if(this.state.rules){
              Text(`保留：置顶 ${this.state.rules.pinned} · 包含 ${this.state.rules.included} · 排除 ${this.state.rules.excluded}`).id('folder-rename-rules').fontSize(13).fontColor('#718298').width('100%')
              Text(`按类型包含：${this.state.rules.includeKinds.join('、')||'无'}`).fontSize(12).fontColor('#718298').width('100%')
              Text(`按状态排除：${this.state.rules.excludeKinds.join('、')||'无'}`).fontSize(12).fontColor('#718298').width('100%')
            }
            Text('新名称使用普通文本；成员、置顶、筛选规则、图标和颜色均保留本次读取的配置。原名称中的自定义表情将由新文本替换。').id('folder-rename-scope').fontSize(13).fontColor('#718298').width('100%')
            if(this.state.status==='editing'){
              Button('核对改名').id('folder-rename-review').width('100%').enabled(!this.state.loading&&!this.state.busy&&validFolderRename(this.state.name)&&this.state.name!==this.state.original).onClick(()=>this.review())
            }
            if(this.state.status==='review'){
              Text(`新名称：${this.state.reviewed}`).id('folder-rename-reviewed').fontSize(18).fontWeight(FontWeight.Medium).fontColor('#336798').padding(14).width('100%').backgroundColor('#EDF4FC').borderRadius(18)
              Text('确认后保存这个文件夹的新名称，并重新读取完整配置核对。').fontSize(13).fontColor('#718298').width('100%')
              Button(this.state.busy?'正在保存并回读…':'确认改名').id('folder-rename-confirm').width('100%').enabled(!this.state.loading&&!this.state.busy).onClick(()=>this.confirm())
            }
            if(this.state.status==='accepted'){
              Text(`新名称：${this.state.reviewed}`).id('folder-rename-reviewed').fontSize(19).fontColor('#233650').width('100%')
              Text('名称已更新，完整规则已回读一致').id('folder-rename-accepted').fontSize(16).fontColor('#317D54').width('100%')
            }
          }
          if(this.state.error){Text(this.state.error).id('folder-rename-error').fontSize(13).fontColor('#B44739').width('100%')}
        }.padding(18).width('100%').alignItems(HorizontalAlign.Start).attributeModifier(this.glass)
      }.width('100%').layoutWeight(1)
    }.width('100%').height('100%').padding(12)
  }
}
