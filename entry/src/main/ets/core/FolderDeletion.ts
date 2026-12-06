import { asObject } from './Models';
import type { TdObject } from './Models';
import { TdClient } from './TdClient';
import { ChatFolders } from './ChatFolders';
import { renameFolderSnapshot, validFolderRename } from './FolderRename';
import { decodeFolderRules } from './FolderRules';
import type { FolderRules } from './FolderRules';
export interface FolderDeletionSnapshot {scope:number;active:boolean;folderId:number;title:string;rules?:FolderRules;loading:boolean;busy:boolean;status:string;error:string;}
export function emptyFolderDeletion(scope:number=0):FolderDeletionSnapshot{return {scope,active:false,folderId:0,title:'',loading:false,busy:false,status:'idle',error:''};}
interface Source {folder:TdObject;ids:number[];catalog:number;revision:number;}
interface Plan {source:Source;at:number;}
export class FolderDeletion {
  private state:FolderDeletionSnapshot=emptyFolderDeletion();
  private source?:Source;
  private plan?:Plan;
  private owner:number=0;
  private mode:boolean;
  private revision:number=0;
  private mutating:boolean=false;
  private stopped:boolean=false;
  private client:TdClient;
  private folders:ChatFolders;
  private allowed:()=>boolean;
  private now:()=>number;
  private listeners=new Set<()=>void>();
  private unsubscribe:()=>void;
  constructor(client:TdClient,folders:ChatFolders,allowed:()=>boolean,now:()=>number=Date.now){
    this.client=client;this.folders=folders;this.allowed=allowed;this.now=now;this.mode=client.synthetic;
    this.unsubscribe=client.subscribe(update=>{
      if(update['@type']==='updateAuthorizationState'&&asObject(update.authorization_state)['@type']!=='authorizationStateReady'){this.suspend();return;}
      if(update['@type']==='updateChatFolders'){++this.revision;if(this.state.active&&!this.state.loading&&!this.state.busy&&['ready','review'].includes(this.state.status)){this.plan=undefined;this.state.status='stale';this.state.error='文件夹目录已变化，请返回重新读取';this.changed();}}
    });
  }
  subscribe(listener:()=>void):()=>void{this.listeners.add(listener);return()=>this.listeners.delete(listener);}
  snapshot():FolderDeletionSnapshot{return {...this.state,rules:this.state.rules?{...this.state.rules,includeKinds:this.state.rules.includeKinds.slice(),excludeKinds:this.state.rules.excludeKinds.slice()}:undefined};}
  private changed():void{if(!this.stopped)this.listeners.forEach(fn=>fn());}
  private owns(scope:number):boolean{return !this.stopped&&this.state.active&&this.state.scope===scope;}
  private guard(scope:number):void{if(!this.owns(scope)||!this.allowed()||this.mode!==this.client.synthetic)throw new Error('移除页面或授权已变化');}
  private async account(scope:number):Promise<void>{this.guard(scope);const me=await this.client.request('getMe');this.guard(scope);if(me['@type']!=='user'||typeof me.id!=='number'||!Number.isSafeInteger(me.id)||me.id<=0||this.owner&&this.owner!==me.id){this.suspend();throw new Error('账号无法确认');}this.owner=me.id;}
  private async fresh(scope:number):Promise<Source>{
    await this.account(scope);const catalog=this.folders.creationCatalog(this.owner),revision=this.revision;
    if(!catalog.ids.includes(this.state.folderId))throw new Error('此文件夹已不在目录中');
    const folder=renameFolderSnapshot(await this.client.request('getChatFolder',{chat_folder_id:this.state.folderId}));this.guard(scope);await this.account(scope);
    if(JSON.stringify(catalog)!==JSON.stringify(this.folders.creationCatalog(this.owner))||revision!==this.revision)throw new Error('读取期间文件夹目录已变化');
    return {folder,ids:catalog.ids,catalog:catalog.revision,revision};
  }
  async open(folderId:number,expectedName:string):Promise<void>{
    if(this.stopped||this.mutating||!this.allowed()||this.mode!==this.client.synthetic||!Number.isInteger(folderId)||folderId<=0||folderId>2147483647||!validFolderRename(expectedName))throw new Error('当前不能移除此文件夹');
    const scope=this.state.scope+1;this.owner=0;this.source=undefined;this.plan=undefined;this.state={...emptyFolderDeletion(scope),active:true,folderId,loading:true};this.changed();
    try{const source=await this.fresh(scope);this.guard(scope);if(asObject(asObject(source.folder.name).text).text!==expectedName)throw new Error('文件夹名称已变化');this.state.title=expectedName;this.state.rules=decodeFolderRules(source.folder);if(source.folder.is_shareable)throw new Error('共享文件夹的移除与退出范围暂不支持');this.source=source;this.state.status='ready';}
    catch(error){if(this.owns(scope)){this.state.status='unavailable';this.state.error=error instanceof Error?error.message:'完整移除来源无法确认';}}
    finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
  }
  async review(scope:number):Promise<void>{
    this.guard(scope);const source=this.source;if(!source||this.state.status!=='ready'||this.state.loading||this.state.busy)throw new Error('请先重新读取移除范围');this.state.busy=true;this.state.error='';this.changed();
    try{const actual=await this.fresh(scope);this.guard(scope);if(JSON.stringify(actual)!==JSON.stringify(source)||actual.folder.is_shareable)throw new Error('文件夹完整配置已变化');this.plan={source:actual,at:this.now()};this.state.status='review';}
    catch(error){if(this.owns(scope)){this.plan=undefined;this.state.status='stale';this.state.error=error instanceof Error?error.message:'移除范围无法确认';}}
    finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  cancelReview(scope:number):void{this.guard(scope);if(this.state.busy||this.state.status!=='review')return;this.plan=undefined;this.state.status='ready';this.changed();}
  async confirm(scope:number):Promise<void>{
    this.guard(scope);const plan=this.plan,folderId=this.state.folderId;if(!plan||this.state.status!=='review'||this.state.loading||this.state.busy||this.mutating)throw new Error('请重新核对移除范围');
    this.mutating=true;this.state.busy=true;this.state.error='';this.changed();let dispatched=false;
    try{
      const actual=await this.fresh(scope);this.guard(scope);
      if(this.plan!==plan||JSON.stringify(actual)!==JSON.stringify(plan.source)||actual.folder.is_shareable||this.now()<plan.at||this.now()-plan.at>60000)throw new Error('配置、账号或确认时间已变化');
      // Deliberately fixed empty vector: never request leaving any chat.
      dispatched=true;const result=await this.client.request('deleteChatFolder',{chat_folder_id:folderId,leave_chat_ids:[]});this.guard(scope);
      if(result['@type']!=='ok')throw new Error('移除回执无法确认');
      const revision=this.revision;await this.account(scope);const after=this.folders.creationCatalog(this.owner),remaining=plan.source.ids.filter(id=>id!==folderId);
      if(revision!==this.revision||after.revision<=plan.source.catalog||JSON.stringify(after.ids)!==JSON.stringify(remaining))throw new Error('完整目录未确认仅移除目标文件夹');
      this.plan=undefined;this.source=undefined;this.state.status='removed';
    }catch(_){if(this.owns(scope)){this.plan=undefined;this.state.status=dispatched?'unconfirmed':'stale';this.state.error=dispatched?'移除可能已提交，当前目录结果未确认。请返回刷新，不会自动重试。':'完整配置、账号或确认时间已变化，请返回重新读取';}}
    finally{this.mutating=false;if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  close(scope:number):void{if(scope===this.state.scope){this.state=emptyFolderDeletion(scope+1);this.source=undefined;this.plan=undefined;this.owner=0;this.changed();}}
  suspend():void{this.close(this.state.scope);}
  stop():void{if(!this.stopped){this.suspend();this.stopped=true;this.unsubscribe();this.listeners.clear();}}
}
