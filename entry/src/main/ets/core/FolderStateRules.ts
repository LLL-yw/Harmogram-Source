import { asObject } from './Models';
import type { TdObject } from './Models';
import { TdClient } from './TdClient';
import { ChatFolders, decodeFolderInfo } from './ChatFolders';
import { renameFolderSnapshot, validFolderRename } from './FolderRename';
import { decodeFolderRules } from './FolderRules';
import type { FolderRules } from './FolderRules';
export interface FolderStateSnapshot {
  scope:number; active:boolean; folderId:number; title:string; loading:boolean; busy:boolean; status:string;
  muted:boolean; read:boolean; archived:boolean; dirty:boolean; rules?:FolderRules; error:string;
}
export function emptyFolderState(scope:number=0):FolderStateSnapshot{return {scope,active:false,folderId:0,title:'',loading:false,busy:false,status:'idle',muted:false,read:false,archived:false,dirty:false,error:''};}
const includes=['include_contacts','include_non_contacts','include_bots','include_groups','include_channels'];
export function stateFolderConfiguration(value:unknown,muted:boolean,read:boolean,archived:boolean):TdObject{
  const folder=renameFolderSnapshot(value);
  if([muted,read,archived].some(flag=>typeof flag!=='boolean'))throw new Error('状态规则无效');
  if(folder.is_shareable)throw new Error('共享文件夹不支持这些状态筛选');
  if(!includes.some(key=>folder[key]===true)&&!(folder.pinned_chat_ids as number[]).length&&!(folder.included_chat_ids as number[]).length)throw new Error('文件夹范围为空，暂不能编辑状态规则');
  if(includes.every(key=>folder[key]===true)&&archived&&!read&&!muted)throw new Error('此组合与主聊天列表相同，请调整筛选');
  return {...folder,exclude_muted:muted,exclude_read:read,exclude_archived:archived};
}
interface Readback {folder:TdObject; revision:number; catalog:number; limit:number;}
interface StatePlan {source:Readback; expected:TdObject; at:number;}
export class FolderStateRules {
  private state:FolderStateSnapshot=emptyFolderState();
  private source?:Readback;
  private plan?:StatePlan;
  private owner:number=0;
  private revision:number=0;
  private mode:boolean;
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
      if(update['@type']==='updateChatFolders'){++this.revision;if(this.state.active&&!this.state.loading&&!this.state.busy&&['editing','review'].includes(this.state.status)){this.plan=undefined;this.state.status='stale';this.state.error='文件夹目录已变化，请返回重新读取';this.changed();}}
    });
  }
  subscribe(listener:()=>void):()=>void{this.listeners.add(listener);return()=>this.listeners.delete(listener);}
  snapshot():FolderStateSnapshot{return {...this.state,rules:this.state.rules?{...this.state.rules,includeKinds:this.state.rules.includeKinds.slice(),excludeKinds:this.state.rules.excludeKinds.slice()}:undefined};}
  private changed():void{if(!this.stopped)this.listeners.forEach(fn=>fn());}
  private owns(scope:number):boolean{return !this.stopped&&this.state.active&&this.state.scope===scope;}
  private guard(scope:number):void{if(!this.owns(scope)||!this.allowed()||this.mode!==this.client.synthetic)throw new Error('状态规则页面或授权已变化');}
  private async account(scope:number):Promise<void>{
    this.guard(scope);const me=await this.client.request('getMe');this.guard(scope);
    if(me['@type']!=='user'||typeof me.id!=='number'||!Number.isSafeInteger(me.id)||me.id<=0||this.owner&&this.owner!==me.id){this.suspend();throw new Error('账号来源无法确认');}this.owner=me.id;
  }
  private async fresh(scope:number):Promise<Readback>{
    await this.account(scope);const before=this.folders.creationCatalog(this.owner),revision=this.revision;
    if(!before.ids.includes(this.state.folderId))throw new Error('文件夹已不在当前目录');
    const values=await Promise.all([this.client.request('getChatFolder',{chat_folder_id:this.state.folderId}),this.client.request('getOption',{name:'chat_folder_chosen_chat_count_max'})]);this.guard(scope);
    const folder=renameFolderSnapshot(values[0]),option=values[1],raw=option.value;
    if(option['@type']!=='optionValueInteger'||typeof raw!=='string'||!/^(0|[1-9]\d{0,3})$/.test(raw)||Number(raw)>1000)throw new Error('固定名单数量限制无法确认');
    const limit=Number(raw),pinned=folder.pinned_chat_ids as number[],included=folder.included_chat_ids as number[],excluded=folder.excluded_chat_ids as number[];
    // No secret-chat classification or list editing in this first version: conservative bound.
    if(pinned.length+included.length>limit||excluded.length>limit)throw new Error('现有固定名单超出首版可核对范围，暂不能编辑状态规则');
    await this.account(scope);const after=this.folders.creationCatalog(this.owner);
    if(JSON.stringify(before)!==JSON.stringify(after)||revision!==this.revision)throw new Error('读取期间文件夹目录已变化');
    return {folder,revision,catalog:after.revision,limit};
  }
  async open(folderId:number,expectedName:string):Promise<void>{
    if(this.stopped||this.mutating||!this.allowed()||this.mode!==this.client.synthetic||!Number.isInteger(folderId)||folderId<=0||folderId>2147483647||!validFolderRename(expectedName))throw new Error('当前不能编辑此文件夹状态规则');
    const scope=this.state.scope+1;this.owner=0;this.source=undefined;this.plan=undefined;this.state={...emptyFolderState(scope),active:true,folderId,loading:true};this.changed();
    try{
      const source=await this.fresh(scope);this.guard(scope);const title=asObject(asObject(source.folder.name).text).text;
      if(title!==expectedName)throw new Error('文件夹名称已变化');
      this.state.title=String(title);this.state.rules=decodeFolderRules(source.folder);this.state.muted=source.folder.exclude_muted===true;this.state.read=source.folder.exclude_read===true;this.state.archived=source.folder.exclude_archived===true;
      stateFolderConfiguration(source.folder,this.state.muted,this.state.read,this.state.archived);this.source=source;this.state.status='editing';
    }catch(error){if(this.owns(scope)){this.state.status='unavailable';this.state.error=error instanceof Error?error.message:'完整规则无法读取';}}
    finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
  }
  set(scope:number,muted:boolean,read:boolean,archived:boolean):void{
    if(!this.owns(scope)||!this.allowed()||this.mode!==this.client.synthetic||this.state.loading||this.state.busy||!this.source||!['editing','review'].includes(this.state.status))return;
    if([muted,read,archived].some(flag=>typeof flag!=='boolean'))throw new Error('状态规则无效');
    if(muted===this.state.muted&&read===this.state.read&&archived===this.state.archived)return;
    this.state.muted=muted;this.state.read=read;this.state.archived=archived;this.state.dirty=muted!==this.source.folder.exclude_muted||read!==this.source.folder.exclude_read||archived!==this.source.folder.exclude_archived;this.state.status='editing';this.state.error='';this.plan=undefined;this.changed();
  }
  edit(scope:number):void{this.guard(scope);if(this.state.busy||this.state.status!=='review')return;this.plan=undefined;this.state.status='editing';this.changed();}
  async review(scope:number):Promise<void>{
    this.guard(scope);const source=this.source;if(!source||!this.state.dirty||this.state.status!=='editing'||this.state.busy||this.state.loading)throw new Error('请先调整状态规则');
    const expected=stateFolderConfiguration(source.folder,this.state.muted,this.state.read,this.state.archived);this.state.busy=true;this.state.error='';this.changed();
    try{const current=await this.fresh(scope);this.guard(scope);if(JSON.stringify(current)!==JSON.stringify(source))throw new Error('完整配置或数量限制已变化');this.plan={source:current,expected,at:this.now()};this.state.status='review';}
    catch(error){if(this.owns(scope)){this.plan=undefined;this.state.status='stale';this.state.error=error instanceof Error?error.message:'规则无法确认';}}
    finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  async confirm(scope:number):Promise<void>{
    this.guard(scope);const plan=this.plan;if(!plan||this.state.status!=='review'||this.state.loading||this.state.busy||this.mutating)throw new Error('请重新核对状态规则');
    this.mutating=true;this.state.busy=true;this.state.error='';this.changed();let dispatched=false;
    try{
      const current=await this.fresh(scope);this.guard(scope);
      if(this.plan!==plan||JSON.stringify(current)!==JSON.stringify(plan.source)||this.now()<plan.at||this.now()-plan.at>60000)throw new Error('配置、账号或确认时间已变化');
      dispatched=true;const response=await this.client.request('editChatFolder',{chat_folder_id:this.state.folderId,folder:plan.expected});this.guard(scope);const info=decodeFolderInfo(response);
      if(!info||info.id!==this.state.folderId||info.name!==this.state.title||response.is_shareable!==plan.expected.is_shareable||response.color_id!==plan.expected.color_id)throw new Error('状态规则回执无法确认');
      const actual=await this.fresh(scope);this.guard(scope);
      if(JSON.stringify(actual.folder)!==JSON.stringify(plan.expected))throw new Error('完整配置回读不一致');
      this.source=actual;this.plan=undefined;this.state.status='accepted';this.state.dirty=false;
    }catch(_){if(this.owns(scope)){this.plan=undefined;this.state.status=dispatched?'unconfirmed':'stale';this.state.error=dispatched?'状态修改可能已提交，完整结果未确认。请返回刷新，不会自动重试。':'完整规则、账号、限额或确认时间已变化，请返回重新读取';}}
    finally{this.mutating=false;if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  close(scope:number):void{if(scope===this.state.scope){this.state=emptyFolderState(scope+1);this.source=undefined;this.plan=undefined;this.owner=0;this.changed();}}
  suspend():void{this.close(this.state.scope);}
  stop():void{if(!this.stopped){this.suspend();this.stopped=true;this.unsubscribe();this.listeners.clear();}}
}
