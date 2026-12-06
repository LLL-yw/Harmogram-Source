import {asObject} from './Models';
import {TdClient} from './TdClient';
import {ChatFolders} from './ChatFolders';
import type {FolderOrderingProof} from './ChatFolders';
import {renameFolderSnapshot} from './FolderRename';
import {decodeFolderInviteLinks} from './FolderInviteLinks';
import type {InviteLink} from './FolderInviteLinks';
import type {TdObject} from './Models';
import {FirstInviteSubmissionGuard} from './FirstInviteSubmissionGuard';
import type {FirstInviteSubmissionMarker} from './FirstInviteSubmissionJournal';
export interface FirstInviteRecoverySnapshot {scope:number;active:boolean;folderId:number;title:string;shared:boolean;count:number;loading:boolean;busy:boolean;status:string;error:string;}
export function emptyFirstInviteRecovery(scope:number=0):FirstInviteRecoverySnapshot{return {scope,active:false,folderId:0,title:'',shared:false,count:0,loading:false,busy:false,status:'idle',error:''};}
interface RecoveryRead {marker:FirstInviteSubmissionMarker;catalog:FolderOrderingProof;folder:TdObject;links:InviteLink[];}
interface RecoveryPlan {source:RecoveryRead;revision:number;at:number;}
const same=(a:unknown,b:unknown):boolean=>JSON.stringify(a)===JSON.stringify(b);
// Explicit local acknowledgement only. Never create/revoke a link, edit a
// folder, infer that a server operation succeeded, or automatically clear.
export class FirstInviteRecovery {
 private client:TdClient;private folders:ChatFolders;private protection:FirstInviteSubmissionGuard;private allowed:()=>boolean;private now:()=>number;
 private state=emptyFirstInviteRecovery();private source?:RecoveryRead;private plan?:RecoveryPlan;private mode:boolean;private stopped=false;private mutating=false;private revision=0;
 private listeners=new Set<()=>void>();private unsubscribe:()=>void;
 constructor(client:TdClient,folders:ChatFolders,protection:FirstInviteSubmissionGuard,allowed:()=>boolean,now:()=>number=Date.now){
  this.client=client;this.folders=folders;this.protection=protection;this.allowed=allowed;this.now=now;this.mode=client.synthetic;
  this.unsubscribe=client.subscribe(update=>{
   if(update['@type']==='updateAuthorizationState'&&asObject(update.authorization_state)['@type']!=='authorizationStateReady'){this.suspend();return;}
   if(this.state.active&&update['@type']==='updateChatFolders'){++this.revision;this.source=undefined;this.plan=undefined;this.fail('文件夹目录已变化，请返回重新读取');this.changed();}
  });
 }
 subscribe(fn:()=>void):()=>void{this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 snapshot():FirstInviteRecoverySnapshot{return {...this.state};}
 private changed():void{if(!this.stopped)this.listeners.forEach(fn=>fn());}
 private owns(scope:number):boolean{return !this.stopped&&this.state.active&&scope===this.state.scope;}
 private guard(scope:number):void{if(this.owns(scope)&&(!this.allowed()||this.mode!==this.client.synthetic))this.suspend();if(!this.owns(scope))throw new Error('本地保护核对页面或账号状态已变化');}
 private clock():number{const n=this.now();if(!Number.isSafeInteger(n)||n<0)throw new Error('确认时间无法核对');return n;}
 private async fresh(scope:number):Promise<RecoveryRead>{
  this.guard(scope);const revision=this.revision,marker=await this.protection.capturePending();this.guard(scope);
  const catalog=this.folders.orderingCatalog(marker.userId);if(!catalog.folders.some(info=>info.id===marker.folderId))throw new Error('待核对文件夹不在当前账号目录');
  const folder=renameFolderSnapshot(await this.client.request('getChatFolder',{chat_folder_id:marker.folderId}));this.guard(scope);
  const title=asObject(asObject(folder.name).text).text,info=catalog.folders.find(row=>row.id===marker.folderId)!;
  if(info.name!==title||info.shared!==folder.is_shareable||info.color!==folder.color_id)throw new Error('待核对目录元数据不一致');
  const links=decodeFolderInviteLinks(await this.client.request('getChatFolderInviteLinks',{chat_folder_id:marker.folderId}));this.guard(scope);
  const again=renameFolderSnapshot(await this.client.request('getChatFolder',{chat_folder_id:marker.folderId}));this.guard(scope);
  const linksAgain=decodeFolderInviteLinks(await this.client.request('getChatFolderInviteLinks',{chat_folder_id:marker.folderId}));this.guard(scope);
  const markerAgain=await this.protection.capturePending();this.guard(scope);
  if(revision!==this.revision||!same(marker,markerAgain)||!same(catalog,this.folders.orderingCatalog(marker.userId))||!same(folder,again)||!same(links,linksAgain))throw new Error('读取期间本地标记或文件夹/链接变化');
  return {marker,catalog,folder,links};
 }
 async open():Promise<void>{
  if(this.stopped||this.mutating||!this.allowed()||this.mode!==this.client.synthetic)throw new Error('当前不能核对首次邀请提交保护');
  const scope=this.state.scope+1;this.source=undefined;this.plan=undefined;this.state={...emptyFirstInviteRecovery(scope),active:true,loading:true};this.changed();
  try{
   await this.protection.refresh();this.guard(scope);const protection=this.protection.snapshot();
   if(protection.status==='ready'){this.state.status='empty';return;}
   if(protection.status!=='pending')throw new Error('本地保护记录尚不能读取');
   const source=await this.fresh(scope);this.guard(scope);this.source=source;this.state={...this.state,folderId:source.marker.folderId,title:String(asObject(asObject(source.folder.name).text).text),shared:source.folder.is_shareable===true,count:source.links.length,status:'ready'};
  }catch(_){if(this.owns(scope))this.fail('本地标记、原账号或完整目录尚无法核对，请保留保护并返回刷新');}
  finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
 }
 async review(scope:number):Promise<void>{
  this.guard(scope);const source=this.source,revision=this.revision;
  if(!source||this.state.status!=='ready'||this.state.loading||this.state.busy)throw new Error('请先读取待核对记录');
  this.state.busy=true;this.changed();
  try{const actual=await this.fresh(scope);this.guard(scope);if(revision!==this.revision||!same(source,actual))throw new Error('核对来源已变化');this.plan={source:actual,revision,at:this.clock()};this.state.status='review';}
  catch(_){if(this.owns(scope))this.fail('标记或完整目录已变化，请返回重新读取；未清理保护');}
  finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
 }
 edit(scope:number):void{this.guard(scope);if(!this.state.busy&&this.state.status==='review'){this.plan=undefined;this.state.status='ready';this.changed();}}
 async confirm(scope:number):Promise<void>{
  this.guard(scope);const plan=this.plan;if(!plan||this.state.status!=='review'||this.state.loading||this.state.busy||this.mutating)throw new Error('请独立核对清理本地保护');
  this.mutating=true;this.state.busy=true;this.changed();let clearing=false;
  try{
   const actual=await this.fresh(scope);this.guard(scope);const now=this.clock();
   if(this.plan!==plan||plan.revision!==this.revision||!same(plan.source,actual)||now<plan.at||now-plan.at>60000)throw new Error('本地清理确认已变化或过期');
   clearing=true;await this.protection.acknowledgePending(plan.source.marker);this.guard(scope);
   this.source=undefined;this.plan=undefined;this.state.status='cleared';this.state.title='';this.state.count=0;this.state.folderId=0;this.state.shared=false;
  }catch(_){if(this.owns(scope))this.fail(clearing?'本地清理结果尚未确认，请重新读取；不会重建或撤销服务端邀请':'标记或目录已变化，未清理本地保护，请重新读取');}
  finally{this.mutating=false;if(this.owns(scope)){this.state.busy=false;this.changed();}}
 }
 private fail(error:string):void{this.source=undefined;this.plan=undefined;this.state={...emptyFirstInviteRecovery(this.state.scope),active:true,loading:this.state.loading,busy:this.state.busy,status:'stale',error};}
 close(scope:number):void{if(scope===this.state.scope){this.state=emptyFirstInviteRecovery(scope+1);this.source=undefined;this.plan=undefined;this.changed();}}
 suspend():void{this.close(this.state.scope);}
 stop():void{if(!this.stopped){this.suspend();this.stopped=true;this.unsubscribe();this.listeners.clear();}}
}
