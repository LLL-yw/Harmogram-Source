import {asObject} from './Models';
import type {TdObject} from './Models';
import {TdClient} from './TdClient';
import {ChatFolders} from './ChatFolders';
import {renameFolderSnapshot,validFolderRename} from './FolderRename';

export type FolderFixedKind='all'|'pinned'|'included'|'excluded';
export interface FolderFixedEntry {chatId:number;kind:'pinned'|'included'|'excluded';rank:number;}
export interface FolderFixedRow extends FolderFixedEntry {title:string;chatKind:string;known:boolean;protected:boolean;}
export interface FolderFixedCounts {pinned:number;included:number;excluded:number;}
export interface FolderFixedSnapshot {scope:number;active:boolean;folderId:number;title:string;shared:boolean;loading:boolean;received:boolean;rows:FolderFixedRow[];counts:FolderFixedCounts;sources:number[];error:string;}
export const FOLDER_FIXED_MAX=500;
export function emptyFolderFixed(scope:number=0):FolderFixedSnapshot{return {scope,active:false,folderId:0,title:'',shared:false,loading:false,received:false,rows:[],counts:{pinned:0,included:0,excluded:0},sources:[],error:''};}
export function folderFixedEntries(folder:TdObject):FolderFixedEntry[]{
  const normalized=renameFolderSnapshot(folder),rows:FolderFixedEntry[]=[],seen=new Set<number>();
  for(const kind of ['pinned','included','excluded'] as const){
    const values=normalized[`${kind}_chat_ids`] as number[];
    for(let index=0;index<values.length;index++){const chatId=values[index];if(seen.has(chatId))throw new Error('固定名单之间存在重复目标，暂不能核对');seen.add(chatId);rows.push({chatId,kind,rank:index+1});}
  }
  if(rows.length>FOLDER_FIXED_MAX)throw new Error(`固定名单超过首版${FOLDER_FIXED_MAX}项读取范围，请使用官方客户端核对`);
  return rows;
}
export function readableChat(raw:TdObject,entry:FolderFixedEntry):FolderFixedRow{
  const fallback:FolderFixedRow={...entry,title:'会话暂无法读取',chatKind:'unknown',known:false,protected:true};
  const type=asObject(raw.type),kind=type['@type'];
  if(raw['@type']!=='chat'||raw.id!==entry.chatId||typeof raw.title!=='string'||!raw.title.trim()||raw.title.length>512||/[\u0000-\u001f\u007f]/.test(raw.title)||typeof raw.has_protected_content!=='boolean')return fallback;
  const positive=(value:unknown):boolean=>typeof value==='number'&&Number.isSafeInteger(value)&&value>0;
  let chatKind='';
  if(kind==='chatTypePrivate'&&positive(type.user_id))chatKind='private';
  if(kind==='chatTypeBasicGroup'&&positive(type.basic_group_id))chatKind='group';
  if(kind==='chatTypeSupergroup'&&positive(type.supergroup_id)&&typeof type.is_channel==='boolean')chatKind=type.is_channel?'channel':'supergroup';
  if(kind==='chatTypeSecret'&&positive(type.secret_chat_id)&&positive(type.user_id))chatKind='secret';
  return chatKind?{...entry,title:raw.title,chatKind,known:true,protected:raw.has_protected_content||chatKind==='secret'}:fallback;
}
export function filterFolderFixedRows(rows:FolderFixedRow[],kind:FolderFixedKind,query:string):FolderFixedRow[]{
  if(!['all','pinned','included','excluded'].includes(kind)||typeof query!=='string'||query.length>80)return [];
  const needle=query.trim().toLocaleLowerCase();return rows.filter(row=>(kind==='all'||row.kind===kind)&&(!needle||row.title.toLocaleLowerCase().includes(needle)||String(row.chatId).includes(needle))).map(row=>({...row}));
}
// Metadata-only reader. Fixed lists are configuration, not a substitute for actual
// folder membership, permission to open a chat, or permission to edit these rules.
export class FolderFixedChats {
  private state=emptyFolderFixed();private owner=0;private revision=0;private reading=new Set<number>();private stopped=false;private mode:boolean;
  private client:TdClient;private folders:ChatFolders;private allowed:()=>boolean;private listeners=new Set<()=>void>();private unsubscribe:()=>void;
  constructor(client:TdClient,folders:ChatFolders,allowed:()=>boolean){
    this.client=client;this.folders=folders;this.allowed=allowed;this.mode=client.synthetic;
    this.unsubscribe=client.subscribe(update=>{
      if(update['@type']==='updateAuthorizationState'&&asObject(update.authorization_state)['@type']!=='authorizationStateReady'){this.suspend();return;}
      if(!this.state.active)return;
      const newChat=asObject(update.chat),chat=update.chat_id??newChat.id;
      if(update['@type']==='updateChatFolders'||this.reading.has(Number(chat))&&['updateNewChat','updateChatTitle','updateChatHasProtectedContent'].includes(update['@type'])){
        ++this.revision;
        if(!this.state.loading){const scope=this.state.scope,folderId=this.state.folderId;this.state={...emptyFolderFixed(scope),active:true,folderId,sources:[0],error:'固定名单、会话名称或保护来源已变化，请刷新重新读取'};this.changed();}
      }
    });
  }
  subscribe(fn:()=>void):()=>void{this.listeners.add(fn);return()=>this.listeners.delete(fn);}
  snapshot():FolderFixedSnapshot{return {...this.state,rows:this.state.rows.map(row=>({...row})),counts:{...this.state.counts},sources:this.state.sources.slice()};}
  private changed():void{if(!this.stopped)this.listeners.forEach(fn=>fn());}
  private owns(scope:number):boolean{return !this.stopped&&this.state.active&&this.state.scope===scope;}
  private guard(scope:number):void{if(!this.owns(scope)||!this.allowed()||this.mode!==this.client.synthetic)throw new Error('固定名单页面或授权状态已变化');}
  private async account(scope:number):Promise<void>{this.guard(scope);const me=await this.client.request('getMe');this.guard(scope);if(me['@type']!=='user'||typeof me.id!=='number'||!Number.isSafeInteger(me.id)||me.id<=0||this.owner&&this.owner!==me.id){this.suspend();throw new Error('账号来源无法确认');}this.owner=me.id;}
  async open(folderId:number,expectedName:string):Promise<void>{
    if(this.stopped||!this.allowed()||this.mode!==this.client.synthetic||!Number.isInteger(folderId)||folderId<=0||folderId>2147483647||!validFolderRename(expectedName))throw new Error('当前不能读取此文件夹固定名单');
    const scope=this.state.scope+1;this.owner=0;this.reading.clear();this.state={...emptyFolderFixed(scope),active:true,folderId,sources:[0],loading:true};this.changed();
    try{
      await this.account(scope);
      // A first getChat may emit updateNewChat. Retry this read-only snapshot once,
      // without exposing partial names, if an update arrives during the fetch.
      for(let attempt=0;attempt<2;attempt++){
        this.guard(scope);const catalog=this.folders.creationCatalog(this.owner),revision=this.revision;
        if(!catalog.ids.includes(folderId))throw new Error('文件夹已不在当前目录');
        const folder=renameFolderSnapshot(await this.client.request('getChatFolder',{chat_folder_id:folderId}));this.guard(scope);
        const title=asObject(asObject(folder.name).text).text;if(title!==expectedName)throw new Error('文件夹名称已变化，请返回目录重新选择');
        const entries=folderFixedEntries(folder),rows:FolderFixedRow[]=[];this.reading=new Set(entries.map(entry=>entry.chatId));
        for(let offset=0;offset<entries.length;offset+=6){
          const batch=entries.slice(offset,offset+6),values=await Promise.all(batch.map(async entry=>{
            try{return readableChat(await this.client.request('getChat',{chat_id:entry.chatId}),entry);}
            catch(_){return readableChat({'@type':'error'},entry);}
          }));this.guard(scope);rows.push(...values);
        }
        const reread=renameFolderSnapshot(await this.client.request('getChatFolder',{chat_folder_id:folderId}));this.guard(scope);await this.account(scope);const after=this.folders.creationCatalog(this.owner);
        if(JSON.stringify(catalog)!==JSON.stringify(after)||JSON.stringify(folder)!==JSON.stringify(reread)||revision!==this.revision){if(attempt===0)continue;throw new Error('读取期间固定名单或会话来源持续变化，请稍后刷新');}
        const counts:FolderFixedCounts={pinned:0,included:0,excluded:0};rows.forEach(row=>counts[row.kind]++);
        const sources=rows.some(row=>!row.known||row.protected)?[0]:rows.map(row=>row.chatId);
        this.state={...this.state,title:String(title),shared:folder.is_shareable===true,received:true,rows,counts,sources,error:''};return;
      }
    }catch(error){if(this.owns(scope)){this.state={...emptyFolderFixed(scope),active:true,folderId,sources:[0],error:error instanceof Error?error.message:'固定名单暂无法读取'};}}
    finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
  }
  close(scope:number):void{if(scope===this.state.scope){this.state=emptyFolderFixed(scope+1);this.owner=0;this.reading.clear();this.changed();}}
  suspend():void{this.close(this.state.scope);}
  stop():void{if(!this.stopped){this.suspend();this.stopped=true;this.unsubscribe();this.listeners.clear();}}
}
