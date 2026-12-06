import { asObject } from './Models';
import type { TdObject } from './Models';
import { TdClient } from './TdClient';
import { ChatFolders, decodeFolderInfo } from './ChatFolders';
import type { FolderCatalogProof } from './ChatFolders';
import { renameFolderSnapshot, validFolderRename } from './FolderRename';
import { FolderSubmissionJournal } from './FolderSubmissionJournal';
import type { FolderSubmissionOwner, FolderSubmissionMarker } from './FolderSubmissionJournal';

export interface FolderCreationSnapshot {
  scope: number; active: boolean; identified: boolean; loading: boolean; busy: boolean; status: string;
  name: string; groups: boolean; channels: boolean; folderId: number; count: number; limit: number; error: string;
}
export function emptyFolderCreation(scope: number = 0): FolderCreationSnapshot {
  return { scope, active:false, identified:false, loading:false, busy:false, status:'idle', name:'', groups:false, channels:false, folderId:0, count:0, limit:0, error:'' };
}
export function validFolderCreationName(value: string): boolean {
  return validFolderRename(value) && value === value.trim() && !/\s/.test(value.replace(/ /g,'')) && !/ {2}|[\u0080-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/.test(value) && !Array.from(value).some(ch => ch.length === 1 && ch.charCodeAt(0) >= 0xd800 && ch.charCodeAt(0) <= 0xdfff);
}
// First version deliberately exposes only two type rules, with no fixed chat lists or sharing.
export function newFolderConfiguration(name: string, groups: boolean, channels: boolean): TdObject {
  if (!validFolderCreationName(name) || typeof groups !== 'boolean' || typeof channels !== 'boolean' || !groups && !channels) throw new Error('请输入1至12字名称，并至少选择群组或频道');
  return { '@type':'chatFolder', name:{ '@type':'chatFolderName',text:{ '@type':'formattedText',text:name,entities:[] },animate_custom_emoji:false },icon:null,color_id:-1,is_shareable:false,pinned_chat_ids:[],included_chat_ids:[],excluded_chat_ids:[],exclude_muted:false,exclude_read:false,exclude_archived:false,include_contacts:false,include_non_contacts:false,include_bots:false,include_groups:groups,include_channels:channels };
}
interface Access { catalog: FolderCatalogProof; limit: number; chosenLimit: number; }
interface Plan { folder: TdObject; access: Access; at: number; }
interface Recovery { marker?: FolderSubmissionMarker; revision: number; at: number; }
const sameMarker = (left: FolderSubmissionMarker | undefined, right: FolderSubmissionMarker | undefined): boolean => JSON.stringify(left) === JSON.stringify(right);
function optionLimit(value: TdObject, maximum: number): number {
  const raw = value.value;
  if (value['@type'] !== 'optionValueInteger' || typeof raw !== 'string' || !/^(0|[1-9]\d{0,9})$/.test(raw) || Number(raw) > maximum) throw new Error('文件夹数量限制暂无法确认');
  return Number(raw);
}
export class FolderCreation {
  private state: FolderCreationSnapshot = emptyFolderCreation();
  private owner?: FolderSubmissionOwner;
  private marker?: FolderSubmissionMarker;
  private plan?: Plan;
  private recovery?: Recovery;
  private uncertain = new Set<string>();
  private mutating: boolean = false;
  private stopped: boolean = false;
  private mode: boolean;
  private client: TdClient;
  private folders: ChatFolders;
  private journal?: FolderSubmissionJournal;
  private allowed: () => boolean;
  private now: () => number;
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  constructor(client: TdClient, folders: ChatFolders, allowed: () => boolean, journal?: FolderSubmissionJournal, now: () => number = Date.now) {
    this.client=client;this.folders=folders;this.allowed=allowed;this.journal=journal;this.now=now;this.mode=client.synthetic;
    this.unsubscribe=client.subscribe(update=>{
      if(update['@type']==='updateAuthorizationState' && asObject(update.authorization_state)['@type']!=='authorizationStateReady'){this.suspend();return;}
      if(update['@type']==='updateChatFolders' && this.state.active && !this.mutating && !this.state.loading){
        this.plan=undefined;this.recovery=undefined;
        if(this.state.status==='recovery-review')this.state.status='unconfirmed';
        else if(['editing','review'].includes(this.state.status))this.state.status='stale';
        this.state.error='文件夹目录已变化，请返回目录重新核对';this.changed();
      }
    });
  }
  subscribe(listener:()=>void):()=>void{this.listeners.add(listener);return()=>this.listeners.delete(listener);}
  snapshot():FolderCreationSnapshot{return{...this.state};}
  private changed():void{if(!this.stopped)this.listeners.forEach(listener=>listener());}
  private owns(scope:number):boolean{return !this.stopped&&this.state.active&&this.state.scope===scope;}
  private guard(scope:number):void{if(!this.owns(scope)||!this.allowed()||this.mode!==this.client.synthetic)throw new Error('文件夹创建页面或授权状态已变化');}
  private ownerKey(owner:FolderSubmissionOwner):string{return `${owner.mode}:${owner.userId}`;}
  private async account(scope:number):Promise<FolderSubmissionOwner>{
    this.guard(scope);const user=await this.client.request('getMe');this.guard(scope);
    if(user['@type']!=='user'||typeof user.id!=='number'||!Number.isSafeInteger(user.id)||user.id<=0){this.suspend();throw new Error('当前账号无法确认');}
    const owner:FolderSubmissionOwner={mode:this.mode?'demo':'live',userId:user.id};
    if(this.owner&&(this.owner.userId!==owner.userId||this.owner.mode!==owner.mode)){this.suspend();throw new Error('账号已变化');}
    return owner;
  }
  private async access(scope:number):Promise<Access>{
    const owner=await this.account(scope),before=this.folders.creationCatalog(owner.userId);
    const values=await Promise.all([this.client.request('getOption',{name:'chat_folder_count_max'}),this.client.request('getOption',{name:'chat_folder_chosen_chat_count_max'})]);this.guard(scope);
    const limit=optionLimit(values[0],100),chosenLimit=optionLimit(values[1],1000);
    await this.account(scope);const after=this.folders.creationCatalog(owner.userId);
    if(JSON.stringify(before)!==JSON.stringify(after))throw new Error('文件夹目录已变化');
    if(after.ids.length>=limit)throw new Error('已达到当前账号的文件夹数量上限');
    return {catalog:after,limit,chosenLimit};
  }
  private freshPlan(scope:number,plan:Plan,access:Access):void{
    this.guard(scope);
    if(this.plan!==plan||JSON.stringify(access)!==JSON.stringify(plan.access)||this.now()<plan.at||this.now()-plan.at>60000)throw new Error('数量限制、目录或确认时间已变化，请重新核对');
  }
  async open():Promise<void>{
    if(this.stopped||this.mutating||!this.allowed()||this.mode!==this.client.synthetic)throw new Error('当前不能创建文件夹');
    const scope=this.state.scope+1;this.owner=undefined;this.marker=undefined;this.plan=undefined;this.recovery=undefined;
    this.state={...emptyFolderCreation(scope),active:true,loading:true};this.changed();
    try{
      const owner=await this.account(scope);this.guard(scope);this.owner=owner;this.state.identified=true;
      if(!this.journal)throw new Error('文件夹提交保护存储不可用，暂不能创建');
      const marker=await this.journal.load(owner);this.guard(scope);await this.account(scope);this.marker=marker;
      if(marker||this.uncertain.has(this.ownerKey(owner))){this.state.status='unconfirmed';this.state.error='此前创建结果未确认，请先返回检查目录。不会按同名自动重试。';this.folders.creationCatalog(owner.userId);return;}
      const access=await this.access(scope);this.guard(scope);this.state.count=access.catalog.ids.length;this.state.limit=access.limit;this.state.status='editing';
    }catch(error){if(this.owns(scope)){this.state.status='unavailable';this.state.error=error instanceof Error?error.message:'创建来源读取失败';}}
    finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
  }
  private editable(scope:number):void{this.guard(scope);if(this.state.loading||this.state.busy||!['editing','review'].includes(this.state.status))throw new Error('当前不能编辑文件夹');}
  setName(scope:number,name:string):void{
    if(!this.owns(scope)||!this.allowed()||this.mode!==this.client.synthetic||this.state.loading||this.state.busy||!['editing','review'].includes(this.state.status)||typeof name!=='string'||name.length>48||name===this.state.name)return;
    this.state.name=name;this.plan=undefined;this.state.status='editing';this.state.error='';this.changed();
  }
  setKinds(scope:number,groups:boolean,channels:boolean):void{
    if(!this.owns(scope)||!this.allowed()||this.mode!==this.client.synthetic||this.state.loading||this.state.busy||!['editing','review'].includes(this.state.status))return;
    if(typeof groups!=='boolean'||typeof channels!=='boolean')throw new Error('范围无效');
    if(groups===this.state.groups&&channels===this.state.channels)return;
    this.state.groups=groups;this.state.channels=channels;this.plan=undefined;this.state.status='editing';this.state.error='';this.changed();
  }
  edit(scope:number):void{this.editable(scope);this.plan=undefined;this.state.status='editing';this.changed();}
  async review(scope:number):Promise<void>{
    this.editable(scope);const folder=newFolderConfiguration(this.state.name,this.state.groups,this.state.channels);this.state.busy=true;this.state.error='';this.changed();
    try{const access=await this.access(scope);this.guard(scope);this.plan={folder,access,at:this.now()};this.state.count=access.catalog.ids.length;this.state.limit=access.limit;this.state.status='review';}
    catch(error){if(this.owns(scope)){this.plan=undefined;this.state.status='stale';this.state.error=error instanceof Error?error.message:'创建范围无法确认';}}
    finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  private unknown(owner:FolderSubmissionOwner,dispatched:boolean):void{
    this.uncertain.add(this.ownerKey(owner));this.plan=undefined;this.recovery=undefined;
    this.state.name='';this.state.groups=false;this.state.channels=false;this.state.folderId=0;this.state.status='unconfirmed';
    this.state.error=dispatched?'创建可能已提交，完整结果未确认。请返回检查目录，不会自动重试。':'本次尚未派发；本地提交保护需要检查，请先返回目录核对。';
  }
  async confirm(scope:number):Promise<void>{
    this.guard(scope);const plan=this.plan,owner=this.owner;
    if(!plan||!owner||!this.journal||this.state.status!=='review'||this.state.busy||this.state.loading||this.mutating)throw new Error('请重新核对文件夹');
    let protecting=false,dispatched=false;this.mutating=true;this.state.busy=true;this.state.error='';this.changed();
    try{
      this.freshPlan(scope,plan,await this.access(scope));
      protecting=true;this.uncertain.add(this.ownerKey(owner));
      const reserved=await this.journal.reserve(owner,this.now());this.guard(scope);this.marker=reserved;
      this.freshPlan(scope,plan,await this.access(scope));
      const pending=await this.journal.load(owner);this.guard(scope);
      if(!sameMarker(pending,reserved))throw new Error('提交保护已变化');
      await this.account(scope);this.freshPlan(scope,plan,{...plan.access,catalog:this.folders.creationCatalog(owner.userId)});
      dispatched=true;const result=await this.client.request('createChatFolder',{folder:plan.folder});this.guard(scope);
      const info=decodeFolderInfo(result);
      if(!info||plan.access.catalog.ids.includes(info.id)||info.name!==this.state.name||result.is_shareable!==false||result.color_id!==-1||result.has_my_invite_links!==false)throw new Error('文件夹创建回执无法确认');
      const returnedName=renameFolderSnapshot({...plan.folder,name:result.name});
      if(JSON.stringify(returnedName)!==JSON.stringify(plan.folder))throw new Error('名称回执不一致');
      await this.account(scope);const before=this.folders.creationCatalog(owner.userId);
      if(!before.ids.includes(info.id))throw new Error('新文件夹目录尚未确认');
      const actual=renameFolderSnapshot(await this.client.request('getChatFolder',{chat_folder_id:info.id}));this.guard(scope);await this.account(scope);
      if(JSON.stringify(before)!==JSON.stringify(this.folders.creationCatalog(owner.userId))||JSON.stringify(actual)!==JSON.stringify(plan.folder))throw new Error('完整配置尚未回读一致');
      await this.journal.clear(owner,reserved);this.guard(scope);
      this.uncertain.delete(this.ownerKey(owner));this.marker=undefined;this.plan=undefined;this.state.folderId=info.id;this.state.status='created';this.state.error='';
    }catch(error){if(this.owns(scope)){if(protecting)this.unknown(owner,dispatched);else{this.plan=undefined;this.state.status='editing';this.state.error=error instanceof Error?error.message:'创建检查失败';}}}
    finally{this.mutating=false;if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  async reviewRecovery(scope:number):Promise<void>{
    this.guard(scope);if(!this.owner||!this.journal||this.state.status!=='unconfirmed'||this.state.loading||this.state.busy||this.mutating)throw new Error('请先检查目录');
    this.state.busy=true;this.state.error='';this.changed();
    try{
      const owner=await this.account(scope),actual=await this.journal.load(owner);this.guard(scope);await this.account(scope);
      const catalog=this.folders.creationCatalog(owner.userId);
      if(actual&&!sameMarker(this.marker,actual)){this.marker=actual;throw new Error('保护记录已重新读取，请再次检查目录后核对解除');}
      this.recovery={marker:actual,revision:catalog.revision,at:this.now()};this.state.status='recovery-review';
    }catch(error){if(this.owns(scope))this.state.error=error instanceof Error?error.message:'无法核对提交保护';}
    finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  cancelRecovery(scope:number):void{this.guard(scope);if(this.state.busy||this.state.status!=='recovery-review')return;this.recovery=undefined;this.state.status='unconfirmed';this.changed();}
  async confirmRecovery(scope:number):Promise<void>{
    this.guard(scope);const recovery=this.recovery,owner=this.owner;
    if(!recovery||!owner||!this.journal||this.state.status!=='recovery-review'||this.state.loading||this.state.busy||this.mutating)throw new Error('请重新检查目录后核对解除');
    this.mutating=true;this.state.busy=true;this.changed();
    try{
      await this.account(scope);const actual=await this.journal.load(owner);this.guard(scope);await this.account(scope);
      if(!sameMarker(actual,recovery.marker)||this.folders.creationCatalog(owner.userId).revision!==recovery.revision||this.now()<recovery.at||this.now()-recovery.at>60000){this.marker=actual;throw new Error('账号、目录、保护记录或确认时间已变化');}
      if(actual)await this.journal.clear(owner,actual);this.guard(scope);
      this.uncertain.delete(this.ownerKey(owner));this.marker=undefined;this.recovery=undefined;this.state.status='recovered';this.state.error='';
    }catch(error){if(this.owns(scope)){this.recovery=undefined;this.state.status='unconfirmed';this.state.error=error instanceof Error?error.message:'清理未确认，请重新检查';}}
    finally{this.mutating=false;if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  close(scope:number):void{if(scope===this.state.scope){this.owner=undefined;this.marker=undefined;this.plan=undefined;this.recovery=undefined;this.state=emptyFolderCreation(scope+1);this.changed();}}
  suspend():void{this.close(this.state.scope);}
  stop():void{if(!this.stopped){this.suspend();this.stopped=true;this.unsubscribe();this.listeners.clear();this.uncertain.clear();}}
}
