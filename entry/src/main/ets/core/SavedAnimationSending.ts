import {asObject} from './Models';import type {MediaSummary,TdObject} from './Models';
import {TdClient} from './TdClient';import {MessageSender} from './MessageSender';import {ChatStore} from './ChatStore';
import {decodeSavedAnimations,savedAnimationFingerprint} from './SavedAnimations';import {savedAnimationContent} from './SavedAnimationContent';
import {animationSendTarget} from './AnimationSendTarget';
import {animationPlayback} from './AnimationMedia';
export interface AnimationSendingTicket {token:number;fileId:number;name:string;targetId:number;targetTitle:string;caption:string;}
export interface AnimationSendingResult {status:string;messageId:number;}
interface Context {owner:number;items:MediaSummary[];media:MediaSummary;targetIdentity:string;title:string;}
export class SavedAnimationSending {
 private client:TdClient;private sender:MessageSender;private store:ChatStore;private allowed:()=>boolean;private mode:boolean;private unsubscribe:()=>void;
 private epoch=0;private revision=0;private busy=false;private closed=false;private uncertain=false;private dispatched=false;private targetId=0;private peerId=0;private peerKind='';
 private ticket?:AnimationSendingTicket;private owner=0;private catalog='';private target='';private selected?:MediaSummary;private listeners=new Set<()=>void>();
 constructor(client:TdClient,sender:MessageSender,store:ChatStore,allowed:()=>boolean){
  this.client=client;this.sender=sender;this.store=store;this.allowed=allowed;this.mode=client.synthetic;
  this.unsubscribe=client.subscribe(update=>{
   if(update['@type']==='updateAuthorizationState'&&asObject(update.authorization_state)['@type']!=='authorizationStateReady'){this.suspend();return;}
   const type=update['@type'],chat=update.chat_id??asObject(update.chat).id,peer=asObject(update.user??update.basic_group??update.supergroup);
   if(type==='updateSavedAnimations'||this.targetId&&chat===this.targetId&&['updateNewChat','updateChatTitle','updateChatPermissions','updateChatMessageSender','updateChatHasProtectedContent','updateChatMessageAutoDeleteTime','updateChatBusinessBotManageBar','updateChatBlockList','updateChatViewAsTopics'].includes(type)||this.peerId&&peer.id===this.peerId&&(type==='updateUser'&&this.peerKind==='chatTypePrivate'||type==='updateBasicGroup'&&this.peerKind==='chatTypeBasicGroup'||type==='updateSupergroup'&&this.peerKind==='chatTypeSupergroup')||type==='updateUserFullInfo'&&this.peerKind==='chatTypePrivate'&&update.user_id===this.peerId){++this.revision;this.ticket=undefined;this.changed();}
  });
 }
 subscribe(fn:()=>void):()=>void{this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 private changed():void{if(!this.closed)this.listeners.forEach(fn=>fn());}
 wasDispatched():boolean{return this.dispatched;}
 isBusy():boolean{return this.busy;}
 private guard(epoch:number):void{if(this.closed||!this.allowed()||this.client.synthetic!==this.mode||epoch!==this.epoch)throw new Error('发送页面或连接已变化');}
 private async read(epoch:number,fileId:number,targetId:number):Promise<Context>{
  this.guard(epoch);const revision=this.revision;
  const first=await this.client.request('getMe');this.guard(epoch);
  if(first['@type']!=='user'||typeof first.id!=='number'||!Number.isSafeInteger(first.id)||first.id<=0)throw new Error('账号来源无法确认');
  const raw=await this.client.request('getSavedAnimations');this.guard(epoch);const items=decodeSavedAnimations(raw),media=items.find(v=>v.file.id===fileId);
  if(!media||animationPlayback(media)==='none')throw new Error('原收藏动图已变化');
  const chat=await this.client.request('getChat',{chat_id:targetId});this.guard(epoch);if(chat['@type']!=='chat'||chat.id!==targetId)throw new Error('目标聊天已变化');
  const type=asObject(chat.type),kind=type['@type'];this.peerKind=kind;
  const peerId=kind==='chatTypePrivate'?type.user_id:kind==='chatTypeBasicGroup'?type.basic_group_id:type.supergroup_id;
  if(typeof peerId!=='number'||!Number.isSafeInteger(peerId)||peerId<=0)throw new Error('目标资料编号无法确认');
  let peer:TdObject={'@type':''},full:TdObject={'@type':''};
  if(kind==='chatTypePrivate'){this.peerId=Number(type.user_id);peer=await this.client.request('getUser',{user_id:type.user_id});this.guard(epoch);full=await this.client.request('getUserFullInfo',{user_id:type.user_id});}
  else if(kind==='chatTypeBasicGroup'){this.peerId=Number(type.basic_group_id);peer=await this.client.request('getBasicGroup',{basic_group_id:type.basic_group_id});}
  else if(kind==='chatTypeSupergroup'&&type.is_channel===false){this.peerId=Number(type.supergroup_id);peer=await this.client.request('getSupergroup',{supergroup_id:type.supergroup_id});}
  else throw new Error('此聊天类型暂不支持发送收藏动图');
  this.guard(epoch);const time=await this.client.request('getOption',{name:'unix_time'});this.guard(epoch);
  if(time['@type']!=='optionValueInteger'||typeof time.value!=='string'||!/^\d{1,12}$/.test(time.value))throw new Error('成员有效期无法确认');
  const target=animationSendTarget(chat,peer,full,first.id,Number(time.value)),last=await this.client.request('getMe');this.guard(epoch);
  if(last['@type']!=='user'||last.id!==first.id||revision!==this.revision)throw new Error('读取期间来源变化');
  // These fresh snapshots also feed the common sender's final cached rights
  // guard. Relevant updates during the read above have already invalidated it.
  const at=this.store.currentRevision();this.store.applySocialSnapshot({'@type':'updateNewChat',chat},at);
  if(kind==='chatTypeBasicGroup')this.store.applySocialSnapshot({'@type':'updateBasicGroup',basic_group:peer},at);
  if(kind==='chatTypeSupergroup')this.store.applySocialSnapshot({'@type':'updateSupergroup',supergroup:peer},at);
  return {owner:first.id,items,media,targetIdentity:target.identity,title:target.title};
 }
 async prepare(fileId:number,expected:{owner:number;fingerprint:string},targetId:number,caption:string):Promise<AnimationSendingTicket>{
  if(this.busy||this.uncertain||!Number.isInteger(fileId)||fileId<=0||fileId>2147483647||!Number.isSafeInteger(targetId)||targetId===0||!expected||!Number.isSafeInteger(expected.owner)||expected.owner<=0||typeof expected.fingerprint!=='string')throw new Error('当前不能准备发送');
  const epoch=++this.epoch;this.targetId=targetId;this.peerId=0;this.peerKind='';this.ticket=undefined;this.dispatched=false;this.busy=true;this.changed();
  try{const current=await this.read(epoch,fileId,targetId);savedAnimationContent(current.media,caption);
   if(current.owner!==expected.owner||savedAnimationFingerprint(current.items)!==expected.fingerprint)throw new Error('原账号或收藏目录已变化');
   this.owner=current.owner;this.catalog=expected.fingerprint;this.target=current.targetIdentity;this.selected={...current.media,file:{...current.media.file}};
   this.ticket={token:epoch,fileId,name:current.media.fileName,targetId,targetTitle:current.title,caption};return {...this.ticket};
  }finally{this.busy=false;this.changed();}
 }
 valid(token:number):boolean{return !this.closed&&!this.busy&&!this.uncertain&&this.allowed()&&this.mode===this.client.synthetic&&this.ticket?.token===token;}
 async confirm(token:number):Promise<AnimationSendingResult>{
  const ticket=this.ticket,media=this.selected;if(this.busy||this.uncertain||!ticket||!media||ticket.token!==token)throw new Error('发送确认已失效');
  this.ticket=undefined;this.busy=true;this.dispatched=false;const revision=this.revision;this.changed();
  try{const result=await this.sender.sendSavedAnimation(ticket.targetId,media,ticket.caption,0,()=>{try{this.guard(token);return this.revision===revision;}catch(_){return false;}},async()=>{
    const current=await this.read(token,ticket.fileId,ticket.targetId);
    if(current.owner!==this.owner||savedAnimationFingerprint(current.items)!==this.catalog||current.targetIdentity!==this.target||revision!==this.revision)throw new Error('原账号、收藏或目标已变化');
   },()=>{this.guard(token);if(revision!==this.revision)throw new Error('来源已变化');this.dispatched=true;this.changed();});
   this.guard(token);if(revision!==this.revision||result.chatId!==ticket.targetId||!result.outgoing||!Number.isSafeInteger(result.id)||result.id<=0||result.media?.kind!=='animation'||result.media.file.id!==ticket.fileId||result.media.mimeType!==media.mimeType||result.media.caption!==ticket.caption||!['sent','pending','failed'].includes(result.state))throw new Error('发送结果无法关联');
   return {status:result.state==='failed'?'failed':'submitted',messageId:result.id};
  }catch(_){if(this.dispatched){this.uncertain=true;return {status:'unknown',messageId:0};}throw new Error('来源或目标已变化，未提交发送，请重新核对');}
  finally{this.busy=false;this.selected=undefined;this.catalog='';this.target='';this.changed();}
 }
 suspend():void{++this.epoch;this.ticket=undefined;this.selected=undefined;this.catalog='';this.target='';this.targetId=0;this.peerId=0;this.peerKind='';this.changed();}
 close():void{if(!this.closed){this.suspend();this.closed=true;this.unsubscribe();this.listeners.clear();}}
}
