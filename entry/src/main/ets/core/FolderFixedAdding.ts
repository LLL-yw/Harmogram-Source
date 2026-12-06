import {asObject} from './Models';
import type {TdObject} from './Models';
import {TdClient} from './TdClient';
import {ChatStore} from './ChatStore';
import {ChatFolders,decodeFolderInfo} from './ChatFolders';
import {renameFolderSnapshot,validFolderRename} from './FolderRename';
import {folderFixedEntries,readableChat} from './FolderFixedChats';
import type {FolderFixedRow} from './FolderFixedChats';
import {addFixedFolderConfiguration} from './FolderFixedAddition';
import type {FolderFixedAdditionKind} from './FolderFixedAddition';
import {sameFixedFolderConfiguration} from './FolderFixedConfiguration';

interface AdditionSource {folder:TdObject;limit:number;revision:number;catalog:number;metadata:string;rows:FolderFixedRow[];sources:number[];}
interface AdditionPlan {source:AdditionSource;expected:TdObject;chatId:number;kind:FolderFixedAdditionKind;at:number;}
interface AdditionIdentity {id:number;known:boolean;title?:string;type?:TdObject;protected?:boolean;eligible?:boolean;}
export interface FolderFixedAddingSnapshot {
 scope:number;active:boolean;folderId:number;title:string;range:string;loading:boolean;busy:boolean;status:string;
 rows:FolderFixedRow[];chatId:number;targetTitle:string;kind:FolderFixedAdditionKind;sources:number[];error:string;limited:boolean;skipped:number;
}
export function emptyFixedAdding(scope:number=0):FolderFixedAddingSnapshot{return {scope,active:false,folderId:0,title:'',range:'main',loading:false,busy:false,status:'idle',rows:[],chatId:0,targetTitle:'',kind:'included',sources:[],error:'',limited:false,skipped:0};}
// A loaded-chat chooser and separate new-target actor. Existing-target editing
// keeps its own constraints; this flow never creates, joins or discovers chats.
export class FolderFixedAdding {
 private state=emptyFixedAdding();private source?:AdditionSource;private plan?:AdditionPlan;private owner=0;private revision=0;private metadataRevision=0;
 private ids:number[]=[];private reading=new Set<number>();private stopped=false;private mutating=false;private mode:boolean;
 private listeners=new Set<()=>void>();private unsubscribe:()=>void;
 private client:TdClient;private folders:ChatFolders;private store:ChatStore;private allowed:()=>boolean;private now:()=>number;
 constructor(client:TdClient,folders:ChatFolders,store:ChatStore,allowed:()=>boolean,now:()=>number=Date.now){
  this.client=client;this.folders=folders;this.store=store;this.allowed=allowed;this.now=now;this.mode=client.synthetic;
  this.unsubscribe=client.subscribe(update=>{
   if(update['@type']==='updateAuthorizationState'&&asObject(update.authorization_state)['@type']!=='authorizationStateReady'){this.suspend();return;}
   if(!this.state.active)return;
   const chat=Number(update.chat_id??asObject(update.chat).id);
   const rangePosition=update['@type']==='updateChatPosition'&&['chatListMain','chatListArchive'].includes(asObject(asObject(update.position).list)['@type']);
   const changed=this.reading.has(chat)&&(['updateNewChat','updateChatTitle','updateChatHasProtectedContent'].includes(update['@type'])||rangePosition);
   if(changed){++this.metadataRevision;this.state.sources=[0];this.state.rows=[];this.state.targetTitle='';}
   if(update['@type']==='updateChatFolders'||changed){
    ++this.revision;
    if(!this.state.loading&&!this.state.busy){this.source=undefined;this.plan=undefined;this.state.status='stale';this.state.rows=[];this.state.targetTitle='';this.state.sources=[0];this.state.error='名单或候选来源已变化，请返回重新读取';}
    if(changed||!this.state.loading&&!this.state.busy)this.changed();
   }
  });
 }
 subscribe(fn:()=>void):()=>void{this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 snapshot():FolderFixedAddingSnapshot{return {...this.state,rows:this.state.rows.map(row=>({...row})),sources:this.state.sources.slice()};}
 private changed():void{if(!this.stopped)this.listeners.forEach(fn=>fn());}
 private owns(scope:number):boolean{return !this.stopped&&this.state.active&&this.state.scope===scope;}
 private guard(scope:number):void{if(!this.owns(scope)||!this.allowed()||this.mode!==this.client.synthetic)throw new Error('新增名单页面或授权已变化');}
 private async account(scope:number):Promise<void>{this.guard(scope);const me=await this.client.request('getMe');this.guard(scope);if(me['@type']!=='user'||typeof me.id!=='number'||!Number.isSafeInteger(me.id)||me.id<=0||this.owner&&this.owner!==me.id){this.suspend();throw new Error('账号来源无法确认');}this.owner=me.id;}
 private async fresh(scope:number):Promise<AdditionSource>{
  await this.account(scope);const catalog=this.folders.creationCatalog(this.owner),revision=this.revision;
  if(!catalog.ids.includes(this.state.folderId))throw new Error('文件夹已不在当前目录');
  const [raw,option]=await Promise.all([this.client.request('getChatFolder',{chat_folder_id:this.state.folderId}),this.client.request('getOption',{name:'chat_folder_chosen_chat_count_max'})]);this.guard(scope);
  const folder=renameFolderSnapshot(raw),fixed=folderFixedEntries(folder),value=option.value;
  if(folder.is_shareable)throw new Error('共享文件夹不能在此新增固定目标');
  if(option['@type']!=='optionValueInteger'||typeof value!=='string'||!/^(0|[1-9]\d{0,3})$/.test(value)||Number(value)>1000)throw new Error('固定名单限额无法确认');
  const limit=Number(value);
  if((folder.pinned_chat_ids as number[]).length+(folder.included_chat_ids as number[]).length>limit||(folder.excluded_chat_ids as number[]).length>limit)throw new Error('原固定名单超出可核对范围');
  const currentIds=new Set(this.store.listChats('',this.state.range).map(chat=>chat.id));
  if(this.state.chatId&&!currentIds.has(this.state.chatId))throw new Error('所选会话不再属于当前已加载范围');
  const existing=new Set(fixed.map(entry=>entry.chatId));
  if(this.state.chatId&&existing.has(this.state.chatId))throw new Error('目标已在名单，请使用单项调整');
  const candidates=this.ids.filter(id=>!existing.has(id)&&currentIds.has(id)),all=Array.from(new Set(fixed.map(entry=>entry.chatId).concat(candidates)));
  this.reading=new Set(all);const metadata:AdditionIdentity[]=[],rows:FolderFixedRow[]=[];let protectedSource=false;
  for(let offset=0;offset<all.length;offset+=6){
   const batch=all.slice(offset,offset+6),values=await Promise.all(batch.map(async id=>{try{return await this.client.request('getChat',{chat_id:id});}catch(_){return {'@type':'error'} as TdObject;}}));this.guard(scope);
   for(let i=0;i<values.length;i++){
    const id=batch[i],chat=values[i],row=readableChat(chat,{chatId:id,kind:'included',rank:1});
    if(existing.has(id)&&(!row.known||row.chatKind==='secret'))throw new Error('原固定名单包含秘密或未知来源');
    if(!row.known||row.chatKind==='secret'){protectedSource=true;metadata.push({id,known:false});continue;}
    const expectedList=this.state.range==='archive'?'chatListArchive':'chatListMain';
    const eligible=existing.has(id)||Array.isArray(chat.positions)&&chat.positions.some(value=>{const position=asObject(value);return asObject(position.list)['@type']===expectedList&&typeof position.order==='string'&&/^[1-9]\d{0,19}$/.test(position.order);});
    metadata.push({id,known:true,title:row.title,type:asObject(chat.type),protected:row.protected,eligible});protectedSource=protectedSource||row.protected;
    if(!existing.has(id)&&eligible)rows.push(row);
   }
  }
  const reread=renameFolderSnapshot(await this.client.request('getChatFolder',{chat_folder_id:this.state.folderId}));this.guard(scope);await this.account(scope);const after=this.folders.creationCatalog(this.owner);
  if(JSON.stringify(catalog)!==JSON.stringify(after)||revision!==this.revision||!sameFixedFolderConfiguration(folder,reread))throw new Error('读取期间名单或候选来源已变化');
  return {folder,limit,revision,catalog:after.revision,metadata:JSON.stringify(metadata),rows,sources:protectedSource?[0]:all};
 }
 private same(left:AdditionSource,right:AdditionSource):boolean{return sameFixedFolderConfiguration(left.folder,right.folder)&&left.limit===right.limit&&left.revision===right.revision&&left.catalog===right.catalog&&left.metadata===right.metadata;}
 async open(folderId:number,expectedName:string,range:string='main'):Promise<void>{
  if(this.stopped||this.mutating||!this.allowed()||this.mode!==this.client.synthetic||!Number.isInteger(folderId)||folderId<=0||folderId>2147483647||!validFolderRename(expectedName)||!['main','archive'].includes(range))throw new Error('当前不能新增固定会话');
  const scope=this.state.scope+1,loaded=this.store.listChats('',range).map(chat=>chat.id).filter(id=>Number.isSafeInteger(id)&&id!==0);
  this.ids=Array.from(new Set(loaded)).slice(0,200);this.owner=0;this.source=undefined;this.plan=undefined;this.reading.clear();
  this.state={...emptyFixedAdding(scope),active:true,folderId,range,loading:true,sources:[0],limited:loaded.length>200};this.changed();
  try{
   let source:AdditionSource;try{source=await this.fresh(scope);}catch(_){this.guard(scope);source=await this.fresh(scope);}this.guard(scope);
   const title=asObject(asObject(source.folder.name).text).text;if(title!==expectedName)throw new Error('文件夹名称已变化');
   this.source=source;this.state={...this.state,title:String(title),rows:source.rows.map(row=>({...row})),sources:source.sources.slice(),status:'editing',skipped:this.ids.filter(id=>!folderFixedEntries(source.folder).some(entry=>entry.chatId===id)).length-source.rows.length};
  }catch(_){if(this.owns(scope)){this.state.status='unavailable';this.state.error='完整配置、账号、限额或候选来源无法确认；共享、秘密或未知原名单暂不支持';}}
  finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
 }
 select(scope:number,chatId:number):void{
  this.guard(scope);if(!this.source||this.state.busy||this.state.loading||!['editing','review'].includes(this.state.status))throw new Error('请重新读取候选');
  const row=this.source.rows.find(item=>item.chatId===chatId);if(!row||!Number.isSafeInteger(chatId))throw new Error('请选择当前已核对的现有会话');
  this.state.chatId=chatId;this.state.targetTitle=row.title;this.state.kind='included';this.state.status='editing';this.state.error='';this.plan=undefined;this.changed();
 }
 chooseAgain(scope:number):void{this.guard(scope);if(!this.state.busy&&!this.state.loading&&['editing','review'].includes(this.state.status)){this.state.chatId=0;this.state.targetTitle='';this.state.kind='included';this.state.status='editing';this.plan=undefined;this.changed();}}
 set(scope:number,kind:FolderFixedAdditionKind):void{this.guard(scope);if(!this.source||!this.state.chatId||this.state.busy||!['editing','review'].includes(this.state.status))return;if(!['pinned','included','excluded'].includes(kind))throw new Error('名单位置无效');this.state.kind=kind;this.state.status='editing';this.state.error='';this.plan=undefined;this.changed();}
 edit(scope:number):void{this.guard(scope);if(!this.state.busy&&this.state.status==='review'){this.state.status='editing';this.plan=undefined;this.changed();}}
 async review(scope:number):Promise<void>{
  this.guard(scope);const source=this.source;if(!source||!this.state.chatId||this.state.busy||this.state.loading||this.state.status!=='editing')throw new Error('请选择会话和固定名单位置');
  const chatId=this.state.chatId,kind=this.state.kind,expected=addFixedFolderConfiguration(source.folder,chatId,kind,source.limit);this.state.busy=true;this.changed();
  try{const current=await this.fresh(scope);this.guard(scope);if(!this.same(current,source)||!current.rows.some(row=>row.chatId===chatId))throw new Error('候选或配置已变化');this.plan={source:current,expected,chatId,kind,at:this.now()};this.state.status='review';}
  catch(_){if(this.owns(scope)){this.plan=undefined;this.source=undefined;this.state.status='stale';this.state.rows=[];this.state.sources=[0];this.state.targetTitle='';this.state.error='完整名单、账号或候选来源已变化，请返回重新读取';}}
  finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
 }
 async confirm(scope:number):Promise<void>{
  this.guard(scope);const plan=this.plan;if(!plan||this.state.status!=='review'||this.state.busy||this.mutating)throw new Error('请重新核对新增固定目标');
  this.mutating=true;this.state.busy=true;this.state.error='';this.changed();let dispatched=false;
  try{
   const current=await this.fresh(scope);this.guard(scope);if(this.plan!==plan||!this.same(current,plan.source)||this.state.chatId!==plan.chatId||this.state.kind!==plan.kind||this.now()<plan.at||this.now()-plan.at>60000)throw new Error('来源或确认时间已变化');
   const metadataRevision=this.metadataRevision;dispatched=true;const raw=await this.client.request('editChatFolder',{chat_folder_id:this.state.folderId,folder:plan.expected});this.guard(scope);const info=decodeFolderInfo(raw);
   if(!info||info.id!==this.state.folderId||info.name!==this.state.title||raw.is_shareable!==plan.expected.is_shareable||raw.color_id!==plan.expected.color_id)throw new Error('名单回执无法确认');
   await this.account(scope);const before=this.folders.creationCatalog(this.owner),revision=this.revision;const actual=await this.client.request('getChatFolder',{chat_folder_id:this.state.folderId});this.guard(scope);await this.account(scope);const after=this.folders.creationCatalog(this.owner);
   if(!before.ids.includes(this.state.folderId)||JSON.stringify(before)!==JSON.stringify(after)||revision!==this.revision||metadataRevision!==this.metadataRevision||!sameFixedFolderConfiguration(actual,plan.expected))throw new Error('完整配置回读不一致');
   this.source=undefined;this.plan=undefined;this.state.status='accepted';
  }catch(_){if(this.owns(scope)){this.source=undefined;this.plan=undefined;this.state.status=dispatched?'unconfirmed':'stale';this.state.rows=[];this.state.targetTitle='';this.state.sources=[0];this.state.error=dispatched?'新增可能已提交，完整结果未确认。请返回刷新，不会自动重试。':'名单、账号、候选或确认时间已变化，请返回重新读取';}}
  finally{this.mutating=false;if(this.owns(scope)){this.state.busy=false;this.changed();}}
 }
 close(scope:number):void{if(scope===this.state.scope){this.state=emptyFixedAdding(scope+1);this.source=undefined;this.plan=undefined;this.owner=0;this.ids=[];this.reading.clear();this.changed();}}
 suspend():void{this.close(this.state.scope);}
 stop():void{if(!this.stopped){this.suspend();this.stopped=true;this.unsubscribe();this.listeners.clear();}}
}
