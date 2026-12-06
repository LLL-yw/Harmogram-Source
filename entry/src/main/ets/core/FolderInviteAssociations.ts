import {TdClient} from './TdClient';
import {ChatFolders} from './ChatFolders';
import {FolderInviteLinks,decodeFolderInviteLinks} from './FolderInviteLinks';
import type {InviteRead,InviteLink} from './FolderInviteLinks';
import {folderFixedEntries} from './FolderFixedChats';
import {fixedSharedInviteFolder,inviteOptionLimit} from './FolderInvitePolicy';
import {validInviteName} from './FolderInviteRenaming';
export interface InviteAssociationRow {scope:number;chatId:number;title:string;eligible:boolean;selected:boolean;original:boolean;reason:string;}
export interface InviteAssociationSnapshot {scope:number;active:boolean;title:string;name:string;rows:InviteAssociationRow[];originalCount:number;count:number;added:number;removed:number;limit:number;canReview:boolean;loading:boolean;busy:boolean;status:string;error:string;}
export function emptyInviteAssociations(scope:number=0):InviteAssociationSnapshot{return {scope,active:false,title:'',name:'',rows:[],originalCount:0,count:0,added:0,removed:0,limit:0,canReview:false,loading:false,busy:false,status:'idle',error:''};}
interface AssociationRead {source:InviteRead;suitable:number[];limit:number;}
interface AssociationPlan {proof:AssociationRead;ids:number[];at:number;revision:number;}
function replacing(source:InviteRead,url:string,ids:number[]):InviteRead{
 const links=source.links.map(link=>link.url===url?{...link,ids:ids.slice()}:link),ordered=Array.from(new Set(folderFixedEntries(source.folder).map(row=>row.chatId).concat(...links.map(link=>link.ids)))),metadata:unknown[]=JSON.parse(source.metadata);
 const indices=ordered.map(id=>source.chats.findIndex(row=>row.chatId===id));if(indices.some(index=>index<0))throw new Error('关联来源尚未完整核对');
 const chats=indices.map(index=>source.chats[index]);return {...source,links,chats,metadata:JSON.stringify(indices.map(index=>metadata[index])),sources:chats.some(row=>row.protected||!row.known)?[0]:ordered};
}
export class FolderInviteAssociations {
 private state=emptyInviteAssociations();private reader:FolderInviteLinks;private readerScope=0;private url='';private proof?:AssociationRead;private plan?:AssociationPlan;
 private mode:boolean;private stopped=false;private mutating=false;private revision=0;private uncertain=new Set<string>();private listeners=new Set<()=>void>();private unsubscribe:()=>void;
 private client:TdClient;private allowed:()=>boolean;private now:()=>number;
 constructor(client:TdClient,folders:ChatFolders,allowed:()=>boolean,now:()=>number=Date.now){
  this.client=client;this.allowed=allowed;this.now=now;this.mode=client.synthetic;this.reader=new FolderInviteLinks(client,folders,allowed);
  this.unsubscribe=this.reader.subscribe(()=>{const next=this.reader.snapshot();if(!this.state.active)return;if(!next.active){this.close(this.state.scope);return;}if(!next.received){++this.revision;this.proof=undefined;this.plan=undefined;if(!this.state.loading){this.state={...emptyInviteAssociations(this.state.scope),active:true,busy:this.state.busy,status:'stale',error:'链接或完整来源已变化，请返回刷新'};this.changed();}}});
 }
 subscribe(fn:()=>void):()=>void{this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 snapshot():InviteAssociationSnapshot{return {...this.state,rows:this.state.rows.map(row=>({...row}))};}
 private changed():void{if(!this.stopped)this.listeners.forEach(fn=>fn());}
 private owns(scope:number):boolean{return !this.stopped&&this.state.active&&this.state.scope===scope;}
 private guard(scope:number):void{if(this.owns(scope)&&(!this.allowed()||this.mode!==this.client.synthetic))this.close(scope);if(!this.owns(scope))throw new Error('关联会话页面或授权已变化');}
 private link(proof:AssociationRead):InviteLink{const link=proof.source.links.find(value=>value.url===this.url);if(!link)throw new Error('原链接已不在当前账号列表');return link;}
 private key(proof:AssociationRead):string{return `${proof.source.owner}:${proof.source.folderId}:${this.url}`;}
 private async fresh(scope:number):Promise<AssociationRead>{
  this.guard(scope);const source=await this.reader.capture(this.readerScope);this.guard(scope);
  if(!fixedSharedInviteFolder(source.folder)||source.chats.some(row=>!row.known||row.chatKind==='secret'))throw new Error('固定共享配置和完整来源无法确认');
  const suitable=await this.client.request('getChatsForChatFolderInviteLink',{chat_folder_id:source.folderId});this.guard(scope);const ids=suitable.chat_ids,configured=(source.folder.pinned_chat_ids as number[]).concat(source.folder.included_chat_ids as number[]);
  if(suitable['@type']!=='chats'||!Array.isArray(ids)||ids.length>500||suitable.total_count!==ids.length||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='number'||!Number.isSafeInteger(id)||id===0||!configured.includes(id)||!source.chats.some(row=>row.chatId===id&&['group','supergroup','channel'].includes(row.chatKind))))throw new Error('关联会话邀请权限无法核对');
  const limit=inviteOptionLimit(await this.client.request('getOption',{name:'chat_folder_chosen_chat_count_max'}),1000);this.guard(scope);const again=await this.reader.capture(this.readerScope);this.guard(scope);if(JSON.stringify(source)!==JSON.stringify(again))throw new Error('完整来源读取期间变化');return {source,suitable:ids.slice() as number[],limit};
 }
 private updateSelection():void{
  const selected=this.state.rows.filter(row=>row.selected);this.state.count=selected.length;this.state.added=selected.filter(row=>!row.original).length;this.state.removed=this.state.rows.filter(row=>row.original&&!row.selected).length;
  this.state.canReview=selected.length>0&&selected.length<=Math.min(this.state.limit,500)&&selected.every(row=>row.eligible)&&(this.state.added>0||this.state.removed>0);
 }
 async open(folderId:number,title:string,url:string,original:string):Promise<void>{
  if(this.stopped||this.mutating||!this.allowed()||this.mode!==this.client.synthetic||typeof url!=='string'||!/^https:\/\/t\.me\/addlist\/[A-Za-z0-9_-]{1,128}$/.test(url)||!validInviteName(original))throw new Error('当前不能调整关联会话');
  const scope=this.state.scope+1;this.proof=undefined;this.plan=undefined;this.url=url;this.state={...emptyInviteAssociations(scope),active:true,loading:true};this.changed();
  try{await this.reader.open(folderId,title);this.readerScope=this.reader.snapshot().scope;this.guard(scope);const proof=await this.fresh(scope),link=this.link(proof);if(link.name!==original)throw new Error('原名称已变化');if(this.uncertain.has(this.key(proof))){this.fail(true);return;}
   this.proof=proof;const ordered=Array.from(new Set(link.ids.concat(proof.suitable))),rows=ordered.map(id=>{const row=proof.source.chats.find(value=>value.chatId===id)!;const eligible=proof.suitable.includes(id)&&['supergroup','channel'].includes(row.chatKind);return {scope,chatId:id,title:row.title,eligible,selected:link.ids.includes(id),original:link.ids.includes(id),reason:row.chatKind==='group'?'普通群需升级，请移除后核对':!eligible?'邀请权限不足，仅可移除':row.chatKind==='channel'?'频道':'超级群'};});
   this.state={...this.state,title:proof.source.title,name:link.name,rows,originalCount:link.ids.length,limit:proof.limit,status:'editing'};this.updateSelection();
  }catch(_){if(this.owns(scope))this.fail(false);}
  finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
 }
 toggle(scope:number,id:number):void{
  this.guard(scope);if(this.state.loading||this.state.busy||!['editing','review'].includes(this.state.status))return;const row=this.state.rows.find(value=>value.chatId===id);if(!row||!row.selected&&!row.eligible)throw new Error('此会话不可加入关联');if(!row.selected&&this.state.count>=Math.min(this.state.limit,500))throw new Error('达到关联会话数量限制');
  row.selected=!row.selected;this.plan=undefined;this.state.status='editing';this.state.error='';this.updateSelection();this.changed();
 }
 edit(scope:number):void{this.guard(scope);if(!this.state.busy&&this.state.status==='review'){this.plan=undefined;this.state.status='editing';this.changed();}}
 async review(scope:number):Promise<void>{
  this.guard(scope);const proof=this.proof,revision=this.revision,ids=this.state.rows.filter(row=>row.selected).map(row=>row.chatId);if(!proof||this.state.status!=='editing'||this.state.loading||this.state.busy||!this.state.canReview||this.uncertain.has(this.key(proof)))throw new Error('请选择不同且可直接共享的非空名单');this.state.busy=true;this.changed();
  try{const actual=await this.fresh(scope);this.guard(scope);if(JSON.stringify(actual)!==JSON.stringify(proof)||revision!==this.revision)throw new Error('完整来源或权限已变化');this.link(actual);this.plan={proof:actual,ids:ids.slice(),at:this.now(),revision};this.state.status='review';}
  catch(_){if(this.owns(scope))this.fail(false);}
  finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
 }
 async confirm(scope:number):Promise<void>{
  this.guard(scope);const plan=this.plan;if(!plan||this.state.status!=='review'||this.state.loading||this.state.busy||this.mutating)throw new Error('请重新核对关联调整');this.mutating=true;this.state.busy=true;this.state.error='';this.changed();let dispatched=false;
  try{const actual=await this.fresh(scope);this.guard(scope);if(this.plan!==plan||plan.revision!==this.revision||JSON.stringify(actual)!==JSON.stringify(plan.proof)||this.now()<plan.at||this.now()-plan.at>60000||this.uncertain.has(this.key(actual)))throw new Error('完整来源、权限或确认时间变化');
   const link=this.link(actual),expected={...actual,source:replacing(actual.source,this.url,plan.ids)};this.uncertain.add(this.key(actual));dispatched=true;
   const raw=await this.client.request('editChatFolderInviteLink',{chat_folder_id:actual.source.folderId,invite_link:this.url,name:link.name,chat_ids:plan.ids.slice()});this.guard(scope);const receipt=decodeFolderInviteLinks({'@type':'chatFolderInviteLinks',invite_links:[raw]})[0];if(JSON.stringify(receipt)!==JSON.stringify({...link,ids:plan.ids.slice()}))throw new Error('关联调整回执无法确认');
   const reread=await this.fresh(scope);this.guard(scope);if(plan.revision!==this.revision||JSON.stringify(reread)!==JSON.stringify(expected))throw new Error('完整回读与预期不一致');this.uncertain.delete(this.key(actual));this.proof=undefined;this.plan=undefined;this.url='';this.state.status='accepted';
  }catch(_){if(this.owns(scope))this.fail(dispatched);}
  finally{this.mutating=false;if(this.owns(scope)){this.state.busy=false;this.changed();}}
 }
 private fail(dispatched:boolean):void{this.proof=undefined;this.plan=undefined;this.state={...emptyInviteAssociations(this.state.scope),active:true,loading:this.state.loading,busy:this.state.busy,status:dispatched?'unconfirmed':'stale',error:dispatched?'关联调整结果未确认，请返回刷新。本次连接不会再次调整此链接。':'确切链接、账号、完整来源、邀请权限或确认时间已变化，请返回刷新'};}
 close(scope:number):void{if(scope===this.state.scope){this.state=emptyInviteAssociations(scope+1);this.proof=undefined;this.plan=undefined;this.url='';this.reader.close(this.reader.snapshot().scope);this.changed();}}
 suspend():void{this.close(this.state.scope);}
 stop():void{if(!this.stopped){this.suspend();this.stopped=true;this.unsubscribe();this.reader.stop();this.listeners.clear();}}
}
