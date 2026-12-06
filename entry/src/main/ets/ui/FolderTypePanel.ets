// Folder type editor. Primary actions stay outside the scrolling rule content.
import { FolderTypeRules, FolderTypeSnapshot, emptyFolderTypes } from '../core/FolderTypeRules';
import { AppSession } from '../platform/AppSession';
import { ContentScope } from '../core/ContentProtection';
import { GlassStyle } from './GlassStyle';

@Component
export struct FolderTypePanel {
  @Prop folderId:number=0;
  @Prop originalName:string='';
  @Prop demo:boolean=false;
  onClose:()=>void=()=>{};
  onProtectionReady:()=>void=()=>{};
  onBackHandler:(handler:(()=>void)|undefined)=>void=()=>{};
  @State private state:FolderTypeSnapshot=emptyFolderTypes();
  @State private error:string='';
  private actor:FolderTypeRules|undefined;
  private content:ContentScope|undefined;
  private unsubscribe:(()=>void)|undefined;
  private active:boolean=false;
  private glass:GlassStyle=new GlassStyle(false,false,26);
  private scroller:Scroller=new Scroller();
  aboutToAppear():void{
    this.active=true;this.actor=AppSession.current?.folderTypeRules;this.content=AppSession.content?.open();this.content?.update([0]);this.onProtectionReady();
    this.unsubscribe=this.actor?.subscribe(()=>{if(this.active&&this.actor){const next=this.actor.snapshot();this.content?.update(next.active&&!!next.title?[]:[0]);const changed=next.status!==this.state.status;this.state=next;if(changed)this.scroller.scrollTo({xOffset:0,yOffset:0});}});
    this.onBackHandler(()=>this.back());this.read();
  }
  aboutToDisappear():void{this.active=false;this.unsubscribe?.();this.actor?.close(this.state.scope);this.content?.close();this.onBackHandler(undefined);}
  private back():void{if(!this.state.busy)this.onClose();}
  private async read():Promise<void>{try{await this.actor?.open(this.folderId,this.originalName);}catch(_){if(this.active)this.error='当前无法读取类型范围，请返回目录刷新';}}
  private async action(confirm:boolean):Promise<void>{
    this.error='';try{if(confirm)await this.actor?.confirm(this.state.scope);else await this.actor?.review(this.state.scope);}catch(error){if(this.active)this.error=error instanceof Error?error.message:'请返回重新读取完整规则';}
  }
  private summary():string{return [this.state.selection.contacts?'联系人':'',this.state.selection.nonContacts?'非联系人':'',this.state.selection.bots?'机器人':'',this.state.selection.groups?'群组':'',this.state.selection.channels?'频道':''].filter((value:string)=>!!value).join('、')||'仅保留固定包含';}
  private toggle(kind:number):void{
    this.error='';const value=this.state.selection;
    this.actor?.set(this.state.scope,{contacts:kind===0?!value.contacts:value.contacts,nonContacts:kind===1?!value.nonContacts:value.nonContacts,bots:kind===2?!value.bots:value.bots,groups:kind===3?!value.groups:value.groups,channels:kind===4?!value.channels:value.channels});
  }
  @Builder private rule(label:string,detail:string,id:string,selected:boolean,kind:number){
    Button(){Row({space:12}){
      Text(selected?'✓':'＋').fontSize(20).fontColor(selected?'#FFFFFF':'#4B7EE4').width(32).height(32).textAlign(TextAlign.Center).backgroundColor(selected?'#4B7EE4':'#EDF4FC').borderRadius(16)
      Column({space:4}){Text(label).fontSize(16).fontColor('#233650');Text(detail).fontSize(12).fontColor('#718298').maxLines(3)}.alignItems(HorizontalAlign.Start).layoutWeight(1)
      Text(selected?'已包含':'不包含').fontSize(12).fontColor('#4B7EE4')
    }.padding(14).width('100%')}.id(id).type(ButtonType.Normal).padding(0).width('100%').backgroundColor(selected?'#DDEBFC':'#99FFFFFF').border({width:1,color:selected?'#704B7EE4':'#80FFFFFF'}).borderRadius(22).clip(true).enabled(!this.state.busy)
      .onClick(()=>this.toggle(kind))
  }
  build(){
    Column({space:14}){
      Row({space:8}){Button('返回目录').id('folder-type-back').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.busy).onClick(()=>this.back());Text('类型范围').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)}.padding(10).width('100%').attributeModifier(this.glass)
      if(this.state.error||this.error){Text(this.state.error||this.error).id('folder-type-error').fontSize(13).fontColor('#B44739').padding(12).width('100%').backgroundColor('#FFF1E5').borderRadius(16)}
      Scroll(this.scroller){Column({space:16}){
        if(this.demo){Text('合成演示 · 只修改本地文件夹规则').id('folder-type-demo').fontSize(12).fontColor('#A46B1F').width('100%')}
        if(this.state.loading||this.state.busy){LoadingProgress().width(32).height(32)}
        if(this.state.title){
          Text(this.state.title).id('folder-type-title').fontSize(24).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
          if(this.state.rules){
            Text(`保留：置顶 ${this.state.rules.pinned} · 包含 ${this.state.rules.included} · 排除 ${this.state.rules.excluded}`).id('folder-type-preserved').fontSize(13).fontColor('#718298').width('100%')
            Text(`按类型包含：${this.state.rules.includeKinds.join('、')||'无'}`).id('folder-type-types').fontSize(13).fontColor('#718298').width('100%')
            Text(`保留状态排除：${this.state.rules.excludeKinds.join('、')||'无'}`).id('folder-type-original').fontSize(13).fontColor('#718298').width('100%')
          }
          if(this.state.status==='editing'){
            this.rule('联系人','按账号的联系人状态筛选，不读取设备通讯录','folder-type-contacts',this.state.selection.contacts,0)
            this.rule('非联系人','已存在的普通非联系人私聊','folder-type-non-contacts',this.state.selection.nonContacts,1)
            this.rule('机器人','仅包含已有机器人私聊','folder-type-bots',this.state.selection.bots,2)
            this.rule('群组','普通群、超级群与论坛','folder-type-groups',this.state.selection.groups,3)
            this.rule('频道','已加入的广播频道','folder-type-channels',this.state.selection.channels,4)
            Text('只修改五项类型范围，名称、固定名单、状态筛选、图标和颜色均保留。成员仍以返回后重新读取的实际列表为准。').id('folder-type-scope').fontSize(13).fontColor('#718298').width('100%')
          }
          if(this.state.status==='review'||this.state.status==='accepted'){
            Text(`新类型范围：${this.summary()}`).id('folder-type-reviewed').fontSize(18).fontColor('#336798').width('100%').padding(14).backgroundColor('#EDF4FC').borderRadius(18)
            if(this.state.status==='review'){
              Text('确认只保存这五项类型范围，并重新读取完整配置核对。不会删除消息、退出群聊或移动会话。').id('folder-type-review-scope').fontSize(13).fontColor('#718298').width('100%')
              Button('返回调整').id('folder-type-edit').width('100%').fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.busy).onClick(()=>{this.error='';this.actor?.edit(this.state.scope);})
            }else{
              Text('类型范围已更新，完整配置已回读一致').id('folder-type-accepted').fontSize(17).fontColor('#317D54').width('100%')
              Text('返回目录重新查看成员；此结果不代表服务器或其他设备同步已完成。').fontSize(13).fontColor('#718298').width('100%')
            }
          }
        }
      }.padding(18).width('100%').alignItems(HorizontalAlign.Start).attributeModifier(this.glass)}.width('100%').layoutWeight(1).align(Alignment.Top).scrollBar(BarState.Auto)
      if(this.state.title&&this.state.status==='editing'){Button('核对类型范围').id('folder-type-review').height(44).width('100%').enabled(this.state.dirty&&!this.state.busy&&!this.state.loading).onClick(()=>this.action(false))}
      if(this.state.title&&this.state.status==='review'){Button(this.state.busy?'正在保存并回读…':'确认保存类型范围').id('folder-type-confirm').height(44).width('100%').enabled(!this.state.busy&&!this.state.loading).onClick(()=>this.action(true))}
    }.width('100%').height('100%').padding(12)
  }
}
