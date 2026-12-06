import {asObject} from './Models';
import type {TdObject} from './Models';
import {TdClient} from './TdClient';
import {ChatFolders} from './ChatFolders';
import {renameFolderSnapshot,validFolderRename} from './FolderRename';
import {folderFixedEntries,readableChat} from './FolderFixedChats';
import type {FolderFixedRow} from './FolderFixedChats';

export interface InviteLink {url:string;name:string;ids:number[];}
export interface FolderInviteRow {scope:number;key:number;name:string;count:number;}
export interface FolderInviteSnapshot {scope:number;active:boolean;folderId:number;title:string;loading:boolean;received:boolean;rows:FolderInviteRow[];selected:number;link:string;chats:FolderFixedRow[];sources:number[];error:string;}
export interface InviteRead {owner:number;folderId:number;catalogRevision:number;folder:TdObject;title:string;links:InviteLink[];chats:FolderFixedRow[];sources:number[];metadata:string;}
export function emptyFolderInvites(scope:number=0):FolderInviteSnapshot{return {scope,active:false,folderId:0,title:'',loading:false,received:false,rows:[],selected:0,link:'',chats:[],sources:[],error:''};}
// Only read links created by this account. Never create, edit, revoke, open or
// join a link here. Opaque URLs remain private until an explicit fresh detail read.
export function decodeFolderInviteLinks(raw:TdObject):InviteLink[]{
 if(raw['@type']!=='chatFolderInviteLinks'||!Array.isArray(raw.invite_links)||raw.invite_links.length>100)throw new Error('邀请链接列表无法核对');
 const seen=new Set<string>();
 return raw.invite_links.map(value=>{
  const item=asObject(value),url=item.invite_link,name=item.name,ids=item.chat_ids;
  if(item['@type']!=='chatFolderInviteLink'||typeof url!=='string'||!/^https:\/\/t\.me\/addlist\/[A-Za-z0-9_-]{1,128}$/.test(url)||seen.has(url)||typeof name!=='string'||Array.from(name).length>32||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(name)||!Array.isArray(ids)||ids.length>500||ids.some(id=>typeof id!=='number'||!Number.isSafeInteger(id)||id===0)||new Set(ids).size!==ids.length)throw new Error('邀请链接条目无法核对');
  seen.add(url);return {url,name,ids:ids.slice() as number[]};
 });
}
export function filterFolderInvites(rows:FolderInviteRow[],query:string):FolderInviteRow[]{
 if(typeof query!=='string'||query.length>80)return [];
 const needle=query.trim().toLocaleLowerCase();return rows.filter(row=>!needle||(row.name||'未命名链接').toLocaleLowerCase().includes(needle)).map(row=>({...row}));
}
export class FolderInviteLinks {
 private state=emptyFolderInvites();private data?:InviteRead;private owner=0;private tokenShown=false;private revision=0;private reading=new Set<number>();private stopped=false;private mode:boolean;
 private client:TdClient;private folders:ChatFolders;private allowed:()=>boolean;private listeners=new Set<()=>void>();private unsubscribe:()=>void;
 constructor(client:TdClient,folders:ChatFolders,allowed:()=>boolean){
  this.client=client;this.folders=folders;this.allowed=allowed;this.mode=client.synthetic;
  this.unsubscribe=client.subscribe(update=>{
   if(update['@type']==='updateAuthorizationState'&&asObject(update.authorization_state)['@type']!=='authorizationStateReady'){this.suspend();return;}
   if(!this.state.active)return;
   const chat=Number(update.chat_id??asObject(update.chat).id);
   if(update['@type']==='updateChatFolders'||this.reading.has(chat)&&['updateNewChat','updateChatTitle','updateChatHasProtectedContent'].includes(update['@type'])){
    ++this.revision;this.data=undefined;
    this.state={...this.state,title:'',received:false,rows:[],selected:0,link:'',chats:[],sources:[0],error:this.state.loading?'':'文件夹、链接来源或保护状态已变化，请刷新'};this.changed();
   }
  });
 }
 subscribe(fn:()=>void):()=>void{this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 snapshot():FolderInviteSnapshot{return {...this.state,rows:this.state.rows.map(row=>({...row})),chats:this.state.chats.map(row=>({...row})),sources:this.state.sources.slice()};}
 private changed():void{if(!this.stopped)this.listeners.forEach(fn=>fn());}
 private owns(scope:number):boolean{return !this.stopped&&this.state.active&&this.state.scope===scope;}
 private guard(scope:number):void{if(this.owns(scope)&&(!this.allowed()||this.mode!==this.client.synthetic))this.suspend();if(!this.owns(scope))throw new Error('邀请链接页面或授权已变化');}
 private async account(scope:number):Promise<void>{
  this.guard(scope);const me=await this.client.request('getMe');this.guard(scope);
  if(me['@type']!=='user'||typeof me.id!=='number'||!Number.isSafeInteger(me.id)||me.id<=0||this.owner&&this.owner!==me.id){this.suspend();throw new Error('账号来源无法确认');}this.owner=me.id;
 }
 private async read(scope:number,expectedName:string):Promise<InviteRead>{
  await this.account(scope);const catalog=this.folders.creationCatalog(this.owner),revision=this.revision,folderId=this.state.folderId;
  if(!catalog.ids.includes(folderId))throw new Error('文件夹不在当前目录');
  const folder=renameFolderSnapshot(await this.client.request('getChatFolder',{chat_folder_id:folderId}));this.guard(scope);
  const title=asObject(asObject(folder.name).text).text;
  if(title!==expectedName||folder.is_shareable!==true)throw new Error('文件夹不是当前可共享来源');
  const links=decodeFolderInviteLinks(await this.client.request('getChatFolderInviteLinks',{chat_folder_id:folderId}));this.guard(scope);
  const ids=Array.from(new Set(folderFixedEntries(folder).map(row=>row.chatId).concat(...links.map(link=>link.ids))));
  if(ids.length>500)throw new Error('链接来源超过本次核对范围');
  this.reading=new Set(ids);const chats:FolderFixedRow[]=[],metadata:unknown[]=[];
  for(let offset=0;offset<ids.length;offset+=6){
   const values=await Promise.all(ids.slice(offset,offset+6).map(async id=>{let raw:TdObject;try{raw=await this.client.request('getChat',{chat_id:id});}catch(_){raw={'@type':'error'};}const row=readableChat(raw,{chatId:id,kind:'included',rank:1});return {row,identity:row.known?asObject(raw.type):undefined};}));this.guard(scope);
   metadata.push(...values.map(value=>value.identity));chats.push(...values.map(value=>{const row=value.row;return row.chatKind==='secret'?{...row,title:'秘密来源暂不展示',known:false,protected:true}:row;}));
  }
  const linked=new Set(links.flatMap(link=>link.ids));
  if(chats.some(row=>linked.has(row.chatId)&&row.known&&row.chatKind==='private'))throw new Error('邀请链接含非群组或频道来源');
  const again=decodeFolderInviteLinks(await this.client.request('getChatFolderInviteLinks',{chat_folder_id:folderId}));this.guard(scope);
  const reread=renameFolderSnapshot(await this.client.request('getChatFolder',{chat_folder_id:folderId}));this.guard(scope);await this.account(scope);
  if(revision!==this.revision||JSON.stringify(catalog)!==JSON.stringify(this.folders.creationCatalog(this.owner))||JSON.stringify(folder)!==JSON.stringify(reread)||JSON.stringify(links)!==JSON.stringify(again))throw new Error('读取期间链接或来源变化');
  return {owner:this.owner,folderId,catalogRevision:catalog.revision,folder,title:String(title),links,chats,metadata:JSON.stringify(metadata),sources:chats.some(row=>row.protected||!row.known)?[0]:ids};
 }
 // Full read proof for trusted operation layers; never included in UI snapshots.
 async capture(scope:number):Promise<InviteRead>{
  this.guard(scope);if(this.state.loading||!this.state.received||!this.data)throw new Error('链接来源尚未核对');
  const proof=await this.read(scope,this.data.title);this.guard(scope);return proof;
 }
 async open(folderId:number,expectedName:string):Promise<void>{
  if(this.stopped||!this.allowed()||this.mode!==this.client.synthetic||!Number.isInteger(folderId)||folderId<=0||folderId>2147483647||!validFolderRename(expectedName))throw new Error('当前不能读取邀请链接');
  const scope=this.state.scope+1;this.owner=0;this.data=undefined;this.reading.clear();this.state={...emptyFolderInvites(scope),active:true,folderId,loading:true,sources:[0]};this.changed();
  try{
   let data:InviteRead;try{data=await this.read(scope,expectedName);}catch(_){this.guard(scope);data=await this.read(scope,expectedName);}this.guard(scope);
   this.data=data;this.state={...this.state,title:data.title,received:true,rows:data.links.map((link,index)=>({scope,key:index+1,name:link.name,count:link.ids.length})),sources:this.tokenShown?[0]:data.sources.slice(),error:''};
  }catch(_){if(this.owns(scope)){this.data=undefined;this.state={...emptyFolderInvites(scope),active:true,folderId,sources:[0],error:'账号、共享目录或完整链接来源无法核对，请刷新或返回目录'};}}
  finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
 }
 async select(scope:number,key:number):Promise<void>{
  this.guard(scope);if(this.state.loading||!this.state.received||!this.data||!Number.isInteger(key)||key<1||key>this.data.links.length)throw new Error('链接条目已失效');
  const original=this.data,chosen=original.links[key-1];this.state={...this.state,loading:true,selected:0,link:'',chats:[],sources:[0],error:''};this.changed();
  try{
   const data=await this.read(scope,original.title);this.guard(scope);
   if(JSON.stringify(original)!==JSON.stringify(data))throw new Error('链接或完整来源已经变化');
   this.data=data;this.tokenShown=true;this.state={...this.state,selected:key,link:chosen.url,chats:data.chats.filter(row=>chosen.ids.includes(row.chatId)),sources:[0]};
  }catch(_){if(this.owns(scope)){this.data=undefined;this.state={...emptyFolderInvites(scope),active:true,folderId:this.state.folderId,sources:[0],error:'链接或完整来源已经变化，请刷新重新读取'};}}
  finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
 }
 // Once a token is rendered, keep protection until this surface closes; a
 // reactive render must not race immediate native unprotection on list/refresh.
 list(scope:number):void{this.guard(scope);if(this.state.loading||!this.data)throw new Error('链接来源尚未核对');this.state={...this.state,selected:0,link:'',chats:[],sources:this.tokenShown?[0]:this.data.sources.slice()};this.changed();}
 close(scope:number):void{if(scope===this.state.scope){this.state=emptyFolderInvites(scope+1);this.owner=0;this.tokenShown=false;this.data=undefined;this.reading.clear();this.changed();}}
 suspend():void{this.close(this.state.scope);}
 stop():void{if(!this.stopped){this.suspend();this.stopped=true;this.unsubscribe();this.listeners.clear();}}
}
