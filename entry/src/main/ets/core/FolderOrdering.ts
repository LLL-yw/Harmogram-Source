import {asObject} from './Models';
import {TdClient} from './TdClient';
import {ChatFolders} from './ChatFolders';
import type {FolderOrderingProof} from './ChatFolders';
export interface FolderOrderItem {id:number;name:string;shared:boolean;}
export interface FolderOrderingSnapshot {scope:number;active:boolean;loading:boolean;busy:boolean;status:string;items:FolderOrderItem[];selected:number[];dirty:boolean;mainMustLead:boolean;error:string;}
export function emptyFolderOrdering(scope:number=0):FolderOrderingSnapshot{return {scope,active:false,loading:false,busy:false,status:'idle',items:[],selected:[],dirty:false,mainMustLead:false,error:''};}
export function orderWithMain(source:FolderOrderingProof):number[]{const ids=source.folders.map(v=>v.id);ids.splice(source.mainPosition,0,0);return ids;}
export function folderOrderArguments(source:FolderOrderingProof,selected:number[],premium:boolean):{chat_folder_ids:number[];main_chat_list_position:number}{
  const expected=source.folders.map(v=>v.id).concat(0);
  if(typeof premium!=='boolean'||!Array.isArray(selected)||selected.length!==expected.length||new Set(selected).size!==selected.length||selected.some(id=>typeof id!=='number'||!Number.isInteger(id)||id<0||id>2147483647||!expected.includes(id)))throw new Error('排序必须完整保留当前目录的所有文件夹与聊天入口');
  const position=selected.indexOf(0);if(!premium&&position!==0)throw new Error('当前排序权限要求聊天列表位于首位，请先上移“聊天”');
  return {chat_folder_ids:selected.filter(id=>id!==0),main_chat_list_position:position};
}
interface Source {catalog:FolderOrderingProof;premium:boolean;revision:number;}
interface Plan {source:Source;selected:number[];at:number;}
export class FolderOrdering {
  private state:FolderOrderingSnapshot=emptyFolderOrdering();
  private source?:Source;private plan?:Plan;private owner=0;private revision=0;private mode:boolean;private mutating=false;private stopped=false;
  private listeners=new Set<()=>void>();private unsubscribe:()=>void;
  private client:TdClient;private folders:ChatFolders;private allowed:()=>boolean;private now:()=>number;
  constructor(client:TdClient,folders:ChatFolders,allowed:()=>boolean,now:()=>number=Date.now){
    this.client=client;this.folders=folders;this.allowed=allowed;this.now=now;
    this.mode=client.synthetic;this.unsubscribe=client.subscribe(update=>{
      if(update['@type']==='updateAuthorizationState'&&asObject(update.authorization_state)['@type']!=='authorizationStateReady'){this.suspend();return;}
      if(update['@type']==='updateChatFolders'){++this.revision;if(this.state.active&&!this.state.loading&&!this.state.busy&&['editing','review'].includes(this.state.status)){this.plan=undefined;this.state.status='stale';this.state.error='目录已变化，请返回重新读取排序';this.changed();}}
    });
  }
  subscribe(fn:()=>void):()=>void{this.listeners.add(fn);return()=>this.listeners.delete(fn);}
  snapshot():FolderOrderingSnapshot{return {...this.state,items:this.state.items.map(v=>({...v})),selected:this.state.selected.slice()};}
  private changed():void{if(!this.stopped)this.listeners.forEach(fn=>fn());}
  private owns(scope:number):boolean{return !this.stopped&&this.state.active&&this.state.scope===scope;}
  private guard(scope:number):void{if(!this.owns(scope)||!this.allowed()||this.mode!==this.client.synthetic)throw new Error('排序页面或授权状态已变化');}
  private async account(scope:number):Promise<void>{this.guard(scope);const me=await this.client.request('getMe');this.guard(scope);if(me['@type']!=='user'||typeof me.id!=='number'||!Number.isSafeInteger(me.id)||me.id<=0||this.owner&&this.owner!==me.id){this.suspend();throw new Error('排序账号无法确认');}this.owner=me.id;}
  private async fresh(scope:number):Promise<Source>{
    await this.account(scope);const catalog=this.folders.orderingCatalog(this.owner),revision=this.revision;
    const option=await this.client.request('getOption',{name:'is_premium'});this.guard(scope);
    if(option['@type']!=='optionValueBoolean'||typeof option.value!=='boolean')throw new Error('主聊天列表排序权限无法确认');
    await this.account(scope);
    if(revision!==this.revision||JSON.stringify(catalog)!==JSON.stringify(this.folders.orderingCatalog(this.owner)))throw new Error('读取期间目录已变化');
    return {catalog,premium:option.value,revision};
  }
  async open():Promise<void>{
    if(this.stopped||this.mutating||!this.allowed()||this.mode!==this.client.synthetic)throw new Error('当前不能编辑文件夹顺序');
    const scope=this.state.scope+1;this.owner=0;this.source=undefined;this.plan=undefined;this.state={...emptyFolderOrdering(scope),active:true,loading:true};this.changed();
    try{const source=await this.fresh(scope);this.guard(scope);this.source=source;this.state.items=[{id:0,name:'聊天',shared:false},...source.catalog.folders.map(v=>({id:v.id,name:v.name,shared:v.shared}))];this.state.selected=orderWithMain(source.catalog);this.state.mainMustLead=!source.premium;this.state.status='editing';}
    catch(error){if(this.owns(scope)){this.state.status='unavailable';this.state.error=error instanceof Error?error.message:'当前排序无法确认';}}
    finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
  }
  move(scope:number,id:number,direction:number):void{
    this.guard(scope);if(!this.source||this.state.busy||this.state.loading||this.state.status!=='editing')return;
    const index=this.state.selected.indexOf(id);if(![1,-1].includes(direction)||index<0||index+direction<0||index+direction>=this.state.selected.length)return;
    const next=this.state.selected.slice(),other=next[index+direction];next[index+direction]=id;next[index]=other;this.state.selected=next;this.state.dirty=JSON.stringify(next)!==JSON.stringify(orderWithMain(this.source.catalog));this.state.error='';this.plan=undefined;this.changed();
  }
  edit(scope:number):void{this.guard(scope);if(!this.state.busy&&this.state.status==='review'){this.plan=undefined;this.state.status='editing';this.changed();}}
  async review(scope:number):Promise<void>{
    this.guard(scope);const source=this.source;if(!source||!this.state.dirty||this.state.status!=='editing'||this.state.busy||this.state.loading)throw new Error('请先调整顺序');
    folderOrderArguments(source.catalog,this.state.selected,source.premium);const selected=this.state.selected.slice();this.state.busy=true;this.state.error='';this.changed();
    try{const actual=await this.fresh(scope);this.guard(scope);if(JSON.stringify(actual)!==JSON.stringify(source))throw new Error('目录或排序权限已变化');this.plan={source:actual,selected,at:this.now()};this.state.status='review';}
    catch(error){if(this.owns(scope)){this.plan=undefined;this.state.status='stale';this.state.error=error instanceof Error?error.message:'顺序无法确认';}}
    finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  async confirm(scope:number):Promise<void>{
    this.guard(scope);const plan=this.plan;if(!plan||this.state.busy||this.state.loading||this.mutating||this.state.status!=='review')throw new Error('请重新核对排序');
    this.mutating=true;this.state.busy=true;this.state.error='';this.changed();let dispatched=false;
    try{
      const actual=await this.fresh(scope);this.guard(scope);if(this.plan!==plan||JSON.stringify(actual)!==JSON.stringify(plan.source)||this.now()<plan.at||this.now()-plan.at>60000)throw new Error('目录、权限或确认时间已变化');
      const args=folderOrderArguments(actual.catalog,plan.selected,actual.premium);dispatched=true;const receipt=await this.client.request('reorderChatFolders',args);this.guard(scope);if(receipt['@type']!=='ok')throw new Error('排序回执无法确认');
      const after=await this.fresh(scope);this.guard(scope);const before=plan.source.catalog,expected=args.chat_folder_ids.map(id=>before.folders.find(v=>v.id===id)!);
      if(after.premium!==plan.source.premium||after.catalog.revision<=before.revision||JSON.stringify(after.catalog.folders)!==JSON.stringify(expected)||after.catalog.mainPosition!==args.main_chat_list_position||after.catalog.tags!==before.tags)throw new Error('完整目录与主列表位置回读不一致');
      this.source=after;this.plan=undefined;this.state.status='accepted';this.state.dirty=false;
    }catch(_){if(this.owns(scope)){this.plan=undefined;this.state.status=dispatched?'unconfirmed':'stale';this.state.error=dispatched?'顺序可能已提交，完整目录结果未确认。请返回刷新，不会自动重试。':'目录、权限、账号或确认时间已变化，请返回重新读取';}}
    finally{this.mutating=false;if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  close(scope:number):void{if(scope===this.state.scope){this.state=emptyFolderOrdering(scope+1);this.source=undefined;this.plan=undefined;this.owner=0;this.changed();}}
  suspend():void{this.close(this.state.scope);}
  stop():void{if(!this.stopped){this.suspend();this.stopped=true;this.unsubscribe();this.listeners.clear();}}
}
