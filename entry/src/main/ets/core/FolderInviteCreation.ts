import {TdClient} from './TdClient';
import {ChatFolders} from './ChatFolders';
import {FolderInviteLinks,decodeFolderInviteLinks} from './FolderInviteLinks';
import type {InviteRead} from './FolderInviteLinks';
import {fixedSharedInviteFolder,inviteOptionLimit} from './FolderInvitePolicy';
import {validInviteName} from './FolderInviteRenaming';
export interface InviteCreateRow {scope:number;chatId:number;title:string;eligible:boolean;selected:boolean;reason:string;}
export interface InviteCreateSnapshot {scope:number;active:boolean;title:string;name:string;rows:InviteCreateRow[];count:number;existing:number;limit:number;chosenLimit:number;loading:boolean;busy:boolean;status:string;error:string;}
export function emptyInviteCreate(scope:number=0):InviteCreateSnapshot{return {scope,active:false,title:'',name:'',rows:[],count:0,existing:0,limit:0,chosenLimit:0,loading:false,busy:false,status:'idle',error:''};}
interface CreateRead {source:InviteRead;suitable:number[];limit:number;chosenLimit:number;}
interface CreatePlan {proof:CreateRead;ids:number[];name:string;at:number;revision:number;}
export class FolderInviteCreation {
 private state=emptyInviteCreate();private reader:FolderInviteLinks;private readerScope=0;private proof?:CreateRead;private plan?:CreatePlan;
 private mode:boolean;private stopped=false;private mutating=false;private revision=0;private uncertain=new Set<string>();private listeners=new Set<()=>void>();private unsubscribe:()=>void;
 private client:TdClient;private allowed:()=>boolean;private now:()=>number;
 constructor(client:TdClient,folders:ChatFolders,allowed:()=>boolean,now:()=>number=Date.now){
  this.client=client;this.allowed=allowed;this.now=now;this.mode=client.synthetic;this.reader=new FolderInviteLinks(client,folders,allowed);
  this.unsubscribe=this.reader.subscribe(()=>{const next=this.reader.snapshot();if(!this.state.active)return;if(!next.active){this.close(this.state.scope);return;}if(!next.received){++this.revision;this.proof=undefined;this.plan=undefined;if(!this.state.loading){this.state={...emptyInviteCreate(this.state.scope),active:true,busy:this.state.busy,status:'stale',error:'文件夹、链接或来源已变化，请返回刷新'};this.changed();}}});
 }
 subscribe(fn:()=>void):()=>void{this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 snapshot():InviteCreateSnapshot{return {...this.state,rows:this.state.rows.map(row=>({...row}))};}
 private changed():void{if(!this.stopped)this.listeners.forEach(fn=>fn());}
 private owns(scope:number):boolean{return !this.stopped&&this.state.active&&this.state.scope===scope;}
 private guard(scope:number):void{if(this.owns(scope)&&(!this.allowed()||this.mode!==this.client.synthetic))this.close(scope);if(!this.owns(scope))throw new Error('创建页面或授权已变化');}
 private key(proof:CreateRead):string{return `${proof.source.owner}:${proof.source.folderId}`;}
 private async fresh(scope:number):Promise<CreateRead>{
  this.guard(scope);const source=await this.reader.capture(this.readerScope);this.guard(scope);
  if(!fixedSharedInviteFolder(source.folder)||source.chats.some(row=>!row.known||row.chatKind==='secret'))throw new Error('仅支持完整核对的固定共享文件夹');
  const suitable=await this.client.request('getChatsForChatFolderInviteLink',{chat_folder_id:source.folderId});this.guard(scope);const ids=suitable.chat_ids,configured=(source.folder.pinned_chat_ids as number[]).concat(source.folder.included_chat_ids as number[]);
  if(suitable['@type']!=='chats'||!Array.isArray(ids)||ids.length>500||suitable.total_count!==ids.length||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='number'||!Number.isSafeInteger(id)||id===0||!configured.includes(id)||!source.chats.some(row=>row.chatId===id&&['group','supergroup','channel'].includes(row.chatKind))))throw new Error('适用会话列表无法确认');
  const limit=inviteOptionLimit(await this.client.request('getOption',{name:'chat_folder_invite_link_count_max'}),100);this.guard(scope);
  const chosenLimit=inviteOptionLimit(await this.client.request('getOption',{name:'chat_folder_chosen_chat_count_max'}),1000);this.guard(scope);
  const again=await this.reader.capture(this.readerScope);this.guard(scope);if(JSON.stringify(source)!==JSON.stringify(again))throw new Error('完整来源在读取期间变化');
  return {source,suitable:ids.slice() as number[],limit,chosenLimit};
 }
 private rows(proof:CreateRead):InviteCreateRow[]{return proof.suitable.map(id=>{const row=proof.source.chats.find(value=>value.chatId===id)!;return {scope:this.state.scope,chatId:id,title:row.title,eligible:row.chatKind!=='group',selected:false,reason:row.chatKind==='group'?'普通群需升级，本次不创建':row.chatKind==='channel'?'频道':'超级群'};});}
 async open(folderId:number,title:string):Promise<void>{
  if(this.stopped||this.mutating||!this.allowed()||this.mode!==this.client.synthetic)throw new Error('当前不能创建邀请链接');
  const scope=this.state.scope+1;this.proof=undefined;this.plan=undefined;this.state={...emptyInviteCreate(scope),active:true,loading:true};this.changed();
  try{await this.reader.open(folderId,title);this.readerScope=this.reader.snapshot().scope;this.guard(scope);const proof=await this.fresh(scope);if(this.uncertain.has(this.key(proof))){this.fail(true);return;}this.proof=proof;this.state={...this.state,title:proof.source.title,rows:this.rows(proof),existing:proof.source.links.length,limit:proof.limit,chosenLimit:proof.chosenLimit,status:'editing'};}
  catch(_){if(this.owns(scope))this.fail(false);}
  finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
 }
 private editable(scope:number):boolean{this.guard(scope);return !this.state.loading&&!this.state.busy&&['editing','review'].includes(this.state.status);}
 setName(scope:number,value:string):void{if(!this.editable(scope)||typeof value!=='string'||value.length>128||value===this.state.name)return;this.state.name=value;this.plan=undefined;this.state.status='editing';this.state.error='';this.changed();}
 toggle(scope:number,id:number):void{
  if(!this.editable(scope))return;const row=this.state.rows.find(value=>value.chatId===id);if(!row||!row.eligible)throw new Error('请选择已核对的超级群或频道');
  if(!row.selected&&this.state.count>=Math.min(this.state.chosenLimit,500))throw new Error('已达到本次关联数量限制');row.selected=!row.selected;this.state.count=this.state.rows.filter(value=>value.selected).length;this.plan=undefined;this.state.status='editing';this.state.error='';this.changed();
 }
 edit(scope:number):void{this.guard(scope);if(!this.state.busy&&this.state.status==='review'){this.plan=undefined;this.state.status='editing';this.changed();}}
 async review(scope:number):Promise<void>{
  this.guard(scope);const proof=this.proof,revision=this.revision,ids=this.state.rows.filter(row=>row.selected).map(row=>row.chatId),name=this.state.name;
  if(!proof||this.state.loading||this.state.busy||this.state.status!=='editing'||!validInviteName(name)||!ids.length||ids.length>proof.chosenLimit||proof.source.links.length>=proof.limit||this.uncertain.has(this.key(proof)))throw new Error('请核对名称、会话和剩余数量');this.state.busy=true;this.changed();
  try{const actual=await this.fresh(scope);this.guard(scope);if(JSON.stringify(actual)!==JSON.stringify(proof)||revision!==this.revision||ids.some(id=>!actual.suitable.includes(id)||!actual.source.chats.some(row=>row.chatId===id&&['supergroup','channel'].includes(row.chatKind))))throw new Error('完整来源或邀请权限变化');this.plan={proof:actual,ids:ids.slice(),name,at:this.now(),revision};this.state.status='review';}
  catch(_){if(this.owns(scope))this.fail(false);}
  finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
 }
 async confirm(scope:number):Promise<void>{
  this.guard(scope);const plan=this.plan;if(!plan||this.state.status!=='review'||this.state.loading||this.state.busy||this.mutating)throw new Error('请重新核对创建');this.mutating=true;this.state.busy=true;this.state.error='';this.changed();let dispatched=false;
  try{
   const actual=await this.fresh(scope);this.guard(scope);if(this.plan!==plan||plan.revision!==this.revision||JSON.stringify(actual)!==JSON.stringify(plan.proof)||this.now()<plan.at||this.now()-plan.at>60000||this.uncertain.has(this.key(actual)))throw new Error('来源、权限、数量或确认时间变化');
   this.uncertain.add(this.key(actual));dispatched=true;const raw=await this.client.request('createChatFolderInviteLink',{chat_folder_id:actual.source.folderId,name:plan.name,chat_ids:plan.ids.slice()});this.guard(scope);
   const receipt=decodeFolderInviteLinks({'@type':'chatFolderInviteLinks',invite_links:[raw]})[0];if(receipt.name!==plan.name||JSON.stringify(receipt.ids)!==JSON.stringify(plan.ids)||actual.source.links.some(link=>link.url===receipt.url))throw new Error('新链接回执无法确认');
   const reread=await this.fresh(scope);this.guard(scope);const remaining={...reread,source:{...reread.source,links:reread.source.links.filter(link=>link.url!==receipt.url)}};
   if(plan.revision!==this.revision||reread.source.links.length!==actual.source.links.length+1||JSON.stringify(reread.source.links.find(link=>link.url===receipt.url))!==JSON.stringify(receipt)||JSON.stringify(remaining)!==JSON.stringify(actual))throw new Error('完整回读与预期不一致');
   this.uncertain.delete(this.key(actual));this.proof=undefined;this.plan=undefined;this.state.status='accepted';
  }catch(_){if(this.owns(scope))this.fail(dispatched);}
  finally{this.mutating=false;if(this.owns(scope)){this.state.busy=false;this.changed();}}
 }
 private fail(dispatched:boolean):void{this.proof=undefined;this.plan=undefined;this.state={...emptyInviteCreate(this.state.scope),active:true,loading:this.state.loading,busy:this.state.busy,status:dispatched?'unconfirmed':'stale',error:dispatched?'此前创建结果未确认，请返回检查链接列表。本次连接不会再次创建此文件夹链接。':'账号、固定共享配置、完整来源、权限或数量无法核对，请返回刷新'};}
 close(scope:number):void{if(scope===this.state.scope){this.state=emptyInviteCreate(scope+1);this.proof=undefined;this.plan=undefined;this.reader.close(this.reader.snapshot().scope);this.changed();}}
 suspend():void{this.close(this.state.scope);}
 stop():void{if(!this.stopped){this.suspend();this.stopped=true;this.unsubscribe();this.reader.stop();this.listeners.clear();}}
}
