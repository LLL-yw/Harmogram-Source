import {TdClient} from './TdClient';
import {decodeSavedAnimations,savedAnimationFingerprint} from './SavedAnimations';
import {asObject} from './Models';
import type {MediaSummary} from './Models';
export interface AnimationRemovalTicket { token:number; fileId:number; name:string; }
export type AnimationRemovalResult = 'removed' | 'unknown';
// A connection-owned transaction. UI must discard this object with its session.
export class SavedAnimationRemoval {
 private epoch=0; private busy=false; private closed=false; private uncertain=false;
 private revision=0; private mode:boolean; private unsubscribe:()=>void;
 private ticket:AnimationRemovalTicket|undefined; private owner=0; private proof='';
 private client:TdClient; private allowed:()=>boolean;
 constructor(client:TdClient,allowed:()=>boolean) {
  this.client=client;this.allowed=allowed;
  this.mode=client.synthetic;
  this.unsubscribe=client.subscribe(update=>{
   if(update['@type']==='updateSavedAnimations') { ++this.revision; this.ticket=undefined; }
   if(update['@type']==='updateAuthorizationState'&&asObject(update.authorization_state)['@type']!=='authorizationStateReady') this.suspend();
  });
 }
 private guard(epoch:number):void {
  if(this.closed||!this.allowed()||this.client.synthetic!==this.mode||epoch!==this.epoch) throw new Error('动图确认已失效');
 }
 private async read(epoch:number):Promise<{owner:number;items:MediaSummary[]}> {
  this.guard(epoch); const first=await this.client.request('getMe');this.guard(epoch);
  if(first['@type']!=='user'||typeof first.id!=='number'||!Number.isSafeInteger(first.id)||first.id<=0) throw new Error('账号无法确认');
  const revision=this.revision,raw=await this.client.request('getSavedAnimations');this.guard(epoch);
  const items=decodeSavedAnimations(raw),last=await this.client.request('getMe');this.guard(epoch);
  if(last['@type']!=='user'||last.id!==first.id||revision!==this.revision) throw new Error('完整来源已变化');
  return {owner:first.id,items};
 }
 async prepare(fileId:number, expected?:{owner:number;fingerprint:string}):Promise<AnimationRemovalTicket> {
  if(this.busy||this.uncertain||!Number.isSafeInteger(fileId)||fileId<=0) throw new Error('当前不能移除动图');
  const epoch=++this.epoch;this.ticket=undefined;this.busy=true;
  try { const current=await this.read(epoch),item=current.items.find(m=>m.file.id===fileId);
   if(!item||expected&&(current.owner!==expected.owner||savedAnimationFingerprint(current.items)!==expected.fingerprint)) throw new Error('动图已不在原目录');
   this.owner=current.owner;this.proof=savedAnimationFingerprint(current.items);
   this.ticket={token:epoch,fileId,name:item.fileName};return {...this.ticket};
  } finally {this.busy=false;}
 }
 cancel(token:number):void {if(this.ticket?.token===token&&!this.busy){++this.epoch;this.ticket=undefined;this.proof='';}}
 async confirm(token:number):Promise<AnimationRemovalResult> {
  const selected=this.ticket;
  if(this.busy||this.uncertain||!selected||selected.token!==token) throw new Error('确认已失效');
  this.busy=true;this.ticket=undefined;let sent=false;
  try {
   const current=await this.read(token);
   if(current.owner!==this.owner||savedAnimationFingerprint(current.items)!==this.proof) throw new Error('目录已变化，请重新核对');
   this.guard(token);sent=true;
   const result=await this.client.request('removeSavedAnimation',{animation:{'@type':'inputFileId',id:selected.fileId}});
   this.guard(token);
   if(result['@type']!=='ok') throw new Error('回执无法确认');
   const after=await this.read(token);
   if(after.owner!==this.owner||after.items.some(m=>m.file.id===selected.fileId)) throw new Error('移除结果无法确认');
   return 'removed';
  } catch (_) {
   if(sent){this.uncertain=true;return 'unknown';}
   throw new Error('动图来源已变化，请重新核对');
  } finally {this.busy=false;this.proof='';}
 }
 valid(token:number):boolean {return !this.closed&&!this.busy&&!this.uncertain&&this.allowed()&&this.mode===this.client.synthetic&&this.ticket?.token===token;}
 suspend():void {++this.epoch;this.ticket=undefined;this.proof='';}
 close():void {if(!this.closed){this.closed=true;++this.epoch;this.ticket=undefined;this.proof='';this.unsubscribe();}}
}
