import {FirstInviteRecovery,FirstInviteRecoverySnapshot,emptyFirstInviteRecovery} from '../core/FirstInviteRecovery';
import {ContentScope} from '../core/ContentProtection';
import {AppSession} from '../platform/AppSession';
import {GlassStyle} from './GlassStyle';
@Component
export struct FirstInviteRecoveryPanel {
 @Prop demo:boolean=false;
 onClose:()=>void=()=>{};
 onProtectionReady:()=>void=()=>{};
 onBackHandler:(handler:(()=>void)|undefined)=>void=()=>{};
 @State private state:FirstInviteRecoverySnapshot=emptyFirstInviteRecovery();
 @State private error:string='';
 private actor:FirstInviteRecovery|undefined;
 private content:ContentScope|undefined;
 private unsubscribe:(()=>void)|undefined;
 private active:boolean=false;
 private glass:GlassStyle=new GlassStyle(false,false,24);
 aboutToAppear():void{this.active=true;this.actor=AppSession.current?.firstInviteRecovery;this.content=AppSession.content?.open();this.content?.update([0]);this.onProtectionReady();this.unsubscribe=this.actor?.subscribe(()=>{if(this.active&&this.actor)this.state=this.actor.snapshot();});this.onBackHandler(()=>this.back());this.read();}
 aboutToDisappear():void{this.active=false;this.unsubscribe?.();this.actor?.close(this.state.scope);this.content?.close();this.onBackHandler(undefined);}
 private back():void{if(!this.state.busy&&!this.state.loading)this.onClose();}
 private async read():Promise<void>{this.error='';try{await this.actor?.open();}catch(_){if(this.active)this.error='此前提交仍在处理或保护暂不可读，请稍后返回重新核对';}}
 private async review():Promise<void>{this.error='';try{await this.actor?.review(this.state.scope);}catch(_){if(this.active)this.error='请先重新读取待核对记录';}}
 private edit():void{try{this.actor?.edit(this.state.scope);}catch(_){this.error='确认已失效，请重新读取';}}
 private async confirm():Promise<void>{this.error='';try{await this.actor?.confirm(this.state.scope);}catch(_){if(this.active)this.error='确认已失效，请保留保护并重新读取';}}
 build(){
  Column({space:12}){
   Row({space:8}){Button('返回文件夹').id('first-invite-recovery-back').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.busy&&!this.state.loading).onClick(()=>this.back());Text('邀请提交保护').id('first-invite-recovery-title').fontSize(21).fontColor('#233650').layoutWeight(1)}.padding(10).width('100%').attributeModifier(this.glass)
   if(this.demo){Text('合成演示 · 只核对本地保护').id('first-invite-recovery-demo').fontSize(12).fontColor('#A46B1F').width('100%')}
   if(this.state.error||this.error){Text(this.state.error||this.error).id('first-invite-recovery-error').fontSize(13).fontColor('#A74A24').padding(12).width('100%').backgroundColor('#FFF1E5').borderRadius(16)}
   if(this.state.loading){Text('正在核对当前账号的保护记录与目录…').id('first-invite-recovery-loading').fontSize(13).fontColor('#718298')}
   Scroll(){Column({space:16}){
    if(['ready','review'].includes(this.state.status)){
     Text(this.state.title).id('first-invite-recovery-folder').fontSize(22).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
     Text(`${this.state.shared?'当前为共享文件夹':'当前尚未共享'} · 已读取 ${this.state.count} 条邀请链接`).id('first-invite-recovery-summary').fontSize(14).fontColor('#718298').width('100%')
     Column({space:8}){Text('此前请求的最终结果仍需核对').fontSize(17).fontWeight(FontWeight.Medium).fontColor('#8B612A').width('100%');Text('服务端可能仍在处理此前请求。清理只移除本地提交保护，不会撤销已有邀请，不会自动重新创建，也不能证明此前请求成功或失败。').id('first-invite-recovery-impact').fontSize(14).fontColor('#8B612A').width('100%')}.padding(16).width('100%').backgroundColor('#FFF3DE').borderRadius(18)
     if(this.state.status==='ready'){
      Text('你可以返回文件夹，只读检查当前邀请列表并继续保留保护。确认已了解上述影响后，才进入本地清理核对。').id('first-invite-recovery-preserve').fontSize(14).fontColor('#718298').width('100%')
     }else{
      Text('本次只清理当前已读取的一条本地保护记录。若你仍不确定，请返回保留保护。清理后仍需自行核对邀请列表，避免重复创建。').id('first-invite-recovery-reviewed').fontSize(16).fontColor('#233650').width('100%')
      Button('保留保护，返回核对').id('first-invite-recovery-edit').width('100%').fontColor('#187CFF').backgroundColor('#E4EFFB').enabled(!this.state.busy).onClick(()=>this.edit())
     }
    }else if(this.state.status==='empty'){
     Text('当前账号没有待核对的首次邀请保护记录').id('first-invite-recovery-empty').fontSize(17).fontColor('#2F805B').width('100%')
    }else if(this.state.status==='cleared'){
     Text('本地保护已清理').id('first-invite-recovery-cleared').fontSize(18).fontColor('#2F805B').width('100%')
     Text('没有重建或撤销任何服务端邀请。请返回文件夹，重新读取当前目录与邀请列表。').id('first-invite-recovery-result-scope').fontSize(14).fontColor('#718298').width('100%')
    }
   }.padding(18).width('100%').attributeModifier(this.glass)}.layoutWeight(1).width('100%').align(Alignment.Top)
   if(this.state.status==='ready'){Button(this.state.busy?'正在核对…':'核对清理本地保护').id('first-invite-recovery-review').height(48).width('100%').enabled(!this.state.busy).onClick(()=>this.review())}
   else if(this.state.status==='review'){Button(this.state.busy?'正在核对…':'确认仅清理本地保护').id('first-invite-recovery-confirm').height(48).width('100%').enabled(!this.state.busy).onClick(()=>this.confirm())}
   else if(!this.state.loading){Button('重新读取保护记录').id('first-invite-recovery-refresh').height(48).width('100%').enabled(!this.state.busy).onClick(()=>this.read())}
  }.width('100%').height('100%').padding(12)
 }
}
