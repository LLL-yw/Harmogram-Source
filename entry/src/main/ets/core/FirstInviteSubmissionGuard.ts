import type {TdObject} from './Models';
import {TdClient} from './TdClient';
import {FirstInviteSubmissionJournal} from './FirstInviteSubmissionJournal';
import type {FirstInviteSubmissionOwner,FirstInviteSubmissionMarker} from './FirstInviteSubmissionJournal';
export interface FirstInviteGuardSnapshot {status:string;folderId:number;error:string;}
const empty=():FirstInviteGuardSnapshot=>({status:'unchecked',folderId:0,error:''});
const same=(a:unknown,b:unknown):boolean=>JSON.stringify(a)===JSON.stringify(b);
// Service calls refresh only after authorization has
// been applied, suspend on background/auth changes, and stop on disconnection.
// No tokens, account IDs or invitation URLs belong in the UI snapshot.
export class FirstInviteSubmissionGuard {
 private client:TdClient;private journal:FirstInviteSubmissionJournal;private allowed:()=>boolean;private mode:boolean;
 private state=empty();private owner?:FirstInviteSubmissionOwner;private marker?:FirstInviteSubmissionMarker;
 private revision=0;private stopped=false;private working=false;private refreshAfterWork=false;private flight?:Promise<void>;private listeners=new Set<()=>void>();
 constructor(client:TdClient,journal:FirstInviteSubmissionJournal,allowed:()=>boolean){this.client=client;this.journal=journal;this.allowed=allowed;this.mode=client.synthetic;}
 snapshot():FirstInviteGuardSnapshot{return {...this.state};}
 subscribe(fn:()=>void):()=>void{this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 private changed():void{if(!this.stopped)this.listeners.forEach(fn=>fn());}
 private guard(revision:number):void{if(this.stopped||revision!==this.revision||!this.allowed()||this.mode!==this.client.synthetic)throw new Error('首次邀请提交保护的账号或前台状态已变化');}
 canMutate():boolean{return !this.stopped&&!this.working&&this.allowed()&&this.mode===this.client.synthetic&&this.state.status==='ready'&&!!this.owner;}
 private async account(revision:number):Promise<FirstInviteSubmissionOwner>{
  this.guard(revision);const raw:TdObject=await this.client.request('getMe');this.guard(revision);
  if(raw['@type']!=='user'||typeof raw.id!=='number'||!Number.isSafeInteger(raw.id)||raw.id<=0)throw new Error('当前账号无法确认');
  return {mode:this.mode?'demo':'live',userId:raw.id};
 }
 refresh():Promise<void>{
  if(this.flight)return this.flight;
  if(this.stopped||!this.allowed()||this.mode!==this.client.synthetic)return Promise.reject(new Error('当前不能读取首次邀请提交保护'));
  if(this.working){this.refreshAfterWork=true;return Promise.reject(new Error('本地保护操作仍在结束，稍后重新读取'));}
  const revision=++this.revision;this.owner=undefined;this.marker=undefined;this.state={status:'checking',folderId:0,error:''};this.changed();
  const work=this.read(revision).finally(()=>{if(this.flight===work)this.flight=undefined;});this.flight=work;return work;
 }
 private async read(revision:number):Promise<void>{
  try{const owner=await this.account(revision),marker=await this.journal.load(owner);this.guard(revision);
   if(!same(owner,await this.account(revision)))throw new Error('读取期间账号变化');this.guard(revision);
   this.owner=owner;this.marker=marker;this.state={status:marker?'pending':'ready',folderId:marker?.folderId||0,error:''};this.changed();
  }catch(_){if(!this.stopped&&revision===this.revision){this.owner=undefined;this.marker=undefined;this.state={status:'failed',folderId:0,error:'首次邀请提交保护尚未核对，暂不能修改邀请。只读列表仍可查看。'};this.changed();}}
 }
 private async current(revision:number,owner:FirstInviteSubmissionOwner):Promise<void>{if(!same(owner,await this.account(revision)))throw new Error('原账号已变化');this.guard(revision);}
 async reserve(userId:number,folderId:number,at:number):Promise<FirstInviteSubmissionMarker>{
  if(!this.canMutate()||!this.owner||this.owner.userId!==userId)throw new Error('首次邀请提交保护未就绪');
  const owner={...this.owner},revision=this.revision;this.working=true;this.state={status:'protecting',folderId,error:''};this.changed();
  try{await this.current(revision,owner);const marker=await this.journal.reserve(owner,folderId,at);this.guard(revision);await this.current(revision,owner);this.marker=marker;this.state={status:'pending',folderId:marker.folderId,error:''};return {...marker};}
  catch(error){if(!this.stopped&&revision===this.revision){this.marker=undefined;this.owner=undefined;this.state={status:'failed',folderId:0,error:'本地提交保护结果未确认，请重新读取后核对。不会自动创建或清理。'};}throw error;}
  finally{this.working=false;this.changed();this.resumeRead();}
 }
 async verify(expected:FirstInviteSubmissionMarker):Promise<void>{
  if(this.stopped||this.working||!this.owner||!this.marker||this.state.status!=='pending'||!same(this.marker,expected))throw new Error('首次邀请提交保护凭据已变化');
  const revision=this.revision,owner={...this.owner};this.working=true;
  try{await this.current(revision,owner);const actual=await this.journal.load(owner);this.guard(revision);if(!same(actual,expected))throw new Error('持久提交标记已变化');await this.current(revision,owner);}
  catch(error){if(!this.stopped&&revision===this.revision){this.owner=undefined;this.marker=undefined;this.state={status:'failed',folderId:0,error:'首次邀请提交保护已变化，请重新读取核对。'};}throw error;}
  finally{this.working=false;this.changed();this.resumeRead();}
 }
 async capturePending():Promise<FirstInviteSubmissionMarker>{
  if(!this.marker||this.state.status!=='pending')throw new Error('当前没有已核对的待处理首次邀请');
  const value={...this.marker};await this.verify(value);return value;
 }
 // Only an independently confirmed local recovery may acknowledge an unknown
 // result. It does not prove, revoke or retry any server operation.
 acknowledgePending(expected:FirstInviteSubmissionMarker):Promise<void>{return this.clearMarker(expected);}
 // Trusted operation layer calls this only after proving the exact receipt
 // and full source transition. No inference from a merely shared folder.
 complete(expected:FirstInviteSubmissionMarker):Promise<void>{return this.clearMarker(expected);}
 private async clearMarker(expected:FirstInviteSubmissionMarker):Promise<void>{
  if(this.stopped||this.working||!this.owner||!this.marker||this.state.status!=='pending'||!same(this.marker,expected))throw new Error('不能清理变化的首次邀请凭据');
  const revision=this.revision,owner={...this.owner};this.working=true;
  try{await this.current(revision,owner);await this.journal.clear(owner,expected);this.guard(revision);await this.current(revision,owner);this.marker=undefined;this.state={status:'ready',folderId:0,error:''};}
  catch(error){if(!this.stopped&&revision===this.revision){this.owner=undefined;this.marker=undefined;this.state={status:'failed',folderId:0,error:'提交保护清理尚未确认，请重新读取核对。'};}throw error;}
  finally{this.working=false;this.changed();this.resumeRead();}
 }
 private resumeRead():void{if(!this.refreshAfterWork)return;this.refreshAfterWork=false;if(!this.stopped&&this.allowed()&&this.mode===this.client.synthetic)this.refresh().catch(()=>undefined);}
 suspend():void{this.refreshAfterWork=false;++this.revision;this.flight=undefined;this.owner=undefined;this.marker=undefined;this.state=empty();this.changed();}
 stop():void{if(!this.stopped){this.suspend();this.stopped=true;this.listeners.clear();}}
}
