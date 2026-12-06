import {TdClient} from './TdClient';
import {ChatFolders} from './ChatFolders';
import {FolderInviteLinks} from './FolderInviteLinks';
import type {InviteRead,InviteLink} from './FolderInviteLinks';
import {folderFixedEntries} from './FolderFixedChats';
import {validInviteName} from './FolderInviteRenaming';

export interface InviteRevokeSnapshot {scope:number;active:boolean;title:string;name:string;count:number;loading:boolean;busy:boolean;status:string;error:string;}
export function emptyInviteRevoke(scope:number=0):InviteRevokeSnapshot{return {scope,active:false,title:'',name:'',count:0,loading:false,busy:false,status:'idle',error:''};}
interface RevokePlan {source:InviteRead;at:number;revision:number;}
// A complete read after deletion may no longer contain chats unique to that link.
// Preserve the reader's order and compare every remaining identity and source.
function withoutLink(source:InviteRead,url:string):InviteRead{
 const links=source.links.filter(value=>value.url!==url),ids=Array.from(new Set(folderFixedEntries(source.folder).map(row=>row.chatId).concat(...links.map(link=>link.ids))));
 const metadata:unknown[]=JSON.parse(source.metadata),kept=source.chats.map((row,index)=>({row,identity:metadata[index]})).filter(value=>ids.includes(value.row.chatId));
 const chats=ids.map(id=>kept.find(value=>value.row.chatId===id)!.row);
 return {...source,links,chats,metadata:JSON.stringify(ids.map(id=>kept.find(value=>value.row.chatId===id)!.identity)),sources:chats.some(row=>row.protected||!row.known)?[0]:ids};
}
// This actor only deletes one exact account-created folder link. It never edits
// chats, leaves groups, deletes folders, joins links or retries an uncertain RPC.
export class FolderInviteRevocation {
 private state=emptyInviteRevoke();private reader:FolderInviteLinks;private readerScope=0;private url='';private source?:InviteRead;private plan?:RevokePlan;
 private mode:boolean;private stopped=false;private mutating=false;private revision=0;private listeners=new Set<()=>void>();private unsubscribe:()=>void;
 private client:TdClient;private allowed:()=>boolean;private now:()=>number;
 constructor(client:TdClient,folders:ChatFolders,allowed:()=>boolean,now:()=>number=Date.now){
  this.client=client;this.allowed=allowed;this.now=now;this.mode=client.synthetic;this.reader=new FolderInviteLinks(client,folders,allowed);
  this.unsubscribe=this.reader.subscribe(()=>{const next=this.reader.snapshot();if(!this.state.active)return;if(!next.active){this.close(this.state.scope);return;}if(!next.received){++this.revision;this.source=undefined;this.plan=undefined;if(!this.state.loading){this.state={...this.state,title:'',name:'',count:0,status:'stale',error:'链接或来源已变化，请返回重新读取'};this.changed();}}});
 }
 subscribe(fn:()=>void):()=>void{this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 snapshot():InviteRevokeSnapshot{return {...this.state};}
 private changed():void{if(!this.stopped)this.listeners.forEach(fn=>fn());}
 private owns(scope:number):boolean{return !this.stopped&&this.state.active&&this.state.scope===scope;}
 private guard(scope:number):void{if(this.owns(scope)&&(!this.allowed()||this.mode!==this.client.synthetic))this.close(scope);if(!this.owns(scope))throw new Error('撤销页面或授权已变化');}
 private link(source:InviteRead):InviteLink{const link=source.links.find(value=>value.url===this.url);if(!link)throw new Error('原链接已不在当前账号列表');return link;}
 private async fresh(scope:number):Promise<InviteRead>{
  this.guard(scope);const proof=await this.reader.capture(this.readerScope);this.guard(scope);
  if(proof.chats.some(row=>!row.known||row.chatKind==='secret'))throw new Error('完整来源身份无法确认');return proof;
 }
 async open(folderId:number,title:string,url:string,original:string):Promise<void>{
  if(this.stopped||this.mutating||!this.allowed()||this.mode!==this.client.synthetic||typeof url!=='string'||!/^https:\/\/t\.me\/addlist\/[A-Za-z0-9_-]{1,128}$/.test(url)||!validInviteName(original))throw new Error('当前不能撤销此链接');
  const scope=this.state.scope+1;this.source=undefined;this.plan=undefined;this.url=url;this.state={...emptyInviteRevoke(scope),active:true,loading:true};this.changed();
  try{await this.reader.open(folderId,title);this.readerScope=this.reader.snapshot().scope;this.guard(scope);const source=await this.fresh(scope),link=this.link(source);if(link.name!==original)throw new Error('原名称已变化');this.source=source;this.state={...this.state,title:source.title,name:link.name,count:link.ids.length,status:'ready'};}
  catch(_){if(this.owns(scope)){this.state.status='stale';this.state.error='账号、确切链接或完整来源无法核对，请返回刷新';}}
  finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
 }
 edit(scope:number):void{this.guard(scope);if(this.state.status==='review'&&!this.state.busy){this.plan=undefined;this.state.status='ready';this.changed();}}
 async review(scope:number):Promise<void>{
  this.guard(scope);const source=this.source,revision=this.revision;if(!source||this.state.loading||this.state.busy||this.state.status!=='ready')throw new Error('请重新读取撤销来源');this.state.busy=true;this.changed();
  try{const actual=await this.fresh(scope);this.guard(scope);this.link(actual);if(JSON.stringify(source)!==JSON.stringify(actual)||revision!==this.revision)throw new Error('完整来源已变化');this.plan={source:actual,at:this.now(),revision};this.state.status='review';}
  catch(_){if(this.owns(scope))this.fail(false);}
  finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
 }
 async confirm(scope:number):Promise<void>{
  this.guard(scope);const plan=this.plan;if(!plan||this.state.status!=='review'||this.state.loading||this.state.busy||this.mutating)throw new Error('请重新核对撤销');this.mutating=true;this.state.busy=true;this.state.error='';this.changed();let dispatched=false;
  try{
   const actual=await this.fresh(scope);this.guard(scope);if(this.plan!==plan||plan.revision!==this.revision||JSON.stringify(actual)!==JSON.stringify(plan.source)||this.now()<plan.at||this.now()-plan.at>60000)throw new Error('完整来源或确认时间已变化');
   this.link(actual);const expected=withoutLink(actual,this.url);dispatched=true;
   const receipt=await this.client.request('deleteChatFolderInviteLink',{chat_folder_id:actual.folderId,invite_link:this.url});this.guard(scope);if(receipt['@type']!=='ok')throw new Error('撤销回执无法核对');
   const reread=await this.fresh(scope);this.guard(scope);if(plan.revision!==this.revision||JSON.stringify(reread)!==JSON.stringify(expected))throw new Error('完整回读与预期不一致');this.source=undefined;this.plan=undefined;this.url='';this.state.status='accepted';
  }catch(_){if(this.owns(scope))this.fail(dispatched);}
  finally{this.mutating=false;if(this.owns(scope)){this.state.busy=false;this.changed();}}
 }
 private fail(dispatched:boolean):void{this.source=undefined;this.plan=undefined;this.url='';this.state={...this.state,title:'',name:'',count:0,status:dispatched?'unconfirmed':'stale',error:dispatched?'撤销可能已提交，完整结果未确认；返回刷新，不会自动重试。':'链接、账号、完整来源或核对时间已变化，请返回刷新'};}
 close(scope:number):void{if(scope===this.state.scope){this.state=emptyInviteRevoke(scope+1);this.url='';this.source=undefined;this.plan=undefined;this.reader.close(this.reader.snapshot().scope);this.changed();}}
 suspend():void{this.close(this.state.scope);}
 stop():void{if(!this.stopped){this.suspend();this.stopped=true;this.unsubscribe();this.reader.stop();this.listeners.clear();}}
}
