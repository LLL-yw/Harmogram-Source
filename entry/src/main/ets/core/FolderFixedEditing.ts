import {asObject} from './Models';
import type {TdObject} from './Models';
import {TdClient} from './TdClient';
import {ChatFolders,decodeFolderInfo} from './ChatFolders';
import {renameFolderSnapshot,validFolderRename} from './FolderRename';
import {folderFixedEntries} from './FolderFixedChats';
import {fixedFolderConfiguration,fixedPinnedPositionConfiguration,sameFixedFolderConfiguration} from './FolderFixedConfiguration';
import type {FolderFixedChange,FolderFixedTarget} from './FolderFixedConfiguration';

interface FixedSource {folder:TdObject;limit:number;revision:number;catalog:number;metadata:string;sources:number[];targetTitle:string;}
interface FixedPlan {source:FixedSource;expected:TdObject;at:number;}
interface FixedChatIdentity {id:number;title:string;type:TdObject;protected:boolean;}
export interface FolderFixedEditingSnapshot {
 scope:number;active:boolean;folderId:number;title:string;chatId:number;targetTitle:string;from:FolderFixedTarget;to:FolderFixedTarget;
 pinCount:number;originalPinPosition:number;pinPosition:number;loading:boolean;busy:boolean;dirty:boolean;status:string;sources:number[];error:string;
}
export function emptyFixedEditing(scope:number=0):FolderFixedEditingSnapshot{return {scope,active:false,folderId:0,title:'',chatId:0,targetTitle:'',from:'removed',to:'removed',pinCount:0,originalPinPosition:0,pinPosition:0,loading:false,busy:false,dirty:false,status:'idle',sources:[],error:''};}
// Single-target editor. New targets, secret chats and shared folders require
// separate flows. Existing pin positions refer to the complete source list.
export class FolderFixedEditing {
 private state=emptyFixedEditing();private source?:FixedSource;private plan?:FixedPlan;private owner=0;private revision=0;private reading=new Set<number>();
 private stopped=false;private mutating=false;private metadataRevision=0;private mode:boolean;private listeners=new Set<()=>void>();private unsubscribe:()=>void;
 private client:TdClient;private folders:ChatFolders;private allowed:()=>boolean;private now:()=>number;
 constructor(client:TdClient,folders:ChatFolders,allowed:()=>boolean,now:()=>number=Date.now){
  this.client=client;this.folders=folders;this.allowed=allowed;this.now=now;this.mode=client.synthetic;
  this.unsubscribe=client.subscribe(update=>{
   if(update['@type']==='updateAuthorizationState'&&asObject(update.authorization_state)['@type']!=='authorizationStateReady'){this.suspend();return;}
   if(!this.state.active)return;const chat=update.chat_id??asObject(update.chat).id;
   const metadataChanged=this.reading.has(Number(chat))&&['updateNewChat','updateChatTitle','updateChatHasProtectedContent'].includes(update['@type']);
   if(metadataChanged){++this.metadataRevision;this.state.sources=[0];this.state.targetTitle='';}
   if(update['@type']==='updateChatFolders'||metadataChanged){
    ++this.revision;if(!this.state.loading&&!this.state.busy){this.plan=undefined;this.source=undefined;this.state={...this.state,title:'',targetTitle:'',sources:[0],status:'stale',dirty:false,error:'名单或会话来源已变化，请返回重新读取'};this.changed();}else if(metadataChanged){this.changed();}
   }
  });
 }
 subscribe(fn:()=>void):()=>void{this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 snapshot():FolderFixedEditingSnapshot{return {...this.state,sources:this.state.sources.slice()};}
 private changed():void{if(!this.stopped)this.listeners.forEach(fn=>fn());}
 private owns(scope:number):boolean{return !this.stopped&&this.state.active&&this.state.scope===scope;}
 private guard(scope:number):void{if(!this.owns(scope)||!this.allowed()||this.mode!==this.client.synthetic)throw new Error('固定名单页面或授权已变化');}
 private async account(scope:number):Promise<void>{this.guard(scope);const me=await this.client.request('getMe');this.guard(scope);if(me['@type']!=='user'||typeof me.id!=='number'||!Number.isSafeInteger(me.id)||me.id<=0||this.owner&&this.owner!==me.id){this.suspend();throw new Error('账号来源无法确认');}this.owner=me.id;}
 private async fresh(scope:number):Promise<FixedSource>{
  await this.account(scope);const catalog=this.folders.creationCatalog(this.owner),revision=this.revision;
  if(!catalog.ids.includes(this.state.folderId))throw new Error('文件夹已不在当前目录');
  const [raw,option]=await Promise.all([this.client.request('getChatFolder',{chat_folder_id:this.state.folderId}),this.client.request('getOption',{name:'chat_folder_chosen_chat_count_max'})]);this.guard(scope);
  const folder=renameFolderSnapshot(raw),entries=folderFixedEntries(folder),value=option.value;
  if(folder.is_shareable)throw new Error('共享文件夹暂不能编辑固定名单');
  if(option['@type']!=='optionValueInteger'||typeof value!=='string'||!/^(0|[1-9]\d{0,3})$/.test(value)||Number(value)>1000)throw new Error('固定名单限制无法确认');
  const limit=Number(value),target=entries.find(row=>row.chatId===this.state.chatId);if(!target)throw new Error('目标已不在固定名单');
  if((folder.pinned_chat_ids as number[]).length+(folder.included_chat_ids as number[]).length>limit||(folder.excluded_chat_ids as number[]).length>limit)throw new Error('原固定名单超出可核对数量限制');
  this.reading=new Set(entries.map(row=>row.chatId));const identities:FixedChatIdentity[]=[];let protectedSource=false,targetTitle='';
  for(let offset=0;offset<entries.length;offset+=6){
   const batch=entries.slice(offset,offset+6),chats=await Promise.all(batch.map(row=>this.client.request('getChat',{chat_id:row.chatId})));this.guard(scope);
   for(let i=0;i<chats.length;i++){
    const chat=chats[i],type=asObject(chat.type),kind=type['@type'],positive=(v:unknown):boolean=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
    if(chat['@type']!=='chat'||chat.id!==batch[i].chatId||typeof chat.title!=='string'||!chat.title.trim()||chat.title.length>512||/[\u0000-\u001f\u007f]/.test(chat.title)||typeof chat.has_protected_content!=='boolean')throw new Error('固定会话来源无法确认');
    if(!(kind==='chatTypePrivate'&&positive(type.user_id)||kind==='chatTypeBasicGroup'&&positive(type.basic_group_id)||kind==='chatTypeSupergroup'&&positive(type.supergroup_id)&&typeof type.is_channel==='boolean'))throw new Error('秘密或未知会话暂不能编辑固定名单');
    identities.push({id:chat.id,title:chat.title,type,protected:chat.has_protected_content});protectedSource=protectedSource||chat.has_protected_content;if(chat.id===this.state.chatId)targetTitle=chat.title;
   }
  }
  const reread=renameFolderSnapshot(await this.client.request('getChatFolder',{chat_folder_id:this.state.folderId}));this.guard(scope);await this.account(scope);const after=this.folders.creationCatalog(this.owner);
  if(JSON.stringify(catalog)!==JSON.stringify(after)||revision!==this.revision||!sameFixedFolderConfiguration(folder,reread))throw new Error('读取期间名单或会话来源已变化');
  return {folder,limit,revision,catalog:after.revision,metadata:JSON.stringify(identities),sources:protectedSource?[0]:entries.map(row=>row.chatId),targetTitle};
 }
 private sameSource(left:FixedSource,right:FixedSource):boolean{return sameFixedFolderConfiguration(left.folder,right.folder)&&left.limit===right.limit&&left.revision===right.revision&&left.catalog===right.catalog&&left.metadata===right.metadata;}
 async open(folderId:number,expectedName:string,chatId:number):Promise<void>{
  if(this.stopped||this.mutating||!this.allowed()||this.mode!==this.client.synthetic||!Number.isInteger(folderId)||folderId<=0||folderId>2147483647||!validFolderRename(expectedName)||!Number.isSafeInteger(chatId)||chatId===0)throw new Error('当前不能编辑固定会话');
  const scope=this.state.scope+1;this.owner=0;this.source=undefined;this.plan=undefined;this.reading.clear();this.state={...emptyFixedEditing(scope),active:true,folderId,chatId,loading:true,sources:[0]};this.changed();
  try{
   // First cache population can emit updateNewChat. This is a bounded read-only
   // retry on open only; confirmation never retries a mutation.
   let source:FixedSource;try{source=await this.fresh(scope);}catch(_){this.guard(scope);source=await this.fresh(scope);}this.guard(scope);
   const title=asObject(asObject(source.folder.name).text).text;if(title!==expectedName)throw new Error('文件夹名称已变化');
   const entry=folderFixedEntries(source.folder).find(row=>row.chatId===chatId)!,from=entry.kind,position=from==='pinned'?entry.rank:0;this.source=source;this.state={...this.state,title:String(title),targetTitle:source.targetTitle,from,to:from,pinCount:(source.folder.pinned_chat_ids as number[]).length,originalPinPosition:position,pinPosition:position,status:'editing',sources:source.sources.slice()};
  }catch(_){if(this.owns(scope)){this.state.status='unavailable';this.state.error='完整配置、限额或会话来源无法确认；共享、秘密或未知会话暂不支持';}}
  finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
 }
 set(scope:number,to:FolderFixedTarget):void{
  this.guard(scope);if(!this.source||this.state.busy||this.state.loading||!['editing','review'].includes(this.state.status))return;
  if(!['pinned','included','excluded','removed'].includes(to))throw new Error('新名单位置无效');if(to===this.state.to)return;
  this.state.to=to;this.state.pinPosition=to==='pinned'?this.state.originalPinPosition:0;this.state.dirty=to!==this.state.from;this.state.status='editing';this.state.error='';this.plan=undefined;this.changed();
 }
 setPinPosition(scope:number,position:number):void{
  this.guard(scope);if(!this.source||this.state.busy||this.state.loading||!['editing','review'].includes(this.state.status)||this.state.from!=='pinned'||this.state.to!=='pinned')return;
  if(!Number.isInteger(position)||position<1||position>this.state.pinCount)throw new Error('完整置顶位置无效');if(position===this.state.pinPosition)return;
  this.state.pinPosition=position;this.state.dirty=position!==this.state.originalPinPosition;this.state.status='editing';this.state.error='';this.plan=undefined;this.changed();
 }
 edit(scope:number):void{this.guard(scope);if(!this.state.busy&&this.state.status==='review'){this.plan=undefined;this.state.status='editing';this.changed();}}
 async review(scope:number):Promise<void>{
  this.guard(scope);const source=this.source;if(!source||!this.state.dirty||this.state.status!=='editing'||this.state.loading||this.state.busy)throw new Error('请先明确选择新的名单位置');
  const change:FolderFixedChange={chatId:this.state.chatId,from:this.state.from,to:this.state.to},expected=this.state.from==='pinned'&&this.state.to==='pinned'?fixedPinnedPositionConfiguration(source.folder,this.state.chatId,this.state.pinPosition,source.limit):fixedFolderConfiguration(source.folder,change,source.limit);this.state.busy=true;this.changed();
  try{const current=await this.fresh(scope);this.guard(scope);if(!this.sameSource(current,source))throw new Error('完整名单或来源已变化');this.plan={source:current,expected,at:this.now()};this.state.status='review';}
  catch(_){if(this.owns(scope)){this.plan=undefined;this.state.status='stale';this.state.sources=[0];this.state.targetTitle='';this.state.error='完整名单、账号或来源已变化，请返回重新读取';}}
  finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
 }
 async confirm(scope:number):Promise<void>{
  this.guard(scope);const plan=this.plan;if(!plan||this.state.status!=='review'||this.state.loading||this.state.busy||this.mutating)throw new Error('请重新核对固定名单');
  this.mutating=true;this.state.busy=true;this.state.error='';this.changed();let dispatched=false;
  try{
   const current=await this.fresh(scope);this.guard(scope);if(this.plan!==plan||!this.sameSource(current,plan.source)||this.now()<plan.at||this.now()-plan.at>60000)throw new Error('名单、账号、来源或确认时间已变化');
   const metadataRevision=this.metadataRevision;dispatched=true;const raw=await this.client.request('editChatFolder',{chat_folder_id:this.state.folderId,folder:plan.expected});this.guard(scope);const info=decodeFolderInfo(raw);
   if(!info||info.id!==this.state.folderId||info.name!==this.state.title||raw.is_shareable!==plan.expected.is_shareable||raw.color_id!==plan.expected.color_id)throw new Error('固定名单回执无法确认');
   // A removed target cannot be located by fresh(), so verify complete raw
   // configuration directly, with fresh account/catalog and revision bounds.
   await this.account(scope);const before=this.folders.creationCatalog(this.owner),revision=this.revision;const actual=await this.client.request('getChatFolder',{chat_folder_id:this.state.folderId});this.guard(scope);await this.account(scope);const after=this.folders.creationCatalog(this.owner);
   if(!before.ids.includes(this.state.folderId)||JSON.stringify(before)!==JSON.stringify(after)||revision!==this.revision||metadataRevision!==this.metadataRevision||!sameFixedFolderConfiguration(actual,plan.expected))throw new Error('完整固定名单回读不一致');
   this.plan=undefined;this.source=undefined;this.state.status='accepted';this.state.dirty=false;
  }catch(_){if(this.owns(scope)){this.plan=undefined;this.source=undefined;this.state.status=dispatched?'unconfirmed':'stale';this.state.targetTitle='';this.state.sources=[0];this.state.error=dispatched?'名单修改可能已提交，完整结果未确认。请返回刷新，不会自动重试。':'完整名单、账号、来源或确认时间已变化，请返回重新读取';}}
  finally{this.mutating=false;if(this.owns(scope)){this.state.busy=false;this.changed();}}
 }
 close(scope:number):void{if(scope===this.state.scope){this.state=emptyFixedEditing(scope+1);this.source=undefined;this.plan=undefined;this.owner=0;this.reading.clear();this.changed();}}
 suspend():void{this.close(this.state.scope);}
 stop():void{if(!this.stopped){this.suspend();this.stopped=true;this.unsubscribe();this.listeners.clear();}}
}
