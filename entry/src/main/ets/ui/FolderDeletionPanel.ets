import { FolderDeletion, FolderDeletionSnapshot, emptyFolderDeletion } from '../core/FolderDeletion';
import { AppSession } from '../platform/AppSession';
import { ContentScope } from '../core/ContentProtection';
import { GlassStyle } from './GlassStyle';

@Component
export struct FolderDeletionPanel {
  @Prop folderId:number=0;
  @Prop originalName:string='';
  @Prop demo:boolean=false;
  onClose:()=>void=()=>{};
  onProtectionReady:()=>void=()=>{};
  onBackHandler:(handler:(()=>void)|undefined)=>void=()=>{};
  @State private state:FolderDeletionSnapshot=emptyFolderDeletion();
  @State private error:string='';
  private actor:FolderDeletion|undefined;
  private content:ContentScope|undefined;
  private unsubscribe:(()=>void)|undefined;
  private active:boolean=false;
  private glass:GlassStyle=new GlassStyle(false,false,26);
  aboutToAppear():void{
    this.active=true;this.actor=AppSession.current?.folderDeletion;this.content=AppSession.content?.open();this.content?.update([0]);this.onProtectionReady();
    this.unsubscribe=this.actor?.subscribe(()=>{if(this.active&&this.actor){const next=this.actor.snapshot();this.content?.update(next.active&&!!next.title?[]:[0]);this.state=next;}});
    this.onBackHandler(()=>this.back());this.read();
  }
  aboutToDisappear():void{this.active=false;this.unsubscribe?.();this.actor?.close(this.state.scope);this.content?.close();this.onBackHandler(undefined);}
  private back():void{if(!this.state.busy)this.onClose();}
  private async read():Promise<void>{try{await this.actor?.open(this.folderId,this.originalName);}catch(_){if(this.active)this.error='暂不能读取移除范围，请返回目录刷新';}}
  private async action(confirm:boolean):Promise<void>{this.error='';try{if(confirm)await this.actor?.confirm(this.state.scope);else await this.actor?.review(this.state.scope);}catch(_){if(this.active)this.error='请返回目录，重新选择并核对文件夹';}}
  build(){
    Column({space:14}){
      Row({space:8}){Button('返回目录').id('folder-delete-back').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.busy).onClick(()=>this.back());Text('移除文件夹').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)}.padding(10).width('100%').attributeModifier(this.glass)
      Scroll(){Column({space:16}){
        if(this.demo){Text('合成演示 · 不修改真实账号').id('folder-delete-demo').fontSize(12).fontColor('#A46B1F').width('100%')}
        if(this.state.loading||this.state.busy){LoadingProgress().width(32).height(32)}
        if(this.state.title){
          Text(this.state.title).id('folder-delete-title').fontSize(25).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
          if(this.state.rules){
            Text(`此配置：置顶 ${this.state.rules.pinned} · 包含 ${this.state.rules.included} · 排除 ${this.state.rules.excluded}`).id('folder-delete-counts').fontSize(13).fontColor('#718298').width('100%')
            Text(`类型范围：${this.state.rules.includeKinds.join('、')||'无'}`).fontSize(13).fontColor('#718298').width('100%')
          }
          Text('仅移除这个文件夹的配置与目录入口。聊天、消息、群成员身份和主列表/归档位置均保留。').id('folder-delete-scope').fontSize(15).fontColor('#233650').width('100%')
          Text('不会退出任何聊天，也不删除消息。需要恢复时可手动重新创建，新的文件夹会有另一个 ID。共享文件夹的退出范围暂不支持。').id('folder-delete-no-leave').fontSize(13).fontColor('#718298').width('100%')
          if(this.demo&&this.state.title==='移除回执演示'){Text('明确合成样例：确认会移除本地文件夹，但故意给出失败回执，用于核对未知结果，不会自动重试。').id('folder-delete-demo-unknown').fontSize(13).fontColor('#A46B1F').width('100%')}
          if(this.state.status==='ready'){
            Button('核对移除范围').id('folder-delete-review').width('100%').fontColor('#A84336').backgroundColor('#FFF0EB').enabled(!this.state.busy).onClick(()=>this.action(false))
          }
          if(this.state.status==='review'){
            Column({space:8}){Text('将移除这一个文件夹').fontSize(19).fontWeight(FontWeight.Medium).fontColor('#A84336');Text('退出聊天：0 · 删除消息：0').id('folder-delete-reviewed').fontSize(15).fontColor('#A84336')}.padding(16).width('100%').alignItems(HorizontalAlign.Start).backgroundColor('#FFF0EB').borderRadius(20)
            Button('保留文件夹').id('folder-delete-keep').width('100%').fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.busy).onClick(()=>{this.error='';this.actor?.cancelReview(this.state.scope);})
            Button(this.state.busy?'正在移除并核对目录…':'仅移除此文件夹').id('folder-delete-confirm').width('100%').fontColor(Color.White).backgroundColor('#B94B3D').enabled(!this.state.busy).onClick(()=>this.action(true))
          }
          if(this.state.status==='removed'){
            Text('此文件夹已从当前目录移除').id('folder-delete-removed').fontSize(19).fontColor('#317D54').width('100%')
            Text('已核对目录中其他文件夹 ID 与顺序保留。服务器或其他设备同步仍需另行确认。').fontSize(13).fontColor('#718298').width('100%')
          }
        }
        if(this.state.error||this.error){Text(this.state.error||this.error).id('folder-delete-error').fontSize(13).fontColor('#B44739').width('100%')}
      }.padding(18).width('100%').alignItems(HorizontalAlign.Start).attributeModifier(this.glass)}.width('100%').layoutWeight(1).align(Alignment.Top).scrollBar(BarState.Auto)
    }.width('100%').height('100%').padding(12)
  }
}
