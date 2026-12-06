import {asObject} from './Models';
import type {TdObject} from './Models';
import {TdClient} from './TdClient';
import {displayUserText} from './UserIdentity';
export interface TopicReadSnapshot {scope:number;chatId:number;topicId:number;name:string;unread:number;throughId:number;busy:boolean;ready:boolean;uncertain:boolean;notice:string;error:string;}
export function emptyTopicRead(scope:number=0):TopicReadSnapshot{return{scope,chatId:0,topicId:0,name:'',unread:-1,throughId:0,busy:false,ready:false,uncertain:false,notice:'',error:''};}
interface ReadTarget {name:string;unread:number;throughId:number;}
// An explicit per-topic mark-read confirmation. Opening/previewing never sends
// viewMessages. Acknowledgement alone cannot clear the displayed unread count.
export class ForumTopicReads {
 private client:TdClient;private allowed:()=>boolean;private now:()=>number;
 private state:TopicReadSnapshot=emptyTopicRead();private stopped=false;private peerId=0;private revision=0;private preparedAt=0;
 private listeners=new Set<()=>void>();private unsubscribe:()=>void;
 constructor(client:TdClient,allowed:()=>boolean,now:()=>number=Date.now){
  this.client=client;this.allowed=allowed;this.now=now;
  this.unsubscribe=client.subscribe(update=>{
   if(update['@type']==='updateAuthorizationState'&&asObject(update.authorization_state)['@type']!=='authorizationStateReady'){this.reset();return;}
   if(!this.state.chatId)return;
   const info=asObject(update.info),raw=asObject(update.message),topic=asObject(raw.topic_id);
   const authority=update['@type']==='updateChatPermissions'&&update.chat_id===this.state.chatId||update['@type']==='updateSupergroup'&&asObject(update.supergroup).id===this.peerId;
   const changed=update['@type']==='updateForumTopicInfo'&&info.chat_id===this.state.chatId&&info.forum_topic_id===this.state.topicId||
    update['@type']==='updateNewMessage'&&raw.chat_id===this.state.chatId&&topic['@type']==='messageTopicForum'&&topic.forum_topic_id===this.state.topicId||
    update['@type']==='updateDeleteMessages'&&update.chat_id===this.state.chatId&&Array.isArray(update.message_ids)&&update.message_ids.includes(this.state.throughId);
   if(authority||changed){++this.revision;if(this.state.ready&&!this.state.busy)this.state.error='话题范围已变化，请重新读取后确认';this.state.ready=false;this.changed();}
  });
 }
 subscribe(listener:()=>void):()=>void{this.listeners.add(listener);return()=>{this.listeners.delete(listener);};}
 snapshot():TopicReadSnapshot{return{...this.state};}
 private changed():void{if(!this.stopped)this.listeners.forEach(fn=>fn());}
 private live(scope:number):boolean{return!this.stopped&&this.allowed()&&scope===this.state.scope&&!!this.state.chatId;}
 private owns(scope:number):boolean{return!this.stopped&&scope===this.state.scope&&!!this.state.chatId;}
 private guard(scope:number,revision?:number):void{if(!this.live(scope)||revision!==undefined&&revision!==this.revision)throw new Error('话题已变化');}
 private reset():void{this.state=emptyTopicRead(this.state.scope+1);this.peerId=0;this.preparedAt=0;++this.revision;this.changed();}
 close(scope:number):void{if(scope===this.state.scope)this.reset();}
 stop():void{if(!this.stopped){this.reset();this.stopped=true;this.unsubscribe();this.listeners.clear();}}
 private async authority(scope:number):Promise<void>{
  const chat=await this.client.request('getChat',{chat_id:this.state.chatId});this.guard(scope);const type=asObject(chat.type);
  if(chat['@type']!=='chat'||chat.id!==this.state.chatId||type['@type']!=='chatTypeSupergroup'||type.is_channel!==false||!Number.isSafeInteger(type.supergroup_id)||Number(type.supergroup_id)<=0)throw new Error('不是论坛群');
  this.peerId=Number(type.supergroup_id);
  const group=await this.client.request('getSupergroup',{supergroup_id:this.peerId});this.guard(scope);
  if(group['@type']!=='supergroup'||group.id!==this.peerId||group.is_channel!==false||group.is_forum!==true)throw new Error('不是论坛群');
 }
 private async target(scope:number):Promise<ReadTarget>{
  const raw=await this.client.request('getForumTopic',{chat_id:this.state.chatId,forum_topic_id:this.state.topicId});this.guard(scope);
  const info=asObject(raw.info),last=asObject(raw.last_message),topic=asObject(last.topic_id);
  if(raw['@type']!=='forumTopic'||info['@type']!=='forumTopicInfo'||info.chat_id!==this.state.chatId||info.forum_topic_id!==this.state.topicId||info.is_hidden!==false||typeof info.name!=='string'||
   typeof raw.unread_count!=='number'||!Number.isInteger(raw.unread_count)||raw.unread_count<0||raw.unread_count>2147483647)throw new Error('话题资料无效');
  let throughId=0;
  if(raw.last_message!=null){
   if(last['@type']!=='message'||last.chat_id!==this.state.chatId||!Number.isSafeInteger(last.id)||Number(last.id)<=0||last.sending_state!=null||last.scheduling_state!=null||
    topic['@type']!=='messageTopicForum'||topic.forum_topic_id!==this.state.topicId)throw new Error('最新消息来源无效');
   throughId=Number(last.id);
  }
  if(raw.unread_count>0&&!throughId)throw new Error('未读范围不可用');
  return{name:displayUserText(info.name,128),unread:raw.unread_count,throughId};
 }
 async open(chatId:number,topicId:number):Promise<void>{
  if(this.stopped||!this.allowed()||this.state.busy||!Number.isSafeInteger(chatId)||!chatId||!Number.isInteger(topicId)||topicId<=0||topicId>2147483647)throw new Error('当前不能标记话题');
  const scope=this.state.scope+1,revision=this.revision;this.state={...emptyTopicRead(scope),chatId,topicId,busy:true};this.changed();
  try{await this.authority(scope);const target=await this.target(scope);this.guard(scope,revision);this.preparedAt=this.now();this.state={...this.state,...target,ready:target.unread>0,notice:target.unread===0?'当前话题已读，无需提交':''};}
  catch(_){if(this.owns(scope))this.state.error='无法确认话题未读范围，请重新读取';}
  finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
 }
 async commit(scope:number):Promise<void>{
  if(!this.live(scope)||this.state.busy||!this.state.ready)throw new Error('请重新读取话题后确认');
  const revision=this.revision,throughId=this.state.throughId,name=this.state.name;this.state.busy=true;this.state.ready=false;this.state.error='';this.state.notice='';this.changed();let dispatched=false;
  try{
   await this.authority(scope);const fresh=await this.target(scope);this.guard(scope,revision);
   if(this.now()<this.preparedAt||this.now()-this.preparedAt>60000||fresh.throughId!==throughId||fresh.name!==name)throw new Error('范围已变化');
   if(fresh.unread===0){this.state.unread=0;this.state.notice='当前话题已读，无需提交';return;}
   dispatched=true;const result=await this.client.request('viewMessages',{chat_id:this.state.chatId,message_ids:[throughId],source:{'@type':'messageSourceForumTopicHistory'},force_read:true});this.guard(scope);
   if(result['@type']!=='ok')throw new Error('未确认');
   const confirmed=await this.target(scope);this.guard(scope);this.state.unread=confirmed.unread;
   this.state.notice=confirmed.unread===0?'话题已读，已回读确认':'已提交指定范围，话题仍有未读，请重新读取';
  }catch(_){if(this.owns(scope)){this.state.uncertain=dispatched;this.state.error=dispatched?'已提交，结果待确认，请重新读取，避免重复操作':'话题或权限已变化，未提交，请重新读取后确认';}}
  finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
 }
}
