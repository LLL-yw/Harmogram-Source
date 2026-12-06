import {asObject} from './Models';
import type {TdObject} from './Models';
import {TdClient} from './TdClient';
import {ScheduledSubmissionJournal} from './ScheduledSubmissionJournal';
import type {ScheduledSubmissionOwner,ScheduledSubmissionMarker} from './ScheduledSubmissionJournal';
import {scheduledCreationAccess,scheduledCreationText,scheduledCreationQueue,scheduledCreationQueueFingerprint,scheduledCreationReceipt,proveScheduledCreation} from './ScheduledCreationProof';
import type {ScheduledCreationAccess} from './ScheduledCreationProof';
import {schedulingClock,requireFutureSchedule,scheduledServerIdentity} from './ScheduledMessageIdentity';
import {localScheduledTimestamp} from './LocalScheduledTime';
import type {LocalScheduledTime} from './LocalScheduledTime';

export interface ScheduledTextCreationSnapshot {scope:number;active:boolean;chatId:number;pendingChatId:number;title:string;text:string;selectedDate:number;limit:number;sources:number[];loading:boolean;busy:boolean;status:string;messageId:number;error:string;}
export function emptyScheduledTextCreation(scope:number=0):ScheduledTextCreationSnapshot {return {scope,active:false,chatId:0,pendingChatId:0,title:'',text:'',selectedDate:0,limit:0,sources:[],loading:false,busy:false,status:'idle',messageId:0,error:''};}
export interface ScheduledCreationWindow {clock:number;selected:number;}
interface Context {access:ScheduledCreationAccess;page:TdObject;fingerprint:string;clock:number;sampleAt:number;revision:number;}
interface Plan {context:Context;text:string;date:number;at:number;}
interface Recovery {marker?:ScheduledSubmissionMarker;fingerprint:string;revision:number;at:number;}
interface Completion {scope:number;chatId:number;updates:TdObject[];oldId?:number;overflow:boolean;wake?:((value:TdObject|undefined)=>void);timer?:ReturnType<typeof setTimeout>;}
const sameMarker=(left:ScheduledSubmissionMarker|undefined,right:ScheduledSubmissionMarker|undefined):boolean=>JSON.stringify(left)===JSON.stringify(right);
const exactId=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value!==0;
export class ScheduledTextCreation {
  private static sendingSequence=0;
  private state=emptyScheduledTextCreation();private owner?:ScheduledSubmissionOwner;private marker?:ScheduledSubmissionMarker;private source?:Context;private plan?:Plan;private recovery?:Recovery;private completion?:Completion;
  private uncertain=new Map<string,number>();private revision=0;private mutating=false;private stopped=false;private mode:boolean;private peerId=0;private peerKind='';private customParts?:LocalScheduledTime;
  private client:TdClient;private allowed:()=>boolean;private journal?:ScheduledSubmissionJournal;private now:()=>number;private waitMs:number;private listeners=new Set<()=>void>();private unsubscribe:()=>void;
  constructor(client:TdClient,allowed:()=>boolean,journal?:ScheduledSubmissionJournal,now:()=>number=Date.now,waitMs:number=5000){
    if(!Number.isInteger(waitMs)||waitMs<1||waitMs>30000)throw new Error('发送关联等待范围无效');
    this.client=client;this.allowed=allowed;this.journal=journal;this.now=now;this.waitMs=waitMs;this.mode=client.synthetic;
    this.unsubscribe=client.subscribe(update=>{
      if(update['@type']==='updateAuthorizationState'&&asObject(update.authorization_state)['@type']!=='authorizationStateReady'){this.suspend();return;}
      const job=this.completion,raw=asObject(update.message);
      if(job&&job.scope===this.state.scope&&raw.chat_id===job.chatId&&['updateMessageSendSucceeded','updateMessageSendFailed'].includes(update['@type'])){
        if(job.updates.length>=32)job.overflow=true;else job.updates.push(update);
        if(job.wake&&update.old_message_id===job.oldId){const wake=job.wake;job.wake=undefined;if(job.timer)clearTimeout(job.timer);wake(update);}
      }
      if(!this.state.active)return;
      const chat=update.chat_id??raw.chat_id??asObject(update.chat).id;
      const kind=update['@type'],group=asObject(update.basic_group??update.supergroup);
      const scheduledChange=kind==='updateNewMessage'&&raw.scheduling_state!=null||['updateMessageSendSucceeded','updateMessageSendFailed'].includes(kind)&&(raw.scheduling_state!=null||!!scheduledServerIdentity(raw.id))||['updateMessageContent','updateMessageEdited'].includes(kind)&&!!scheduledServerIdentity(update.message_id)||kind==='updateDeleteMessages'&&(!Array.isArray(update.message_ids)||update.message_ids.some(value=>!!scheduledServerIdentity(value)));
      const affects=chat===this.state.chatId&&(['updateNewChat','updateChatTitle','updateChatPermissions','updateChatMessageSender','updateChatMessageAutoDeleteTime','updateChatBusinessBotManageBar','updateChatHasProtectedContent','updateChatHasScheduledMessages'].includes(kind)||scheduledChange)||(kind==='updateBasicGroup'&&this.peerKind==='chatTypeBasicGroup'||kind==='updateSupergroup'&&this.peerKind==='chatTypeSupergroup')&&group.id===this.peerId;
      if(affects){++this.revision;this.state.sources=[0];this.recovery=undefined;if(!this.state.busy&&!this.state.loading&&['editing','review'].includes(this.state.status))this.stale('群权限、来源或定时队列已变化，请关闭后重新核对');else{if(this.state.status==='recovery-review')this.state.status='unconfirmed';this.changed();}}
    });
  }
  subscribe(fn:()=>void):()=>void{this.listeners.add(fn);return()=>this.listeners.delete(fn);}
  snapshot():ScheduledTextCreationSnapshot{return {...this.state,sources:this.state.sources.slice()};}
  private changed():void{if(!this.stopped)this.listeners.forEach(fn=>fn());}
  private owns(scope:number):boolean{return !this.stopped&&this.state.active&&this.state.scope===scope;}
  private guard(scope:number):void{if(!this.owns(scope)||!this.allowed()||this.mode!==this.client.synthetic)throw new Error('定时文字页面或账号状态已变化');}
  private key(owner:ScheduledSubmissionOwner):string{return `${owner.mode}:${owner.userId}`;}
  private clearPrivate():void{this.source=undefined;this.plan=undefined;this.recovery=undefined;this.customParts=undefined;this.peerId=0;this.peerKind='';this.state.text='';this.state.selectedDate=0;this.state.title='';this.state.sources=[0];}
  private stale(error:string):void{this.clearPrivate();this.state.status='stale';this.state.error=error;this.changed();}
  private async account(scope:number):Promise<ScheduledSubmissionOwner>{
    this.guard(scope);const me=await this.client.request('getMe');this.guard(scope);
    if(me['@type']!=='user'||!exactId(me.id)||me.id<=0||this.owner&&this.owner.userId!==me.id){this.suspend();throw new Error('当前账号无法确认');}
    const owner:ScheduledSubmissionOwner={mode:this.mode?'demo':'live',userId:me.id};this.owner=owner;return owner;
  }
  private effectiveClock(clock:number,at:number):number{const elapsed=this.now()-at;if(!Number.isSafeInteger(elapsed)||elapsed<0||elapsed>60000)throw new Error('读取时间已变化或超时，请重新核对');return clock+Math.ceil(elapsed/1000);}
  private async context(scope:number):Promise<Context>{
    const owner=await this.account(scope),chatId=this.state.chatId,revision=this.revision,sampleAt=this.now();
    const [chat,page,option,time]=await Promise.all([this.client.request('getChat',{chat_id:chatId}),this.client.request('getChatScheduledMessages',{chat_id:chatId}),this.client.request('getOption',{name:'message_text_length_max'}),this.client.request('getOption',{name:'unix_time'})]);this.guard(scope);
    const type=asObject(chat.type),basic=type['@type']==='chatTypeBasicGroup',peer=basic?type.basic_group_id:type.supergroup_id;
    if(!exactId(peer)||peer<=0||!['chatTypeBasicGroup','chatTypeSupergroup'].includes(type['@type']))throw new Error('首版仅支持普通群创建定时文字');
    this.peerId=peer;this.peerKind=type['@type'];
    const group=basic?await this.client.request('getBasicGroup',{basic_group_id:peer}):await this.client.request('getSupergroup',{supergroup_id:peer});this.guard(scope);
    const clock=schedulingClock(time),access=scheduledCreationAccess(chat,group,owner.userId,this.effectiveClock(clock,sampleAt),option),fingerprint=scheduledCreationQueueFingerprint(page,chatId);
    if(chat.id!==chatId)throw new Error('群目标已变化');
    await this.account(scope);this.guard(scope);if(revision!==this.revision)throw new Error('读取期间群权限或定时队列已变化');
    return {access,page,fingerprint,clock,sampleAt,revision};
  }
  private same(left:Context,right:Context):boolean{return left.revision===right.revision&&left.access.identity===right.access.identity&&left.fingerprint===right.fingerprint&&right.clock>=left.clock-5;}
  private future(date:number,context:Context):void{requireFutureSchedule(date,this.effectiveClock(context.clock,context.sampleAt));if(this.customParts&&localScheduledTimestamp(this.customParts)!==date)throw new Error('本地时区已变化，请重新选择日期与时间');if(scheduledCreationQueue(context.page,this.state.chatId).some(row=>asObject(row.scheduling_state).send_date===date))throw new Error('计划时间与已有队列消息相同，请选择其他时间');}
  async open(chatId:number):Promise<void>{
    if(this.stopped||this.mutating||!this.allowed()||this.mode!==this.client.synthetic||!exactId(chatId))throw new Error('当前不能创建定时文字');
    this.cancelCompletion();const scope=this.state.scope+1;this.owner=undefined;this.marker=undefined;this.source=undefined;this.plan=undefined;this.recovery=undefined;this.customParts=undefined;this.peerId=0;this.peerKind='';
    this.state={...emptyScheduledTextCreation(scope),active:true,chatId,sources:[0],loading:true};this.changed();
    try{
      const owner=await this.account(scope);if(!this.journal)throw new Error('定时文字提交保护存储不可用');
      const marker=await this.journal.load(owner);this.guard(scope);await this.account(scope);this.marker=marker;
      const unresolved=marker?.chatId??this.uncertain.get(this.key(owner));
      if(unresolved){this.state.pendingChatId=unresolved;this.state.status='unconfirmed';this.state.error='此前创建结果未确认，请先检查原目标的定时队列；不会按正文自动重试。';return;}
      const source=await this.context(scope);this.guard(scope);this.source=source;this.state.title=source.access.title;this.state.limit=source.access.limit;this.state.sources=source.access.sources;this.state.status='editing';
    }catch(error){if(this.owns(scope)){this.clearPrivate();this.state.status='unavailable';this.state.error=error instanceof Error?error.message:'定时文字来源读取失败';}}
    finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
  }
  private editable(scope:number):void{this.guard(scope);if(!this.source||this.state.loading||this.state.busy||this.state.status!=='editing')throw new Error('请关闭后重新核对群来源');}
  setText(scope:number,text:string):void{this.editable(scope);if(typeof text!=='string'||text.length>8192)throw new Error('独立定时正文过长');this.state.text=text;this.plan=undefined;this.state.error='';this.changed();}
  async choose(scope:number,minutes:number):Promise<void>{
    this.editable(scope);if(![30,120,1440].includes(minutes))throw new Error('请选择有效的未来时间');const previous=this.source!;this.customParts=undefined;this.state.busy=true;this.state.sources=[0];this.changed();
    try{const actual=await this.context(scope);this.guard(scope);if(!this.same(previous,actual))throw new Error('群来源或完整队列已变化');const date=actual.clock+minutes*60;this.future(date,actual);this.source=actual;this.state.selectedDate=date;this.state.sources=actual.access.sources;this.state.error='';}
    catch(error){if(this.owns(scope))this.stale(error instanceof Error?error.message:'未来时间无法确认');}
    finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  async prepareCustom(scope:number):Promise<ScheduledCreationWindow>{
    this.editable(scope);const previous=this.source!;this.state.busy=true;this.state.sources=[0];this.state.error='';this.changed();
    try{const actual=await this.context(scope);this.guard(scope);if(!this.same(previous,actual))throw new Error('群来源或完整队列已变化');this.source=actual;this.state.sources=actual.access.sources;
      const clock=this.effectiveClock(actual.clock,actual.sampleAt),selected=this.state.selectedDate>clock+180&&this.state.selectedDate<=clock+2592000?this.state.selectedDate:Math.ceil((clock+7200)/60)*60;
      if(this.customParts&&this.state.selectedDate&&localScheduledTimestamp(this.customParts)!==this.state.selectedDate)throw new Error('本地时区已变化，请重新开始日期选择');
      return {clock,selected};
    }catch(error){if(this.owns(scope))this.stale(error instanceof Error?error.message:'日期来源无法确认');throw error;}
    finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  async chooseDate(scope:number,parts:LocalScheduledTime):Promise<void>{
    this.editable(scope);const date=localScheduledTimestamp(parts),copy:LocalScheduledTime={...parts},previous=this.source!;this.state.busy=true;this.state.sources=[0];this.state.error='';this.changed();
    try{const actual=await this.context(scope);this.guard(scope);if(!this.same(previous,actual))throw new Error('群来源或完整队列已变化');if(localScheduledTimestamp(copy)!==date)throw new Error('选择期间本地时区已变化');this.customParts=undefined;this.future(date,actual);this.customParts=copy;this.source=actual;this.state.selectedDate=date;this.state.sources=actual.access.sources;this.plan=undefined;}
    catch(error){if(this.owns(scope))this.stale(error instanceof Error?error.message:'日期选择无法确认');}
    finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  edit(scope:number):void{this.guard(scope);if(!this.state.busy&&this.state.status==='review'){this.plan=undefined;this.state.status='editing';this.changed();}}
  async review(scope:number):Promise<void>{
    this.editable(scope);const text=scheduledCreationText(this.state.text,this.state.limit),date=this.state.selectedDate,previous=this.source!;this.future(date,previous);this.state.busy=true;this.state.sources=[0];this.state.error='';this.changed();
    try{const actual=await this.context(scope);this.guard(scope);if(!this.same(previous,actual))throw new Error('群来源、权限或完整队列已变化');scheduledCreationText(text,actual.access.limit);this.future(date,actual);this.plan={context:actual,text,date,at:this.now()};this.state.sources=actual.access.sources;this.state.status='review';}
    catch(error){if(this.owns(scope))this.stale(error instanceof Error?error.message:'创建范围无法核对');}
    finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  private fresh(scope:number,plan:Plan,actual:Context):void{this.guard(scope);if(this.plan!==plan||!this.same(plan.context,actual)||this.now()<plan.at||this.now()-plan.at>60000)throw new Error('原群权限、完整队列或确认时效已变化');this.future(plan.date,actual);}
  private unknown(owner:ScheduledSubmissionOwner,chatId:number,dispatched:boolean):void{this.uncertain.set(this.key(owner),chatId);this.clearPrivate();this.state.pendingChatId=chatId;this.state.messageId=0;this.state.status='unconfirmed';this.state.error=dispatched?'创建可能已提交，原请求的服务器身份和完整队列尚未确认。请先检查原目标，不会自动重试。':'本次尚未派发；提交保护需要检查，请先核对原目标的定时队列。';}
  private cancelCompletion():void{const job=this.completion;this.completion=undefined;if(job?.timer)clearTimeout(job.timer);if(job?.wake)job.wake(undefined);}
  private async terminal(scope:number,receipt:TdObject,plan:Plan,owner:ScheduledSubmissionOwner,sendingId:number):Promise<TdObject>{
    const job=this.completion;if(!job||job.scope!==scope||job.overflow)throw new Error('发送关联范围已变化');
    if(receipt.sending_state==null)return scheduledCreationReceipt(receipt,undefined,this.state.chatId,owner.userId,plan.text,plan.date,sendingId);
    const ready=job.updates.filter(update=>update.old_message_id===receipt.id);if(ready.length>1)throw new Error('原请求成功关联存在歧义');
    let update:TdObject|undefined=ready[0];
    if(!update){job.oldId=Number(receipt.id);update=await new Promise<TdObject|undefined>(resolve=>{job.wake=resolve;job.timer=setTimeout(()=>{job.wake=undefined;resolve(undefined);},this.waitMs);});}
    this.guard(scope);if(job.overflow)throw new Error('发送关联更新超过本地范围');
    return scheduledCreationReceipt(receipt,update,this.state.chatId,owner.userId,plan.text,plan.date,sendingId);
  }
  async confirm(scope:number):Promise<void>{
    this.guard(scope);const plan=this.plan,owner=this.owner,chatId=this.state.chatId;
    if(!plan||!owner||!this.journal||this.state.status!=='review'||this.state.busy||this.state.loading||this.mutating)throw new Error('请先独立核对定时文字');
    let protecting=false,dispatched=false;this.mutating=true;this.state.busy=true;this.state.sources=[0];this.state.error='';this.changed();
    try{
      this.fresh(scope,plan,await this.context(scope));protecting=true;this.uncertain.set(this.key(owner),chatId);
      const reserved=await this.journal.reserve(owner,chatId,this.now());this.guard(scope);this.marker=reserved;
      const actual=await this.context(scope);this.fresh(scope,plan,actual);
      const pending=await this.journal.load(owner);this.guard(scope);if(!sameMarker(pending,reserved))throw new Error('提交保护已变化');
      await this.account(scope);this.fresh(scope,plan,actual);
      const clockAt=this.now(),clock=schedulingClock(await this.client.request('getOption',{name:'unix_time'}));this.guard(scope);this.fresh(scope,plan,actual);requireFutureSchedule(plan.date,this.effectiveClock(clock,clockAt));
      if(ScheduledTextCreation.sendingSequence>=2147483647)throw new Error('本进程发送关联号已用尽，请重启应用');
      const sendingId=++ScheduledTextCreation.sendingSequence;this.completion={scope,chatId,updates:[],overflow:false};
      const options:TdObject={'@type':'messageSendOptions',suggested_post_info:null,disable_notification:false,from_background:false,protect_content:false,allow_paid_broadcast:false,paid_message_star_count:0,update_order_of_installed_sticker_sets:false,scheduling_state:{'@type':'messageSchedulingStateSendAtDate',send_date:plan.date,repeat_period:0},effect_id:'0',sending_id:sendingId,only_preview:false};
      const content:TdObject={'@type':'inputMessageText',text:{'@type':'formattedText',text:plan.text,entities:[]},link_preview_options:{'@type':'linkPreviewOptions',is_disabled:true,url:'',force_small_media:false,force_large_media:false,show_above_text:false},clear_draft:false};
      dispatched=true;const receipt=await this.client.request('sendMessage',{chat_id:chatId,topic_id:null,reply_to:null,options,reply_markup:null,input_message_content:content});this.guard(scope);
      const terminal=await this.terminal(scope,receipt,plan,owner,sendingId);this.guard(scope);
      const after=await this.context(scope);this.guard(scope);if(after.access.identity!==actual.access.identity)throw new Error('提交后的群权限或来源已变化');
      const messageId=proveScheduledCreation(actual.page,after.page,terminal,chatId,owner.userId,plan.text,plan.date,this.effectiveClock(after.clock,after.sampleAt));
      await this.journal.clear(owner,reserved);this.guard(scope);this.uncertain.delete(this.key(owner));this.marker=undefined;this.source=undefined;this.plan=undefined;this.customParts=undefined;this.state.text='';this.state.selectedDate=0;this.state.messageId=messageId;this.state.status='created';this.state.sources=after.revision===this.revision&&terminal.can_be_saved===true?after.access.sources:[0];
    }catch(error){if(this.owns(scope)){if(protecting)this.unknown(owner,chatId,dispatched);else this.stale(error instanceof Error?error.message:'创建前核对失败');}}
    finally{this.cancelCompletion();this.mutating=false;if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  private async recoveryContext(scope:number):Promise<string>{
    await this.account(scope);if(this.state.pendingChatId!==this.state.chatId)throw new Error('请先打开原目标的定时队列，再核对解除');
    const revision=this.revision,chatId=this.state.chatId,[chat,page]=await Promise.all([this.client.request('getChat',{chat_id:chatId}),this.client.request('getChatScheduledMessages',{chat_id:chatId})]);this.guard(scope);
    if(chat['@type']!=='chat'||chat.id!==chatId||typeof chat.title!=='string'||!chat.title.trim()||typeof chat.has_protected_content!=='boolean')throw new Error('原目标无法确认');
    const rows=scheduledCreationQueue(page,chatId),fingerprint=scheduledCreationQueueFingerprint(page,chatId);await this.account(scope);this.guard(scope);if(revision!==this.revision)throw new Error('检查期间原队列已变化');
    this.state.title=chat.title;this.state.sources=chat.has_protected_content===false&&rows.every(row=>row.can_be_saved===true)?[chatId]:[0];
    return JSON.stringify([chat.id,chat.title,chat.has_protected_content,fingerprint]);
  }
  async reviewRecovery(scope:number):Promise<void>{
    this.guard(scope);if(!this.owner||!this.journal||this.state.status!=='unconfirmed'||this.state.busy||this.state.loading||this.mutating)throw new Error('请先检查原定时队列');this.state.busy=true;this.state.sources=[0];this.state.error='';this.changed();
    try{const owner=await this.account(scope),actual=await this.journal.load(owner);this.guard(scope);if(!sameMarker(actual,this.marker)){this.marker=actual;this.state.pendingChatId=actual?.chatId??this.state.pendingChatId;throw new Error('保护标记已重新读取，请再次检查原队列');}const fingerprint=await this.recoveryContext(scope);this.guard(scope);this.recovery={marker:actual,fingerprint,revision:this.revision,at:this.now()};this.state.status='recovery-review';}
    catch(error){if(this.owns(scope)){this.recovery=undefined;this.state.sources=[0];this.state.error=error instanceof Error?error.message:'原队列无法核对';}}
    finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  async confirmRecovery(scope:number):Promise<void>{
    this.guard(scope);const recovery=this.recovery,owner=this.owner;if(!owner||!this.journal||!recovery||this.state.status!=='recovery-review'||this.state.busy||this.mutating)throw new Error('请重新核对解除范围');this.mutating=true;this.state.busy=true;this.state.sources=[0];this.changed();
    try{const fingerprint=await this.recoveryContext(scope);this.guard(scope);if(this.recovery!==recovery||recovery.revision!==this.revision||recovery.fingerprint!==fingerprint||this.now()<recovery.at||this.now()-recovery.at>60000)throw new Error('原队列或解除确认时间已变化');const actual=await this.journal.load(owner);this.guard(scope);await this.account(scope);if(!sameMarker(actual,recovery.marker))throw new Error('保护标记已变化');if(recovery.revision!==this.revision||this.now()<recovery.at||this.now()-recovery.at>60000)throw new Error('解除范围已变化');if(actual)await this.journal.clear(owner,actual);this.guard(scope);this.uncertain.delete(this.key(owner));this.marker=undefined;this.clearPrivate();this.state.pendingChatId=0;this.state.status='resolved';this.state.error='本地提交保护已解除；没有发送、取消或修改任何消息。请关闭后重新开始。';}
    catch(error){if(this.owns(scope)){this.recovery=undefined;this.state.status='unconfirmed';this.state.sources=[0];this.state.error=error instanceof Error?error.message:'解除未确认，请重新读取';}}
    finally{this.mutating=false;if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  close(scope:number):void{if(scope===this.state.scope){this.cancelCompletion();this.state=emptyScheduledTextCreation(scope+1);this.source=undefined;this.plan=undefined;this.recovery=undefined;this.customParts=undefined;this.peerId=0;this.peerKind='';this.owner=undefined;this.marker=undefined;this.changed();}}
  suspend():void{this.close(this.state.scope);}
  stop():void{if(!this.stopped){this.suspend();this.stopped=true;this.unsubscribe();this.listeners.clear();}}
}
