import {TdClient} from './TdClient';
import {ChatFolders} from './ChatFolders';
import {FolderInviteLinks,decodeFolderInviteLinks} from './FolderInviteLinks';
import type {InviteRead,InviteLink} from './FolderInviteLinks';
export interface InviteRenameSnapshot {scope:number;active:boolean;title:string;original:string;name:string;reviewed:string;count:number;loading:boolean;busy:boolean;status:string;error:string;}
export function emptyInviteRename(scope:number=0):InviteRenameSnapshot{return {scope,active:false,title:'',original:'',name:'',reviewed:'',count:0,loading:false,busy:false,status:'idle',error:''};}
export function validInviteName(value:string):boolean{return typeof value==='string'&&Array.from(value).length<=32&&!/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value);}
interface RenamePlan {source:InviteRead;name:string;at:number;revision:number;}
// A name-only operation. Never add/remove/reorder linked chats: even a basic
// group could be upgraded by editChatFolderInviteLink, so only proven existing
// supergroups/channels that are still suitable for this account are allowed.
export class FolderInviteRenaming {
 private state=emptyInviteRename();private reader:FolderInviteLinks;private readerScope=0;private url='';private source?:InviteRead;private plan?:RenamePlan;
 private mode:boolean;private stopped=false;private mutating=false;private revision=0;private listeners=new Set<()=>void>();private unsubscribe:()=>void;
 private client:TdClient;private allowed:()=>boolean;private now:()=>number;
 constructor(client:TdClient,folders:ChatFolders,allowed:()=>boolean,now:()=>number=Date.now){
  this.client=client;this.allowed=allowed;this.now=now;this.mode=client.synthetic;this.reader=new FolderInviteLinks(client,folders,allowed);
  this.unsubscribe=this.reader.subscribe(()=>{const next=this.reader.snapshot();if(!this.state.active)return;if(!next.active){this.close(this.state.scope);return;}if(!next.received){++this.revision;this.source=undefined;this.plan=undefined;if(!this.state.loading){this.state={...this.state,title:'',original:'',name:'',reviewed:'',status:'stale',error:'链接或来源已变化，请返回重新读取'};this.changed();}}});
 }
 subscribe(fn:()=>void):()=>void{this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 snapshot():InviteRenameSnapshot{return {...this.state};}
 private changed():void{if(!this.stopped)this.listeners.forEach(fn=>fn());}
 private owns(scope:number):boolean{return !this.stopped&&this.state.active&&this.state.scope===scope;}
 private guard(scope:number):void{if(this.owns(scope)&&(!this.allowed()||this.mode!==this.client.synthetic))this.close(scope);if(!this.owns(scope))throw new Error('名称页面或授权已变化');}
 private link(source:InviteRead):InviteLink{const link=source.links.find(value=>value.url===this.url);if(!link)throw new Error('原链接已不在当前账号列表');return link;}
 private async fresh(scope:number):Promise<InviteRead>{
  this.guard(scope);const proof=await this.reader.capture(this.readerScope);this.guard(scope);const link=this.link(proof);
  if(proof.chats.some(row=>!row.known||row.chatKind==='secret')||link.ids.some(id=>!proof.chats.some(row=>row.chatId===id&&['supergroup','channel'].includes(row.chatKind))))throw new Error('链接会话身份无法确认，普通群升级不在改名范围');
  const suitable=await this.client.request('getChatsForChatFolderInviteLink',{chat_folder_id:proof.folderId});this.guard(scope);const ids=suitable.chat_ids;
  if(suitable['@type']!=='chats'||!Array.isArray(ids)||ids.length>500||suitable.total_count!==ids.length||ids.some(id=>typeof id!=='number'||!Number.isSafeInteger(id)||id===0)||new Set(ids).size!==ids.length||link.ids.some(id=>!ids.includes(id)))throw new Error('当前账号的邀请权限无法核对');
  // Bind permissions to a final complete read; no partial names/URLs escape.
  const again=await this.reader.capture(this.readerScope);this.guard(scope);if(JSON.stringify(proof)!==JSON.stringify(again))throw new Error('核对期间完整来源变化');return again;
 }
 async open(folderId:number,title:string,url:string,original:string):Promise<void>{
  if(this.stopped||this.mutating||!this.allowed()||this.mode!==this.client.synthetic||typeof url!=='string'||!/^https:\/\/t\.me\/addlist\/[A-Za-z0-9_-]{1,128}$/.test(url)||!validInviteName(original))throw new Error('当前不能编辑此链接名称');
  const scope=this.state.scope+1;this.source=undefined;this.plan=undefined;this.url=url;this.state={...emptyInviteRename(scope),active:true,loading:true};this.changed();
  try{await this.reader.open(folderId,title);this.readerScope=this.reader.snapshot().scope;this.guard(scope);const source=await this.fresh(scope);this.guard(scope);const link=this.link(source);if(link.name!==original)throw new Error('原名称已变化');this.source=source;this.state={...this.state,title:source.title,original:link.name,name:link.name,count:link.ids.length,status:'editing'};}
  catch(_){if(this.owns(scope)){this.state.status='stale';this.state.error='账号、链接、完整来源或邀请权限无法核对，请返回刷新';}}
  finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
 }
 setName(scope:number,value:string):void{this.guard(scope);if(this.state.loading||this.state.busy||!['editing','review'].includes(this.state.status)||typeof value!=='string'||value.length>128||value===this.state.name)return;this.state.name=value;this.state.reviewed='';this.state.status='editing';this.plan=undefined;this.state.error='';this.changed();}
 edit(scope:number):void{this.guard(scope);if(this.state.status==='review'&&!this.state.busy){this.plan=undefined;this.state.reviewed='';this.state.status='editing';this.changed();}}
 async review(scope:number):Promise<void>{
  this.guard(scope);const source=this.source,name=this.state.name,revision=this.revision;if(!source||this.state.loading||this.state.busy||this.state.status!=='editing'||!validInviteName(name)||name===this.state.original)throw new Error('请输入不同的0至32字名称，清空表示移除名称');this.state.busy=true;this.changed();
  try{const actual=await this.fresh(scope);this.guard(scope);if(JSON.stringify(source)!==JSON.stringify(actual)||revision!==this.revision)throw new Error('链接来源已变化');this.plan={source:actual,name,at:this.now(),revision};this.state.reviewed=name;this.state.status='review';}
  catch(_){if(this.owns(scope)){this.source=undefined;this.plan=undefined;this.state.status='stale';this.state.name='';this.state.original='';this.state.error='完整来源或邀请权限已变化，请返回刷新';}}
  finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
 }
 async confirm(scope:number):Promise<void>{
  this.guard(scope);const plan=this.plan;if(!plan||this.state.status!=='review'||this.state.loading||this.state.busy||this.mutating)throw new Error('请重新核对名称');this.mutating=true;this.state.busy=true;this.state.error='';this.changed();let dispatched=false;
  try{
   const actual=await this.fresh(scope);this.guard(scope);if(this.plan!==plan||plan.revision!==this.revision||JSON.stringify(actual)!==JSON.stringify(plan.source)||this.now()<plan.at||this.now()-plan.at>60000)throw new Error('完整来源或确认时间已变化');
   const link=this.link(actual),expected={...actual,links:actual.links.map(value=>({...value,ids:value.ids.slice(),name:value.url===this.url?plan.name:value.name}))};
   dispatched=true;const raw=await this.client.request('editChatFolderInviteLink',{chat_folder_id:actual.folderId,invite_link:this.url,name:plan.name,chat_ids:link.ids.slice()});this.guard(scope);
   const receipt=decodeFolderInviteLinks({'@type':'chatFolderInviteLinks',invite_links:[raw]})[0];if(JSON.stringify(receipt)!==JSON.stringify({...link,name:plan.name}))throw new Error('名称回执无法核对');
   const reread=await this.fresh(scope);this.guard(scope);if(plan.revision!==this.revision||JSON.stringify(reread)!==JSON.stringify(expected))throw new Error('完整回读与预期不一致');this.source=undefined;this.plan=undefined;this.state.status='accepted';
  }catch(_){if(this.owns(scope)){this.source=undefined;this.plan=undefined;this.state={...this.state,original:'',name:'',reviewed:'',status:dispatched?'unconfirmed':'stale',error:dispatched?'名称可能已提交，完整结果未确认；返回刷新，不会自动重试。':'链接、权限、来源或核对时间已变化，请返回刷新'};}}
  finally{this.mutating=false;if(this.owns(scope)){this.state.busy=false;this.changed();}}
 }
 close(scope:number):void{if(scope===this.state.scope){this.state=emptyInviteRename(scope+1);this.url='';this.source=undefined;this.plan=undefined;this.reader.close(this.reader.snapshot().scope);this.changed();}}
 suspend():void{this.close(this.state.scope);}
 stop():void{if(!this.stopped){this.suspend();this.stopped=true;this.unsubscribe();this.reader.stop();this.listeners.clear();}}
}
