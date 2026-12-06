import { FolderCreation, FolderCreationSnapshot, emptyFolderCreation, validFolderCreationName } from '../core/FolderCreation';
import { AppSession } from '../platform/AppSession';
import { ContentScope } from '../core/ContentProtection';
import { GlassStyle } from './GlassStyle';

@Component
export struct FolderCreationPanel {
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onProtectionReady: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: FolderCreationSnapshot = emptyFolderCreation();
  @State private error: string = '';
  private actor: FolderCreation | undefined;
  private unsubscribe: (() => void) | undefined;
  private content: ContentScope | undefined;
  private active: boolean = false;
  private input: TextInputController = new TextInputController();
  private glass: GlassStyle = new GlassStyle(false,false,26);
  aboutToAppear(): void {
    this.active=true;this.actor=AppSession.current?.folderCreation;this.content=AppSession.content?.open();this.content?.update([0]);this.onProtectionReady();
    this.unsubscribe=this.actor?.subscribe(()=>{if(this.active&&this.actor){const next=this.actor.snapshot();this.content?.update(next.active&&next.identified?[]:[0]);this.state=next;}});
    this.onBackHandler(()=>this.back());this.read();
  }
  aboutToDisappear(): void {this.input.stopEditing();this.active=false;this.unsubscribe?.();this.actor?.close(this.state.scope);this.content?.close();this.onBackHandler(undefined);}
  private back():void{if(!this.state.busy){this.input.stopEditing();this.onClose();}}
  private async read():Promise<void>{this.input.stopEditing();this.error='';try{await this.actor?.open();}catch(_){if(this.active)this.error='暂不能读取创建页面，请返回目录刷新';}}
  private async action(action:string):Promise<void>{
    this.input.stopEditing();this.error='';
    try{
      if(action==='review')await this.actor?.review(this.state.scope);
      else if(action==='confirm')await this.actor?.confirm(this.state.scope);
      else if(action==='recovery')await this.actor?.reviewRecovery(this.state.scope);
      else if(action==='clear')await this.actor?.confirmRecovery(this.state.scope);
      else if(action==='edit')this.actor?.edit(this.state.scope);
      else this.actor?.cancelRecovery(this.state.scope);
    }catch(_){if(this.active)this.error='页面状态已变化，请重新读取并核对';}
  }
  private kinds():string{return [this.state.groups?'群组':'',this.state.channels?'频道':''].filter((value:string)=>!!value).join('、');}
  @Builder private kind(label:string,id:string,selected:boolean,groups:boolean){
    Button(){Row({space:12}){
      Text(selected?'✓':'＋').fontSize(20).fontColor(selected?'#FFFFFF':'#4B7EE4').width(32).height(32).textAlign(TextAlign.Center).backgroundColor(selected?'#4B7EE4':'#EDF4FC').borderRadius(16)
      Column({space:4}){Text(label).fontSize(17).fontColor('#233650');Text(groups?'普通群与超级群，包括论坛':'已加入的广播频道').fontSize(12).fontColor('#718298')}.alignItems(HorizontalAlign.Start).layoutWeight(1)
      Text(selected?'已选择':'选择').fontSize(12).fontColor('#4B7EE4')
    }.padding(14).width('100%')}.id(id).type(ButtonType.Normal).padding(0).width('100%').backgroundColor(selected?'#DDEBFC':'#99FFFFFF').border({width:1,color:selected?'#704B7EE4':'#80FFFFFF'}).borderRadius(22).clip(true)
      .enabled(!this.state.busy&&!this.state.loading).onClick(()=>{this.input.stopEditing();this.actor?.setKinds(this.state.scope,groups?!this.state.groups:this.state.groups,groups?this.state.channels:!this.state.channels);})
  }
  build(){
    Column({space:14}){
      Row({space:8}){Button('返回目录').id('folder-create-back').enabled(!this.state.busy).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(()=>this.back());Text('创建聊天文件夹').fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)}.padding(10).width('100%').attributeModifier(this.glass)
      Scroll(){Column({space:16}){
        if(this.demo){Text('合成演示 · 不修改真实账号').id('folder-create-demo').fontSize(12).fontColor('#A46B1F').width('100%')}
        if(this.state.loading||this.state.busy){LoadingProgress().width(32).height(32)}
        if(this.state.status==='editing'){
          Text('把常用对话放在一起').fontSize(24).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
          TextInput({placeholder:'文件夹名称（1至12字）',text:this.state.name,controller:this.input}).id('folder-create-input').maxLength(48).height(52).width('100%').backgroundColor('#EDF4FC').borderRadius(18).enabled(!this.state.busy&&!this.state.loading)
            .onChange((value:string)=>this.actor?.setName(this.state.scope,value)).onSubmit(()=>this.input.stopEditing())
          Row(){Text(`${Array.from(this.state.name).length} / 12字`).id('folder-create-length').fontSize(12).fontColor(validFolderCreationName(this.state.name)?'#718298':'#B44739').layoutWeight(1);if(this.state.name){Button('清空').id('folder-create-clear-name').fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.busy).onClick(()=>{this.input.stopEditing();this.actor?.setName(this.state.scope,'');})}}.width('100%')
          Text('选择范围').fontSize(16).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
          this.kind('群组','folder-create-groups',this.state.groups,true)
          this.kind('频道','folder-create-channels',this.state.channels,false)
          Text('至少选择一种类型。按类型收纳对话，不移动或加入群聊；固定名单、共享链接和其他规则稍后支持。').id('folder-create-scope').fontSize(13).fontColor('#718298').width('100%')
          Text(`已同步 ${this.state.count} / 当前上限 ${this.state.limit} 个文件夹`).id('folder-create-capacity').fontSize(12).fontColor('#718298').width('100%')
          if(this.demo){Button('载入未确认回执样例').id('folder-create-demo-unknown').fontSize(12).fontColor('#A46B1F').backgroundColor(Color.Transparent).enabled(!this.state.busy).onClick(()=>{this.input.stopEditing();this.actor?.setName(this.state.scope,'回执未确认演示');this.actor?.setKinds(this.state.scope,true,false);})}
          Button('核对创建').id('folder-create-review').width('100%').enabled(!this.state.busy&&!this.state.loading&&validFolderCreationName(this.state.name)&&(this.state.groups||this.state.channels)).onClick(()=>this.action('review'))
        }
        if(this.state.status==='review'||this.state.status==='created'){
          Text(this.state.name).id('folder-create-name').fontSize(26).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
          Text(`按类型包含：${this.kinds()}`).id('folder-create-reviewed-kinds').fontSize(17).fontColor('#336798').width('100%')
          Text('固定置顶 0 · 总是包含 0 · 总是排除 0').id('folder-create-reviewed-lists').fontSize(13).fontColor('#718298').width('100%')
          Text('不按静音、已读或归档排除；私聊和机器人不在类型范围内。使用默认图标、无标签颜色，不创建分享链接。').fontSize(13).fontColor('#718298').width('100%')
          if(this.state.status==='review'){
            Text(`当前 ${this.state.count} 个 / 上限 ${this.state.limit} 个。确认后创建一个新文件夹；同名也会生成另一个文件夹。`).id('folder-create-review-scope').fontSize(13).fontColor('#718298').width('100%')
            Button('返回编辑').id('folder-create-edit').width('100%').fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.busy).onClick(()=>this.action('edit'))
            Button(this.state.busy?'正在创建并回读…':'确认创建一个文件夹').id('folder-create-confirm').width('100%').enabled(!this.state.busy).onClick(()=>this.action('confirm'))
          }else{
            Text('文件夹已创建，完整配置已回读一致').id('folder-create-accepted').fontSize(17).fontColor('#317D54').width('100%')
            Text(`新文件夹 ID：${this.state.folderId}`).id('folder-create-id').fontSize(12).fontColor('#718298').width('100%')
            Text('返回目录即可查看实际会话。此结果不代表跨设备或服务器同步已经完成。').fontSize(13).fontColor('#718298').width('100%')
          }
        }
        if(this.state.status==='unconfirmed'||this.state.status==='recovery-review'){
          Text('先核对上一次创建').id('folder-create-unconfirmed').fontSize(23).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
          Text('已清空本页名称和范围，只保留最小提交保护。请返回目录检查实际结果；目录同名不能证明是本次创建，不会自动重试。').id('folder-create-recovery-scope').fontSize(14).fontColor('#718298').width('100%')
          if(this.demo){Text('离线会话和文件夹会在应用重启后重置；提交保护单独保留，用于演示恢复流程。').id('folder-create-demo-reset').fontSize(12).fontColor('#A46B1F').width('100%')}
          if(this.state.status==='unconfirmed'){
            Button('我已检查目录，核对解除保护').id('folder-create-recovery-review').width('100%').enabled(!this.state.busy).onClick(()=>this.action('recovery'))
          }else{
            Text('解除只清理当前这次标记，不删除已创建的文件夹。随后再次创建可能得到另一个 ID；原表单不会恢复。').id('folder-create-recovery-warning').fontSize(14).fontColor('#A46B1F').width('100%')
            Button('保留保护').id('folder-create-recovery-keep').width('100%').fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.busy).onClick(()=>this.action('keep'))
            Button('确认解除本次保护').id('folder-create-recovery-confirm').width('100%').enabled(!this.state.busy).onClick(()=>this.action('clear'))
          }
        }
        if(this.state.status==='recovered'){
          Text('提交保护已解除').id('folder-create-recovered').fontSize(22).fontColor('#317D54').width('100%')
          Text('没有自动创建或删除文件夹。重新开始会读取当前账号、目录和数量上限，原表单不恢复。').fontSize(14).fontColor('#718298').width('100%')
          Button('重新开始创建').id('folder-create-restart').width('100%').enabled(!this.state.busy).onClick(()=>this.read())
        }
        if(this.state.error||this.error){Text(this.state.error||this.error).id('folder-create-error').fontSize(13).fontColor('#B44739').width('100%')}
        if(this.state.status==='unavailable'||this.state.status==='stale'){Button('重新读取空白创建页').id('folder-create-reload').width('100%').enabled(!this.state.busy&&!this.state.loading).onClick(()=>this.read())}
      }.padding(18).width('100%').alignItems(HorizontalAlign.Start).attributeModifier(this.glass)}.width('100%').layoutWeight(1).align(Alignment.Top).scrollBar(BarState.Auto)
    }.width('100%').height('100%').padding(12)
  }
}
