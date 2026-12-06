import { FolderStateRules, FolderStateSnapshot, emptyFolderState } from '../core/FolderStateRules';
import { AppSession } from '../platform/AppSession';
import { ContentScope } from '../core/ContentProtection';
import { GlassStyle } from './GlassStyle';

@Component
export struct FolderStatePanel {
  @Prop folderId:number=0;
  @Prop originalName:string='';
  @Prop demo:boolean=false;
  onClose:()=>void=()=>{};
  onProtectionReady:()=>void=()=>{};
  onBackHandler:(handler:(()=>void)|undefined)=>void=()=>{};
  @State private state:FolderStateSnapshot=emptyFolderState();
  @State private error:string='';
  private actor:FolderStateRules|undefined;
  private content:ContentScope|undefined;
  private unsubscribe:(()=>void)|undefined;
  private active:boolean=false;
  private glass:GlassStyle=new GlassStyle(false,false,26);
  private scroller:Scroller=new Scroller();
  aboutToAppear():void{
    this.active=true;this.actor=AppSession.current?.folderStateRules;this.content=AppSession.content?.open();this.content?.update([0]);this.onProtectionReady();
    this.unsubscribe=this.actor?.subscribe(()=>{if(this.active&&this.actor){const next=this.actor.snapshot();this.content?.update(next.active&&!!next.title?[]:[0]);const changed=next.status!==this.state.status;this.state=next;if(changed)this.scroller.scrollTo({xOffset:0,yOffset:0});}});
    this.onBackHandler(()=>this.back());this.read();
  }
  aboutToDisappear():void{this.active=false;this.unsubscribe?.();this.actor?.close(this.state.scope);this.content?.close();this.onBackHandler(undefined);}
  private back():void{if(!this.state.busy)this.onClose();}
  private async read():Promise<void>{try{await this.actor?.open(this.folderId,this.originalName);}catch(_){if(this.active)this.error='当前无法读取状态规则，请返回目录刷新';}}
  private async action(confirm:boolean):Promise<void>{
    this.error='';try{if(confirm)await this.actor?.confirm(this.state.scope);else await this.actor?.review(this.state.scope);}catch(error){if(this.active)this.error=error instanceof Error?error.message:'请返回重新读取完整规则';}
  }
  private summary():string{return [this.state.muted?'静音会话':'',this.state.read?'已读会话':'',this.state.archived?'归档会话':''].filter((value:string)=>!!value).join('、')||'无';}
  @Builder private rule(label:string,detail:string,id:string,selected:boolean,kind:number){
    Button(){Row({space:12}){
      Text(selected?'✓':'＋').fontSize(20).fontColor(selected?'#FFFFFF':'#4B7EE4').width(32).height(32).textAlign(TextAlign.Center).backgroundColor(selected?'#4B7EE4':'#EDF4FC').borderRadius(16)
      Column({space:4}){Text(label).fontSize(16).fontColor('#233650');Text(detail).fontSize(12).fontColor('#718298').maxLines(3)}.alignItems(HorizontalAlign.Start).layoutWeight(1)
      Text(selected?'已排除':'不排除').fontSize(12).fontColor('#4B7EE4')
    }.padding(14).width('100%')}.id(id).type(ButtonType.Normal).padding(0).width('100%').backgroundColor(selected?'#DDEBFC':'#99FFFFFF').border({width:1,color:selected?'#704B7EE4':'#80FFFFFF'}).borderRadius(22).clip(true).enabled(!this.state.busy)
      .onClick(()=>{this.error='';this.actor?.set(this.state.scope,kind===0?!this.state.muted:this.state.muted,kind===1?!this.state.read:this.state.read,kind===2?!this.state.archived:this.state.archived);})
  }
  build(){
    Column({space:14}){
      Row({space:8}){Button('返回目录').id('folder-state-back').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.busy).onClick(()=>this.back());Text('状态筛选').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)}.padding(10).width('100%').attributeModifier(this.glass)
      if(this.state.error||this.error){Text(this.state.error||this.error).id('folder-state-error').fontSize(13).fontColor('#B44739').padding(12).width('100%').backgroundColor('#FFF1E5').borderRadius(16)}
      Scroll(this.scroller){Column({space:16}){
        if(this.demo){Text('合成演示 · 只修改本地文件夹规则').id('folder-state-demo').fontSize(12).fontColor('#A46B1F').width('100%')}
        if(this.state.loading||this.state.busy){LoadingProgress().width(32).height(32)}
        if(this.state.title){
          Text(this.state.title).id('folder-state-title').fontSize(24).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
          if(this.state.rules){
            Text(`保留：置顶 ${this.state.rules.pinned} · 包含 ${this.state.rules.included} · 排除 ${this.state.rules.excluded}`).id('folder-state-preserved').fontSize(13).fontColor('#718298').width('100%')
            Text(`按类型包含：${this.state.rules.includeKinds.join('、')||'无'}`).id('folder-state-types').fontSize(13).fontColor('#718298').width('100%')
            Text(`原状态排除：${this.state.rules.excludeKinds.join('、')||'无'}`).id('folder-state-original').fontSize(13).fontColor('#718298').width('100%')
          }
          if(this.state.status==='editing'){
            this.rule('排除静音会话','保留固定包含；未读提及等例外由 Telegram 决定','folder-state-muted',this.state.muted,0)
            this.rule('排除已读会话','按实际未读与手动未读状态筛选','folder-state-read',this.state.read,1)
            this.rule('排除归档会话','保留固定包含，不移动归档中的会话','folder-state-archived',this.state.archived,2)
            Text('只修改三项状态筛选，名称、类型范围、固定名单、图标和颜色均保留。成员仍以返回后重新读取的实际列表为准。').id('folder-state-scope').fontSize(13).fontColor('#718298').width('100%')
          }
          if(this.state.status==='review'||this.state.status==='accepted'){
            Text(`新状态排除：${this.summary()}`).id('folder-state-reviewed').fontSize(18).fontColor('#336798').width('100%').padding(14).backgroundColor('#EDF4FC').borderRadius(18)
            if(this.state.status==='review'){
              Text('确认只保存这三项筛选，并重新读取完整配置核对。不会删除消息、退出群聊或移动会话。').id('folder-state-review-scope').fontSize(13).fontColor('#718298').width('100%')
              Button('返回调整').id('folder-state-edit').width('100%').fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.busy).onClick(()=>{this.error='';this.actor?.edit(this.state.scope);})
            }else{
              Text('状态规则已更新，完整配置已回读一致').id('folder-state-accepted').fontSize(17).fontColor('#317D54').width('100%')
              Text('返回目录重新查看成员；此结果不代表服务器或其他设备同步已完成。').fontSize(13).fontColor('#718298').width('100%')
            }
          }
        }
      }.padding(18).width('100%').alignItems(HorizontalAlign.Start).attributeModifier(this.glass)}.width('100%').layoutWeight(1).align(Alignment.Top).scrollBar(BarState.Auto)
      if(this.state.title&&this.state.status==='editing'){Button('核对状态规则').id('folder-state-review').height(44).width('100%').enabled(this.state.dirty&&!this.state.busy&&!this.state.loading).onClick(()=>this.action(false))}
      if(this.state.title&&this.state.status==='review'){Button(this.state.busy?'正在保存并回读…':'确认保存状态规则').id('folder-state-confirm').height(44).width('100%').enabled(!this.state.busy&&!this.state.loading).onClick(()=>this.action(true))}
    }.width('100%').height('100%').padding(12)
  }
}
