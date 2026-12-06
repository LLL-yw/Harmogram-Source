import {TdClient} from './TdClient';
import {asObject,decodeMessage} from './Models';
import type {MediaSummary} from './Models';
import {decodeSavedAnimations,savedAnimationFingerprint} from './SavedAnimations';

export interface AnimationAdditionTicket {token:number;fileId:number;name:string;chatId:number;messageId:number;count:number;limit:number;}
export type AnimationAdditionResult='added'|'unknown';
export class AnimationAdditionLimitError extends Error { constructor(){super('收藏数量已达当前限额，请先明确移除其他收藏后再添加');this.name='AnimationAdditionLimitError';} }
export function animationAdditionIdentity(media:MediaSummary):string {
 return JSON.stringify([media.kind,media.sourceChatId,media.sourceMessageId,media.canSave,media.file.id,media.width,media.height,media.duration,media.fileName,media.mimeType,media.spoiler,media.caption,media.thumbnail?.id]);
}
// Connection-owned, explicit confirmation. A sent request is never retried here.
export class SavedAnimationAddition {
 private client:TdClient;private allowed:()=>boolean;private mode:boolean;private unsubscribe:()=>void;
 private epoch=0;private busy=false;private closed=false;private uncertain=false;private catalogRevision=0;private sourceRevision=0;
 private ticket:AnimationAdditionTicket|undefined;private selected:MediaSummary|undefined;private owner=0;private proof='';
 constructor(client:TdClient,allowed:()=>boolean){
  this.client=client;this.allowed=allowed;this.mode=client.synthetic;
  this.unsubscribe=client.subscribe(update=>{
   if(update['@type']==='updateAuthorizationState'&&asObject(update.authorization_state)['@type']!=='authorizationStateReady'){this.suspend();return;}
   if(update['@type']==='updateSavedAnimations'||update['@type']==='updateOption'&&update.name==='saved_animations_limit'){++this.catalogRevision;this.ticket=undefined;}
   const media=this.selected;
   if(media&&update.chat_id===media.sourceChatId&&(
    update['@type']==='updateChatHasProtectedContent'||
    ['updateMessageContent','updateMessageEphemeralContent','updateMessageContentOpened','updateMessageEdited'].includes(update['@type'])&&update.message_id===media.sourceMessageId||
    update['@type']==='updateDeleteMessages'&&(!Array.isArray(update.message_ids)||update.message_ids.includes(media.sourceMessageId))
   )){++this.sourceRevision;this.ticket=undefined;}
  });
 }
 private guard(epoch:number):void{if(this.closed||!this.allowed()||this.client.synthetic!==this.mode||epoch!==this.epoch)throw new Error('添加确认已失效');}
 private async read(epoch:number,selected:MediaSummary):Promise<{owner:number;items:MediaSummary[];media:MediaSummary;limit:number}>{
  this.guard(epoch);const sourceRevision=this.sourceRevision,catalogRevision=this.catalogRevision;
  const first=await this.client.request('getMe');this.guard(epoch);
  if(first['@type']!=='user'||typeof first.id!=='number'||!Number.isSafeInteger(first.id)||first.id<=0)throw new Error('账号无法确认');
  const args={chat_id:selected.sourceChatId,message_id:selected.sourceMessageId};
  const raw=await this.client.request('getMessage',args);this.guard(epoch);
  const properties=await this.client.request('getMessageProperties',args);this.guard(epoch);
  const chat=await this.client.request('getChat',{chat_id:selected.sourceChatId});this.guard(epoch);
  const type=asObject(chat.type)['@type'];
  if(raw['@type']!=='message'||raw.chat_id!==selected.sourceChatId||raw.id!==selected.sourceMessageId||raw.sending_state!==null||raw.can_be_saved!==true||chat['@type']!=='chat'||chat.id!==selected.sourceChatId||!['chatTypePrivate','chatTypeBasicGroup','chatTypeSupergroup'].includes(type)||chat.has_protected_content!==false||properties['@type']!=='messageProperties'||properties.can_be_saved!==true||properties.has_protected_content_by_current_user!==false||properties.has_protected_content_by_other_user!==false)throw new Error('原消息不可添加到收藏');
  const message=decodeMessage(raw),media=message.media;
  if(message.persistentMediaBlocked||message.state!=='sent'||!media||media.kind!=='animation'||media.mimeType!=='video/mp4'||media.canSave!==true||animationAdditionIdentity(media)!==animationAdditionIdentity(selected))throw new Error('原动图已变化或当前TDLib不支持添加此格式');
  const option=await this.client.request('getOption',{name:'saved_animations_limit'});this.guard(epoch);
  if(option['@type']!=='optionValueInteger'||typeof option.value!=='string'||!/^[1-9]\d{0,9}$/.test(option.value)||Number(option.value)>2147483647)throw new Error('当前收藏限额无法确认');
  const limit=Number(option.value);
  const catalog=await this.client.request('getSavedAnimations');this.guard(epoch);const items=decodeSavedAnimations(catalog);
  const last=await this.client.request('getMe');this.guard(epoch);
  if(last['@type']!=='user'||last.id!==first.id||sourceRevision!==this.sourceRevision||catalogRevision!==this.catalogRevision)throw new Error('读取期间来源已变化');
  return {owner:first.id,items,media,limit};
 }
 async prepare(media:MediaSummary):Promise<AnimationAdditionTicket>{
  if(this.busy||this.uncertain||media.kind!=='animation'||media.mimeType!=='video/mp4'||media.canSave!==true||!Number.isSafeInteger(media.sourceChatId)||!media.sourceChatId||!Number.isSafeInteger(media.sourceMessageId)||Number(media.sourceMessageId)<=0||!Number.isInteger(media.file.id)||media.file.id<=0||media.file.id>2147483647)throw new Error('当前TDLib仅支持原消息允许保存的 MP4 动图');
  const selected={...media,file:{...media.file},thumbnail:media.thumbnail?{...media.thumbnail}:undefined};
  const epoch=++this.epoch;this.ticket=undefined;this.selected=selected;this.busy=true;
  try{const current=await this.read(epoch,selected);if(current.items.some(m=>m.file.id===selected.file.id))throw new Error('该动图已在收藏中');
   if(current.items.length>=current.limit)throw new AnimationAdditionLimitError();
   this.owner=current.owner;this.proof=savedAnimationFingerprint(current.items);
   this.ticket={token:epoch,fileId:selected.file.id,name:current.media.fileName,chatId:Number(selected.sourceChatId),messageId:Number(selected.sourceMessageId),count:current.items.length,limit:current.limit};return {...this.ticket};
  }finally{this.busy=false;}
 }
 valid(token:number):boolean{return !this.closed&&!this.busy&&!this.uncertain&&this.allowed()&&this.mode===this.client.synthetic&&this.ticket?.token===token;}
 cancel(token:number):void{if(this.ticket?.token===token&&!this.busy){++this.epoch;this.ticket=undefined;this.selected=undefined;this.proof='';}}
 async confirm(token:number):Promise<AnimationAdditionResult>{
  const ticket=this.ticket,selected=this.selected;if(this.busy||this.uncertain||!ticket||!selected||ticket.token!==token)throw new Error('添加确认已失效');
  this.busy=true;this.ticket=undefined;let sent=false;const sourceRevision=this.sourceRevision;
  try{const before=await this.read(token,selected);
   if(before.owner!==this.owner||savedAnimationFingerprint(before.items)!==this.proof||before.items.some(m=>m.file.id===ticket.fileId))throw new Error('收藏目录已变化');
   if(before.items.length>=before.limit)throw new AnimationAdditionLimitError();
   this.guard(token);sent=true;const result=await this.client.request('addSavedAnimation',{animation:{'@type':'inputFileId',id:ticket.fileId}});this.guard(token);
   if(result['@type']!=='ok'||sourceRevision!==this.sourceRevision)throw new Error('添加回执无法确认');
   const after=await this.read(token,selected);
   // Spoiler is a message presentation flag, absent from account-owned catalog entries.
   if(after.owner!==this.owner||sourceRevision!==this.sourceRevision||after.items.length>after.limit||savedAnimationFingerprint(after.items)!==savedAnimationFingerprint([{...before.media,spoiler:false},...before.items]))throw new Error('完整添加结果无法确认');
   return 'added';
  }catch(error){if(sent){this.uncertain=true;return 'unknown';}if(error instanceof AnimationAdditionLimitError)throw error;throw new Error('原消息、账号或目录已变化，请重新核对');}
  finally{this.busy=false;this.selected=undefined;this.proof='';}
 }
 suspend():void{++this.epoch;this.ticket=undefined;this.selected=undefined;this.proof='';}
 close():void{if(!this.closed){this.closed=true;this.suspend();this.unsubscribe();}}
}
