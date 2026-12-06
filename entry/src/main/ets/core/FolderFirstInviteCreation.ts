import {FirstInviteSubmissionGuard} from './FirstInviteSubmissionGuard';
import type {FirstInviteSubmissionMarker} from './FirstInviteSubmissionJournal';
import {asObject} from './Models';
import type {TdObject} from './Models';
import {TdClient} from './TdClient';
import {ChatFolders} from './ChatFolders';
import {decodeFolderInviteLinks} from './FolderInviteLinks';
import {inviteOptionLimit} from './FolderInviteLimits';
import {validInviteName} from './FolderInviteRenaming';
import {firstInviteFolder,describeFirstInvite,planFirstInvite,recheckFirstInvite,proveFirstInvite} from './FolderFirstInviteProof';
import type {FirstInviteSource,FirstInvitePlan} from './FolderFirstInviteProof';

export interface FirstInviteRow {scope:number;chatId:number;title:string;channel:boolean;selected:boolean;}
export interface FirstInviteSnapshot {scope:number;active:boolean;folderId:number;title:string;name:string;rows:FirstInviteRow[];count:number;limit:number;chosenLimit:number;loading:boolean;busy:boolean;status:string;error:string;}
export function emptyFirstInvite(scope:number=0):FirstInviteSnapshot{return {scope,active:false,folderId:0,title:'',name:'',rows:[],count:0,limit:0,chosenLimit:0,loading:false,busy:false,status:'idle',error:''};}
interface Confirmation {proof:FirstInvitePlan;at:number;revision:number;}
const same=(a:unknown,b:unknown):boolean=>JSON.stringify(a)===JSON.stringify(b);
// A separate transaction for the first link. Never edit is_shareable or strip
// filters, auto-upgrade groups, compensate with revoke, or retry a write.
export class FolderFirstInviteCreation {
 private client:TdClient;private folders:ChatFolders;private allowed:()=>boolean;private now:()=>number;
 private state=emptyFirstInvite();private source?:FirstInviteSource;private plan?:Confirmation;private owner=0;
 private mode:boolean;private stopped=false;private mutating=false;private dispatching=false;private protecting=false;private protection?:FirstInviteSubmissionGuard;private revision=0;
 private reading=new Set<number>();private groups=new Set<number>();private uncertain=new Set<string>();
 private listeners=new Set<()=>void>();private unsubscribe:()=>void;
 constructor(client:TdClient,folders:ChatFolders,allowed:()=>boolean,now:()=>number=Date.now,protection?:FirstInviteSubmissionGuard){
  this.protection=protection;this.client=client;this.folders=folders;this.allowed=allowed;this.now=now;this.mode=client.synthetic;
  this.unsubscribe=client.subscribe(update=>{
   if(update['@type']==='updateAuthorizationState'&&asObject(update.authorization_state)['@type']!=='authorizationStateReady'){this.suspend();return;}
   if(!this.state.active)return;
   if(update['@type']==='updateChatFolders'){
    // TDLib processes the converted filter before returning its exported link.
    // Only the complete post-write proof may accept that exact one-step update.
    if(!this.dispatching)this.invalidate();return;
   }
   const kind=update['@type'],chat=Number(update.chat_id??asObject(update.chat).id),group=Number(update.supergroup_id??asObject(update.supergroup).id);
   if(this.reading.has(chat)&&['updateNewChat','updateChatTitle','updateChatHasProtectedContent','updateChatPermissions'].includes(kind)||this.groups.has(group)&&['updateSupergroup','updateSupergroupFullInfo'].includes(kind)||kind==='updateOption'&&['chat_folder_invite_link_count_max','chat_folder_chosen_chat_count_max'].includes(String(update.name)))this.invalidate();
  });
 }
 subscribe(fn:()=>void):()=>void{this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 // Shared service gates use this to block other invite mutations while a
 // first write is pending or unknown. This journal lasts for this connection.
 blocksOtherWrites():boolean{return this.mutating||(this.protection?!this.protection.canMutate():this.uncertain.size>0);}
 hasSubmissionFlight():boolean{return this.mutating;}
 snapshot():FirstInviteSnapshot{return {...this.state,rows:this.state.rows.map(row=>({...row}))};}
 private changed():void{if(!this.stopped)this.listeners.forEach(fn=>fn());}
 private owns(scope:number):boolean{return !this.stopped&&this.state.active&&scope===this.state.scope;}
 private guard(scope:number):void{if(this.owns(scope)&&(!this.allowed()||this.mode!==this.client.synthetic))this.suspend();if(!this.owns(scope))throw new Error('首个邀请页面或授权已变化');}
 private key(owner:number=this.owner):string{return `${owner}:${this.state.folderId}`;}
 private clock():number{const value=this.now();if(!Number.isSafeInteger(value)||value<0)throw new Error('确认时间无法核对');return value;}
 private async request(method:string,fields:Record<string,unknown>,scope:number):Promise<TdObject>{this.guard(scope);const value=await this.client.request(method,fields);this.guard(scope);return value;}
 private async account(scope:number):Promise<number>{
  const me=await this.request('getMe',{},scope);
  if(me['@type']!=='user'||typeof me.id!=='number'||!Number.isSafeInteger(me.id)||me.id<=0||this.owner&&this.owner!==me.id){this.suspend();throw new Error('原账号已变化');}
  this.owner=me.id;return me.id;
 }
 private async fresh(scope:number,shared:boolean=false):Promise<FirstInviteSource>{
  const revision=this.revision,owner=await this.account(scope),folderId=this.state.folderId,catalog=this.folders.orderingCatalog(owner);
  if(this.uncertain.has(this.key(owner))&&!this.dispatching&&!this.protecting)throw new Error('此前首次创建结果未确认');
  const folder=firstInviteFolder(await this.request('getChatFolder',{chat_folder_id:folderId},scope),shared);
  const ids=(folder.pinned_chat_ids as number[]).concat(folder.included_chat_ids as number[]);this.reading=new Set(ids);
  const links=await this.request('getChatFolderInviteLinks',{chat_folder_id:folderId},scope),chats:TdObject[]=[];
  for(let offset=0;offset<ids.length;offset+=6){
   const batch=await Promise.all(ids.slice(offset,offset+6).map(chatId=>this.request('getChat',{chat_id:chatId},scope)));this.guard(scope);chats.push(...batch);
   batch.forEach(chat=>{const id=asObject(chat.type).supergroup_id;if(typeof id==='number')this.groups.add(id);});
  }
  const suitable=await this.request('getChatsForChatFolderInviteLink',{chat_folder_id:folderId},scope);
  const maxLinks=await this.request('getOption',{name:'chat_folder_invite_link_count_max'},scope),maxChosen=await this.request('getOption',{name:'chat_folder_chosen_chat_count_max'},scope);
  const again=firstInviteFolder(await this.request('getChatFolder',{chat_folder_id:folderId},scope),shared),linksAgain=await this.request('getChatFolderInviteLinks',{chat_folder_id:folderId},scope);
  const suitableAgain=await this.request('getChatsForChatFolderInviteLink',{chat_folder_id:folderId},scope),maxLinksAgain=await this.request('getOption',{name:'chat_folder_invite_link_count_max'},scope),maxChosenAgain=await this.request('getOption',{name:'chat_folder_chosen_chat_count_max'},scope);
  await this.account(scope);this.guard(scope);
  if(revision!==this.revision||!same(catalog,this.folders.orderingCatalog(owner))||!same(folder,again)||!same(decodeFolderInviteLinks(links),decodeFolderInviteLinks(linksAgain))||suitable['@type']!==suitableAgain['@type']||suitable.total_count!==suitableAgain.total_count||!same(suitable.chat_ids,suitableAgain.chat_ids)||inviteOptionLimit(maxLinks,100)!==inviteOptionLimit(maxLinksAgain,100)||inviteOptionLimit(maxChosen,1000)!==inviteOptionLimit(maxChosenAgain,1000))throw new Error('读取期间完整来源、权限或数量已变化');
  return {owner,folderId,catalog,folder,chats,suitable,links,maxLinks,maxChosen};
 }
 async open(folderId:number):Promise<void>{
  if(this.stopped||this.mutating||!this.allowed()||this.mode!==this.client.synthetic||!Number.isInteger(folderId)||folderId<=0||folderId>2147483647)throw new Error('当前不能准备首个邀请');
  const scope=this.state.scope+1;this.source=undefined;this.plan=undefined;this.owner=0;this.reading.clear();this.groups.clear();this.state={...emptyFirstInvite(scope),active:true,folderId,loading:true};this.changed();
  try{if(this.protection?.canMutate())this.uncertain.clear();if(this.protection&&!this.protection.canMutate()){this.fail(true);this.state.error='首次邀请提交保护尚未就绪或有待核对记录，请先只读核对目录与链接';return;}const source=await this.fresh(scope),description=describeFirstInvite(source);this.guard(scope);this.source=source;this.state={...this.state,title:description.title,limit:description.limit,chosenLimit:description.chosenLimit,rows:description.rows.map(row=>({...row,scope,selected:false})),status:'editing'};}
  catch(_){if(this.owns(scope))this.fail(this.uncertain.has(this.key()));}
  finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
 }
 private editable(scope:number):boolean{this.guard(scope);return !this.state.loading&&!this.state.busy&&['editing','review'].includes(this.state.status);}
 setName(scope:number,value:string):void{if(!this.editable(scope)||typeof value!=='string'||value.length>128||value===this.state.name)return;this.state.name=value;this.plan=undefined;this.state.status='editing';this.state.error='';this.changed();}
 toggle(scope:number,chatId:number):void{
  if(!this.editable(scope))return;const row=this.state.rows.find(value=>value.chatId===chatId);if(!row)throw new Error('请选择当前已核对的适用来源');
  if(!row.selected&&this.state.count>=Math.min(500,this.state.chosenLimit))throw new Error('已达到本次关联数量限制');
  row.selected=!row.selected;this.state.count=this.state.rows.filter(value=>value.selected).length;this.plan=undefined;this.state.status='editing';this.state.error='';this.changed();
 }
 edit(scope:number):void{if(this.editable(scope)&&this.state.status==='review'){this.plan=undefined;this.state.status='editing';this.changed();}}
 async review(scope:number):Promise<void>{
  this.guard(scope);if(!this.source||this.state.status!=='editing'||this.state.loading||this.state.busy||!validInviteName(this.state.name)||!this.state.count)throw new Error('请先选择来源并核对名称');
  const proof=planFirstInvite(this.source,this.state.rows.filter(row=>row.selected).map(row=>row.chatId),this.state.name),revision=this.revision;this.state.busy=true;this.changed();
  try{const current=await this.fresh(scope);this.guard(scope);recheckFirstInvite(proof,current);if(revision!==this.revision)throw new Error('确认来源已变化');this.plan={proof,at:this.clock(),revision};this.state.status='review';}
  catch(_){if(this.owns(scope))this.fail(false);}
  finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
 }
 async confirm(scope:number):Promise<void>{
  this.guard(scope);const plan=this.plan;if(!plan||this.state.status!=='review'||this.state.loading||this.state.busy||this.mutating)throw new Error('请重新核对首次共享');
  this.mutating=true;this.state.busy=true;this.state.error='';this.changed();let dispatched=false,protecting=false;let marker:FirstInviteSubmissionMarker|undefined;const key=`${plan.proof.owner}:${plan.proof.folderId}`;
  try{
   const current=await this.fresh(scope);this.guard(scope);recheckFirstInvite(plan.proof,current);const now=this.clock();
   if(this.plan!==plan||plan.revision!==this.revision||now<plan.at||now-plan.at>60000||this.uncertain.has(key))throw new Error('来源或独立确认已失效');
   this.uncertain.add(key);
   if(this.protection){
    protecting=true;this.protecting=true;marker=await this.protection.reserve(plan.proof.owner,plan.proof.folderId,this.clock());this.guard(scope);
    recheckFirstInvite(plan.proof,await this.fresh(scope));this.guard(scope);await this.protection.verify(marker);this.guard(scope);
    const dispatchAt=this.clock();if(this.plan!==plan||plan.revision!==this.revision||dispatchAt<plan.at||dispatchAt-plan.at>60000)throw new Error('持久预留期间独立确认已变化');
   }
   this.protecting=false;dispatched=true;this.dispatching=true;this.state.status='submitting';this.changed();
   const receipt=await this.request('createChatFolderInviteLink',{chat_folder_id:plan.proof.folderId,name:plan.proof.name,chat_ids:plan.proof.ids.slice()},scope);
   const after=await this.fresh(scope,true);this.guard(scope);
   if(this.plan!==plan||plan.revision!==this.revision)throw new Error('提交期间原来源已变化');
   proveFirstInvite(plan.proof,after,receipt);if(this.protection&&marker){await this.protection.complete(marker);this.guard(scope);if(this.plan!==plan||plan.revision!==this.revision)throw new Error('完成核对期间来源变化');}this.uncertain.delete(key);this.source=undefined;this.plan=undefined;this.state.status='accepted';
  }catch(_){if(this.owns(scope)){this.fail(dispatched||protecting);if(protecting&&!dispatched)this.state.error='本次尚未派发；本地提交保护需核对，当前不会再次首次创建';}}
  finally{this.protecting=false;this.dispatching=false;this.mutating=false;if(this.owns(scope)){this.state.busy=false;this.changed();}}
 }
 private invalidate():void{++this.revision;this.fail(this.dispatching);this.changed();}
 private fail(dispatched:boolean):void{
  this.source=undefined;this.plan=undefined;this.state={...emptyFirstInvite(this.state.scope),active:true,folderId:this.state.folderId,loading:this.state.loading,busy:this.state.busy,status:dispatched?'unconfirmed':'stale',error:dispatched?'此前首次创建结果未确认。本次连接不再为此文件夹首次创建；请返回核对目录与链接，不会自动撤销。':'原账号、完整固定目录、适用来源或数量无法核对，请返回刷新'};
 }
 close(scope:number):void{if(scope===this.state.scope){this.state=emptyFirstInvite(scope+1);this.source=undefined;this.plan=undefined;this.owner=0;this.reading.clear();this.groups.clear();this.changed();}}
 suspend():void{this.close(this.state.scope);}
 stop():void{if(!this.stopped){this.suspend();this.stopped=true;this.unsubscribe();this.listeners.clear();}}
}
