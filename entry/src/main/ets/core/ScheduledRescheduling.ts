import {asObject} from './Models';
import type {TdObject} from './Models';
import {TdClient} from './TdClient';
import {messageSchedule} from './MessageSchedule';
import {scheduledPreview} from './ScheduledMessages';
import {scheduledServerIdentity,scheduledMessageId,schedulingClock,requireFutureSchedule} from './ScheduledMessageIdentity';
import {localScheduledTimestamp} from './LocalScheduledTime';
import type {LocalScheduledTime} from './LocalScheduledTime';
export interface CustomScheduleWindow {clock:number;selected:number;}
export interface ReschedulingSnapshot {scope:number;active:boolean;chatId:number;messageId:number;newId:number;title:string;text:string;sources:number[];originalDate:number;selectedDate:number;repeatPeriod:number;loading:boolean;busy:boolean;status:string;error:string;}
export function emptyRescheduling(scope:number=0):ReschedulingSnapshot{return {scope,active:false,chatId:0,messageId:0,newId:0,title:'',text:'',sources:[],originalDate:0,selectedDate:0,repeatPeriod:0,loading:false,busy:false,status:'idle',error:''};}
const exactId=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value!==0;
function messageProof(raw:TdObject):TdObject{return {'@type':'message',id:raw.id,chat_id:raw.chat_id,sender_id:raw.sender_id,is_outgoing:raw.is_outgoing,sending_state:raw.sending_state??null,scheduling_state:raw.scheduling_state,content:raw.content,topic_id:raw.topic_id??null,reply_to:raw.reply_to??null,forward_info:raw.forward_info??null,import_info:raw.import_info??null,media_album_id:raw.media_album_id??null,can_be_saved:raw.can_be_saved,ephemeral_content:raw.ephemeral_content??null,self_destruct_type:raw.self_destruct_type??null};}
function queueProof(page:TdObject,chatId:number):TdObject[]{
  if(page['@type']!=='messages'||!Array.isArray(page.messages)||page.messages.length>1000||page.total_count!==page.messages.length)throw new Error('完整定时队列无法核对');
  let previous=Infinity;const rows:TdObject[]=[];
  for(const value of page.messages){const raw=asObject(value),identity=scheduledServerIdentity(raw.id),schedule=messageSchedule(raw);if(raw['@type']!=='message'||raw.chat_id!==chatId||!exactId(raw.id)||raw.id>=previous||!identity||!schedule.known||schedule.kind==='none'||schedule.kind==='atDate'&&schedule.sendDate!==identity.sendDate)throw new Error('队列包含尚不能核对的消息身份或定时状态');previous=raw.id;rows.push(messageProof(raw));}
  return rows;
}
interface Target {message:TdObject;queue:TdObject[];identity:string;revision:number;clock:number;title:string;text:string;sources:number[];date:number;repeat:number;serverId:number;}
interface Plan {target:Target;date:number;at:number;}
export class ScheduledRescheduling {
  private state:ReschedulingSnapshot=emptyRescheduling();private source?:Target;private plan?:Plan;private customParts?:LocalScheduledTime;private owner=0;private revision=0;private mutating=false;private stopped=false;private mode:boolean;
  private client:TdClient;private allowed:()=>boolean;private now:()=>number;private listeners=new Set<()=>void>();private unsubscribe:()=>void;
  constructor(client:TdClient,allowed:()=>boolean,now:()=>number=Date.now){
    this.client=client;this.allowed=allowed;this.now=now;this.mode=client.synthetic;
    this.unsubscribe=client.subscribe(update=>{
      if(update['@type']==='updateAuthorizationState'&&asObject(update.authorization_state)['@type']!=='authorizationStateReady'){this.suspend();return;}
      if(!this.state.active)return;const chat=update.chat_id??asObject(update.message).chat_id??asObject(update.chat).id;
      if(chat===this.state.chatId&&['updateNewChat','updateChatTitle','updateChatHasProtectedContent','updateChatHasScheduledMessages','updateNewMessage','updateMessageContent','updateMessageEdited','updateMessageSendSucceeded','updateMessageSendFailed','updateDeleteMessages'].includes(update['@type'])){++this.revision;this.state.sources=[0];if(!this.state.loading&&!this.state.busy&&['editing','review'].includes(this.state.status)){this.stale('消息或定时队列已变化，请返回重新读取');}else this.changed();}
    });
  }
  subscribe(fn:()=>void):()=>void{this.listeners.add(fn);return()=>this.listeners.delete(fn);}
  snapshot():ReschedulingSnapshot{return {...this.state,sources:this.state.sources.slice()};}
  private changed():void{if(!this.stopped)this.listeners.forEach(fn=>fn());}
  private owns(scope:number):boolean{return !this.stopped&&this.state.active&&this.state.scope===scope;}
  private guard(scope:number):void{if(!this.owns(scope)||!this.allowed()||this.mode!==this.client.synthetic)throw new Error('改期页面或账号状态已变化');}
  private stale(error:string):void{this.source=undefined;this.plan=undefined;this.customParts=undefined;this.state.title='';this.state.text='';this.state.sources=[0];this.state.status='stale';this.state.error=error;this.changed();}
  private async account(scope:number):Promise<void>{this.guard(scope);const me=await this.client.request('getMe');this.guard(scope);if(me['@type']!=='user'||!exactId(me.id)||me.id<=0||this.owner&&this.owner!==me.id){this.suspend();throw new Error('账号无法确认');}this.owner=me.id;}
  private async target(scope:number,messageId:number):Promise<Target>{
    await this.account(scope);const chatId=this.state.chatId,revision=this.revision;
    const [chat,message,properties,option,page]=await Promise.all([this.client.request('getChat',{chat_id:chatId}),this.client.request('getMessage',{chat_id:chatId,message_id:messageId}),this.client.request('getMessageProperties',{chat_id:chatId,message_id:messageId}),this.client.request('getOption',{name:'unix_time'}),this.client.request('getChatScheduledMessages',{chat_id:chatId})]);this.guard(scope);
    const identity=scheduledServerIdentity(message.id),schedule=messageSchedule(message),state=asObject(message.scheduling_state),body=asObject(message.content),text=asObject(body.text),sender=asObject(message.sender_id),clock=schedulingClock(option);
    if(chat['@type']!=='chat'||chat.id!==chatId||typeof chat.title!=='string'||!chat.title.trim()||chat.title.length>512||/[\u0000-\u001f\u007f]/.test(chat.title)||typeof chat.has_protected_content!=='boolean'||!['chatTypePrivate','chatTypeBasicGroup','chatTypeSupergroup'].includes(asObject(chat.type)['@type']))throw new Error('会话来源无法确认');
    if(message['@type']!=='message'||message.id!==messageId||message.chat_id!==chatId||!identity||!schedule.known||schedule.kind!=='atDate'||schedule.sendDate!==identity.sendDate||schedule.sendDate<=clock||![0,86400,604800,1209600,2592000,7862400,15724800,31536000].includes(schedule.repeatPeriod)||Object.keys(state).some(key=>!['@type','send_date','repeat_period'].includes(key)))throw new Error('首版仅支持身份已确认、尚未到期的按日期定时消息');
    if(message.is_outgoing!==true||message.sending_state!=null||sender['@type']!=='messageSenderUser'||sender.user_id!==this.owner||body['@type']!=='messageText'||text['@type']!=='formattedText'||typeof text.text!=='string'||!text.text.trim()||text.text.length>16384||!Array.isArray(text.entities)||message.forward_info!=null||message.import_info!=null||message.topic_id!=null||message.self_destruct_type!=null||message.ephemeral_content!=null||!(message.media_album_id===0||message.media_album_id==='0')||message.is_channel_post===true||message.via_bot_user_id!=null&&message.via_bot_user_id!==0||message.sender_business_bot_user_id!=null&&message.sender_business_bot_user_id!==0||message.paid_message_star_count!=null&&message.paid_message_star_count!==0||message.is_paid_star_suggested_post===true||message.is_paid_gram_suggested_post===true)throw new Error('首版仅支持本人普通文字，暂不改期相册、转发、话题或特殊消息');
    if(properties['@type']!=='messageProperties'||properties.can_edit_scheduling_state!==true)throw new Error('当前没有修改此消息定时时间的权限');
    const queue=queueProof(page,chatId),original=messageProof(message),matches=queue.filter(row=>row.id===messageId);
    if(matches.length!==1||JSON.stringify(matches[0])!==JSON.stringify(original))throw new Error('原消息与完整队列不一致');
    if(queue.some(row=>row.id!==messageId&&messageSchedule(row).sendDate===schedule.sendDate))throw new Error('同一发送时间还有其他消息，请在官方客户端核对批量范围');
    await this.account(scope);this.guard(scope);if(revision!==this.revision)throw new Error('读取期间消息或队列已变化');
    const sources=chat.has_protected_content===false&&message.can_be_saved===true&&properties.can_be_saved===true&&properties.has_protected_content_by_current_user===false&&properties.has_protected_content_by_other_user===false?[chatId]:[0];
    return {message:original,queue,identity:JSON.stringify([chat.id,chat.title,chat.type,chat.has_protected_content,original,properties.can_edit_scheduling_state,properties.can_be_saved,properties.has_protected_content_by_current_user,properties.has_protected_content_by_other_user]),revision,clock,title:chat.title,text:scheduledPreview(message).text,sources,date:schedule.sendDate,repeat:schedule.repeatPeriod,serverId:identity.serverId};
  }
  private future(date:number,target:Target):void{requireFutureSchedule(date,target.clock);scheduledMessageId(target.serverId,date);if(this.customParts&&localScheduledTimestamp(this.customParts)!==date)throw new Error('本地时区已变化，请重新选择日期与时间');if(target.queue.some(row=>row.id!==target.message.id&&messageSchedule(row).sendDate===date))throw new Error('新时间与其他队列消息重合，请选择其他时间');}
  private same(left:Target,right:Target):boolean{return left.identity===right.identity&&left.revision===right.revision&&JSON.stringify(left.queue)===JSON.stringify(right.queue)&&right.clock>=left.clock-5;}
  async open(chatId:number,messageId:number):Promise<void>{
    if(this.stopped||this.mutating||!this.allowed()||this.mode!==this.client.synthetic||!exactId(chatId)||!scheduledServerIdentity(messageId))throw new Error('当前不能核对这条定时消息的改期');
    const scope=this.state.scope+1;this.owner=0;this.source=undefined;this.plan=undefined;this.customParts=undefined;this.state={...emptyRescheduling(scope),active:true,chatId,messageId,sources:[0],loading:true};this.changed();
    try{const source=await this.target(scope,messageId);this.guard(scope);this.source=source;this.state.title=source.title;this.state.text=source.text;this.state.sources=source.sources;this.state.originalDate=source.date;this.state.selectedDate=source.date;this.state.repeatPeriod=source.repeat;this.state.status='editing';}
    catch(error){if(this.owns(scope))this.stale(error instanceof Error?error.message:'改期来源无法确认');}
    finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
  }
  async choose(scope:number,minutes:number):Promise<void>{
    this.guard(scope);const source=this.source;if(!source||this.state.busy||this.state.loading||this.state.status!=='editing'||![30,120,1440].includes(minutes))throw new Error('请重新选择有效的未来时间');this.customParts=undefined;this.state.busy=true;this.state.sources=[0];this.state.error='';this.changed();
    try{const actual=await this.target(scope,this.state.messageId);this.guard(scope);if(!this.same(source,actual))throw new Error('原消息、权限或完整队列已变化');const date=actual.clock+minutes*60;this.future(date,actual);this.source=actual;this.state.sources=actual.sources;this.state.selectedDate=date;this.plan=undefined;}
    catch(error){if(this.owns(scope))this.stale(error instanceof Error?error.message:'新时间无法确认');}
    finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  async prepareCustom(scope:number):Promise<CustomScheduleWindow>{
    this.guard(scope);const source=this.source;if(!source||this.state.busy||this.state.loading||this.state.status!=='editing')throw new Error('请返回重新核对消息');this.state.busy=true;this.state.sources=[0];this.state.error='';this.changed();
    try{const actual=await this.target(scope,this.state.messageId);this.guard(scope);if(!this.same(source,actual))throw new Error('原消息、权限或完整队列已变化');this.source=actual;this.state.sources=actual.sources;const selected=this.state.selectedDate!==actual.date&&this.state.selectedDate>actual.clock+180&&this.state.selectedDate<=actual.clock+2592000?this.state.selectedDate:Math.ceil((actual.clock+7200)/60)*60;return {clock:actual.clock,selected};}
    catch(error){if(this.owns(scope))this.stale(error instanceof Error?error.message:'日期来源无法确认');throw error;}
    finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  async chooseDate(scope:number,parts:LocalScheduledTime):Promise<void>{
    this.guard(scope);const source=this.source;if(!source||this.state.busy||this.state.loading||this.state.status!=='editing')throw new Error('请重新选择有效的未来时间');
    // Copy and validate before any await; caller-owned picker state cannot alter the chosen date.
    const date=localScheduledTimestamp(parts),copy:LocalScheduledTime={...parts};this.state.busy=true;this.state.sources=[0];this.state.error='';this.changed();
    try{const actual=await this.target(scope,this.state.messageId);this.guard(scope);if(!this.same(source,actual))throw new Error('原消息、权限或完整队列已变化');if(localScheduledTimestamp(copy)!==date)throw new Error('选择期间本地时区已变化');this.customParts=undefined;this.future(date,actual);this.customParts=copy;this.source=actual;this.state.sources=actual.sources;this.state.selectedDate=date;this.plan=undefined;}
    catch(error){if(this.owns(scope))this.stale(error instanceof Error?error.message:'新日期无法确认');}
    finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  edit(scope:number):void{this.guard(scope);if(!this.state.busy&&this.state.status==='review'){this.plan=undefined;this.state.status='editing';this.changed();}}
  async review(scope:number):Promise<void>{
    this.guard(scope);const source=this.source,date=this.state.selectedDate;if(!source||date===source.date||this.state.busy||this.state.loading||this.state.status!=='editing')throw new Error('请先选择新的未来时间');this.state.busy=true;this.state.sources=[0];this.state.error='';this.changed();
    try{const actual=await this.target(scope,this.state.messageId);this.guard(scope);if(!this.same(source,actual))throw new Error('原消息或完整队列已变化');this.future(date,actual);this.plan={target:actual,date,at:this.now()};this.state.sources=actual.sources;this.state.status='review';}
    catch(error){if(this.owns(scope))this.stale(error instanceof Error?error.message:'改期范围无法确认');}
    finally{if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  async confirm(scope:number):Promise<void>{
    this.guard(scope);const plan=this.plan;if(!plan||this.state.busy||this.state.loading||this.mutating||this.state.status!=='review')throw new Error('请重新核对改期');this.mutating=true;this.state.busy=true;this.state.sources=[0];this.state.error='';this.changed();let dispatched=false;
    try{
      const actual=await this.target(scope,this.state.messageId);this.guard(scope);if(this.plan!==plan||!this.same(plan.target,actual)||this.now()<plan.at||this.now()-plan.at>60000)throw new Error('来源、权限或核对时间已变化');this.future(plan.date,actual);
      const scheduling_state:TdObject={'@type':'messageSchedulingStateSendAtDate',send_date:plan.date,repeat_period:actual.repeat},newId=scheduledMessageId(actual.serverId,plan.date);
      dispatched=true;const receipt=await this.client.request('editMessageSchedulingState',{chat_id:this.state.chatId,message_id:this.state.messageId,scheduling_state});this.guard(scope);if(receipt['@type']!=='ok')throw new Error('改期回执无法确认');
      const after=await this.target(scope,newId);this.guard(scope);const expected={...actual.message,id:newId,scheduling_state},queue=actual.queue.map(row=>row.id===this.state.messageId?expected:row).sort((a,b)=>Number(b.id)-Number(a.id));
      if(after.serverId!==actual.serverId||JSON.stringify(after.message)!==JSON.stringify(expected)||JSON.stringify(after.queue)!==JSON.stringify(queue))throw new Error('确切新消息身份、内容或完整队列回读不一致');
      this.state.newId=newId;this.state.sources=after.sources;this.source=undefined;this.plan=undefined;this.customParts=undefined;this.state.status='rescheduled';
    }catch(_){if(this.owns(scope)){this.source=undefined;this.plan=undefined;this.state.title='';this.state.text='';this.state.sources=[0];this.state.originalDate=0;this.state.selectedDate=0;this.state.repeatPeriod=0;this.state.status=dispatched?'unconfirmed':'stale';this.state.error=dispatched?'改期可能已提交，完整队列结果未确认。请返回刷新，不会自动重试。':'消息、队列、权限或确认时间已变化，请返回重新读取';}}
    finally{this.mutating=false;if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  close(scope:number):void{if(scope===this.state.scope){this.state=emptyRescheduling(scope+1);this.source=undefined;this.plan=undefined;this.customParts=undefined;this.owner=0;this.changed();}}
  suspend():void{this.close(this.state.scope);}
  stop():void{if(!this.stopped){this.suspend();this.stopped=true;this.unsubscribe();this.listeners.clear();}}
}
