import { FolderOrdering, FolderOrderingSnapshot, emptyFolderOrdering } from '../core/FolderOrdering';
import { AppSession } from '../platform/AppSession';
import { ContentScope } from '../core/ContentProtection';
import { GlassStyle } from './GlassStyle';

@Component
export struct FolderOrderingPanel {
  @Prop demo:boolean=false;
  onClose:()=>void=()=>{};
  onProtectionReady:()=>void=()=>{};
  onBackHandler:(handler:(()=>void)|undefined)=>void=()=>{};
  @State private state:FolderOrderingSnapshot=emptyFolderOrdering();
  @State private error:string='';
  private actor:FolderOrdering|undefined;
  private content:ContentScope|undefined;
  private unsubscribe:(()=>void)|undefined;
  private active:boolean=false;
  private glass:GlassStyle=new GlassStyle(false,false,26);
  aboutToAppear():void{
    this.active=true;this.actor=AppSession.current?.folderOrdering;this.content=AppSession.content?.open();this.content?.update([0]);this.onProtectionReady();
    this.unsubscribe=this.actor?.subscribe(()=>{if(this.active&&this.actor){const next=this.actor.snapshot();this.content?.update(next.active&&next.items.length>0?[]:[0]);this.state=next;}});
    this.onBackHandler(()=>this.back());this.read();
  }
  aboutToDisappear():void{this.active=false;this.unsubscribe?.();this.actor?.close(this.state.scope);this.content?.close();this.onBackHandler(undefined);}
  private back():void{if(!this.state.busy)this.onClose();}
  private async read():Promise<void>{try{await this.actor?.open();}catch(_){if(this.active)this.error='当前不能读取排序，请返回目录刷新';}}
  private async action(confirm:boolean):Promise<void>{this.error='';try{if(confirm)await this.actor?.confirm(this.state.scope);else await this.actor?.review(this.state.scope);}catch(error){if(this.active)this.error=error instanceof Error?error.message:'请重新读取排序';}}
  private move(id:number,direction:number):void{try{this.error='';this.actor?.move(this.state.scope,id,direction);}catch(_){if(this.active)this.error='排序来源已变化，请返回目录重新读取';}}
  private name(id:number):string{return this.state.items.find(item=>item.id===id)?.name||'';}
  @Builder private item(id:number,index:number){
    Row({space:8}){
      Text(`${index+1}`).fontSize(13).fontColor('#718298').width(24)
      Column({space:4}){
        Text(this.name(id)).id(`folder-order-name-${id}`).fontSize(16).fontWeight(id===0?FontWeight.Medium:FontWeight.Regular).fontColor('#233650').maxLines(2)
        if(id===0){Text('主聊天列表').fontSize(11).fontColor('#718298')}
      }.alignItems(HorizontalAlign.Start).layoutWeight(1)
      if(this.state.status==='editing'){
        Button('上移').id(`folder-order-up-${id}`).fontSize(12).fontColor('#187CFF').backgroundColor('#EDF4FC').padding({left:10,right:10}).enabled(index>0&&!this.state.busy).onClick(()=>this.move(id,-1))
        Button('下移').id(`folder-order-down-${id}`).fontSize(12).fontColor('#187CFF').backgroundColor('#EDF4FC').padding({left:10,right:10}).enabled(index<this.state.selected.length-1&&!this.state.busy).onClick(()=>this.move(id,1))
      }
    }.padding(12).width('100%').backgroundColor(id===0?'#DDEBFC':'#99FFFFFF').borderRadius(20)
  }
  build(){
    Column({space:14}){
      Row({space:8}){Button('返回目录').id('folder-order-back').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.busy).onClick(()=>this.back());Text('调整文件夹顺序').fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)}.padding(10).width('100%').attributeModifier(this.glass)
      Scroll(){Column({space:14}){
        if(this.demo){Text('合成演示 · 只修改本地演示顺序').id('folder-order-demo').fontSize(12).fontColor('#A46B1F').width('100%')}
        if(this.state.loading||this.state.busy){LoadingProgress().width(32).height(32)}
        if(this.state.items.length){
          Text(this.state.status==='review'?'核对新顺序':'聊天与文件夹').id('folder-order-title').fontSize(24).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
          Text('只调整入口顺序，所有文件夹、名称、成员与规则均保留。确认前不会修改目录。').id('folder-order-scope').fontSize(13).fontColor('#718298').width('100%')
          if(this.state.mainMustLead){Text(this.state.selected[0]===0?'“聊天”位于首位，其他文件夹顺序可单独调整。':'当前排序权限要求“聊天”位于首位。请先把它上移到最前面，再核对新顺序。').id('folder-order-main-policy').fontSize(13).fontColor('#A46B1F').width('100%')}
          ForEach(this.state.selected,(id:number,index:number)=>{this.item(id,index)},(id:number)=>`${id}`)
          if(this.state.status==='editing'){
            Button('核对新顺序').id('folder-order-review').width('100%').enabled(this.state.dirty&&!this.state.busy).onClick(()=>this.action(false))
          }
          if(this.state.status==='review'){
            Text('确认仅保存上方顺序，不创建或移除文件夹，也不退出聊天。').id('folder-order-reviewed').fontSize(13).fontColor('#718298').width('100%')
            Button('返回调整').id('folder-order-edit').width('100%').fontColor('#187CFF').backgroundColor('#EDF4FC').enabled(!this.state.busy).onClick(()=>{this.error='';this.actor?.edit(this.state.scope);})
            Button(this.state.busy?'正在保存并核对目录…':'确认保存顺序').id('folder-order-confirm').width('100%').enabled(!this.state.busy).onClick(()=>this.action(true))
          }
          if(this.state.status==='accepted'){
            Text('入口顺序已更新，完整目录已核对一致').id('folder-order-accepted').fontSize(18).fontColor('#317D54').width('100%')
            Text('此结果不代表服务器或其他设备同步已完成。').fontSize(13).fontColor('#718298').width('100%')
          }
        }
        if(this.state.error||this.error){Text(this.state.error||this.error).id('folder-order-error').fontSize(13).fontColor('#B44739').width('100%')}
      }.padding(18).width('100%').alignItems(HorizontalAlign.Start).attributeModifier(this.glass)}.width('100%').layoutWeight(1).align(Alignment.Top).scrollBar(BarState.Auto)
    }.width('100%').height('100%').padding(12)
  }
}
