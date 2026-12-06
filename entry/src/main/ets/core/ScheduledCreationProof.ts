import {asObject} from './Models';
import type {TdObject} from './Models';
import {messageSchedule} from './MessageSchedule';
import {scheduledServerIdentity,requireFutureSchedule} from './ScheduledMessageIdentity';

// Pure checks only. Callers must fetch fresh account/chat/group/clock/queue at each
// boundary; this module neither dispatches a request nor proves future delivery.
export interface ScheduledCreationAccess {title:string;sources:number[];identity:string;limit:number;}
const id=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value!==0;
const clone=(value:TdObject):TdObject=>JSON.parse(JSON.stringify(value)) as TdObject;
function canonical(value:unknown):string {
  if(Array.isArray(value))return `[${value.map(canonical).join(',')}]`;
  if(value&&typeof value==='object'){const raw=value as {[key:string]:unknown};return `{${Object.keys(raw).filter(key=>key!=='@extra').sort().map(key=>`${JSON.stringify(key)}:${canonical(raw[key])}`).join(',')}}`;}
  return JSON.stringify(value);
}
export function scheduledCreationAccess(chat:TdObject,group:TdObject,ownerId:number,clock:number,option:TdObject):ScheduledCreationAccess {
  const type=asObject(chat.type),kind=type['@type'],sender=asObject(chat.message_sender_id),status=asObject(group.status),role=status['@type'];
  if(!id(ownerId)||ownerId<=0||!Number.isInteger(clock)||clock<=0||chat['@type']!=='chat'||!id(chat.id)||typeof chat.title!=='string'||!chat.title.trim()||chat.title.length>512||/[\u0000-\u001f\u007f]/.test(chat.title)||typeof chat.has_protected_content!=='boolean'||chat.message_auto_delete_time!==0||chat.business_bot_manage_bar!=null||sender['@type']!=='messageSenderUser'||sender.user_id!==ownerId)throw new Error('普通群来源、发送者或自动删除范围无法确认');
  if(kind==='chatTypeBasicGroup'){
    if(!id(type.basic_group_id)||type.basic_group_id<=0||group['@type']!=='basicGroup'||group.id!==type.basic_group_id||group.is_active!==true||group.upgraded_to_supergroup_id!==0)throw new Error('仅支持明确有效的普通群');
  }else if(kind==='chatTypeSupergroup'){
    if(!id(type.supergroup_id)||type.supergroup_id<=0||type.is_channel!==false||group['@type']!=='supergroup'||group.id!==type.supergroup_id||group.is_channel!==false||group.is_forum!==false||group.is_direct_messages_group!==false||group.paid_message_star_count!==0)throw new Error('论坛、频道、付费或未知群范围暂不支持');
  }else throw new Error('首版仅支持普通群创建定时文字');
  const elevated=role==='chatMemberStatusAdministrator'||role==='chatMemberStatusCreator'&&status.is_member===true;
  const member=role==='chatMemberStatusMember'||role==='chatMemberStatusRestricted'&&status.is_member===true;
  if(!elevated&&!member||role==='chatMemberStatusMember'&&(!Number.isInteger(status.member_until_date)||Number(status.member_until_date)<0||Number(status.member_until_date)>0&&Number(status.member_until_date)<=clock)||!elevated&&(asObject(chat.permissions).can_send_basic_messages!==true||role==='chatMemberStatusRestricted'&&asObject(status.permissions).can_send_basic_messages!==true))throw new Error('当前群成员身份或基本文字发送权限无法确认');
  const raw=option.value;
  if(option['@type']!=='optionValueInteger'||typeof raw!=='string'||!/^([1-9]\d{0,3})$/.test(raw)||Number(raw)>4096)throw new Error('普通文字长度上限无法确认');
  const identity=canonical([chat.id,chat.title,chat.type,chat.message_sender_id,chat.has_protected_content,chat.message_auto_delete_time,chat.business_bot_manage_bar??null,chat.permissions,group,Number(raw)]);
  return {title:chat.title,sources:chat.has_protected_content?[0]:[chat.id],identity,limit:Number(raw)};
}
export function scheduledCreationText(text:string,limit:number):string {
  if(typeof text!=='string'||!Number.isInteger(limit)||limit<1||limit>4096||!text.trim()||text.length>limit*2||Array.from(text).length>limit||/[\u0000-\u0008\u000b-\u001f\u007f]/.test(text)||Array.from(text).some(ch=>ch.length===1&&ch.charCodeAt(0)>=0xd800&&ch.charCodeAt(0)<=0xdfff))throw new Error('请输入长度有效的普通文字，不能包含无效编码或控制字符');
  return text;
}
function messageProof(raw:TdObject):TdObject {
  return clone({'@type':'message',id:raw.id,chat_id:raw.chat_id,sender_id:raw.sender_id,receiver_id:raw.receiver_id??null,sending_state:raw.sending_state??null,scheduling_state:raw.scheduling_state,is_outgoing:raw.is_outgoing,can_be_saved:raw.can_be_saved,is_channel_post:raw.is_channel_post??false,is_paid_star_suggested_post:raw.is_paid_star_suggested_post??false,is_paid_gram_suggested_post:raw.is_paid_gram_suggested_post??false,guest_bot_caller_id:raw.guest_bot_caller_id??null,suggested_post_info:raw.suggested_post_info??null,reply_markup:raw.reply_markup??null,effect_id:raw.effect_id??'0',forward_info:raw.forward_info??null,import_info:raw.import_info??null,reply_to:raw.reply_to??null,topic_id:raw.topic_id??null,self_destruct_type:raw.self_destruct_type??null,via_bot_user_id:raw.via_bot_user_id??0,sender_business_bot_user_id:raw.sender_business_bot_user_id??0,paid_message_star_count:raw.paid_message_star_count??0,media_album_id:raw.media_album_id??null,content:raw.content,ephemeral_content:raw.ephemeral_content??null});
}
export function scheduledCreationQueue(page:TdObject,chatId:number):TdObject[] {
  if(!id(chatId)||page['@type']!=='messages'||!Array.isArray(page.messages)||page.messages.length>1000||page.total_count!==page.messages.length)throw new Error('完整定时队列无法核对');
  let previous=Infinity;const servers=new Set<number>(),rows:TdObject[]=[];
  for(const value of page.messages){
    const raw=asObject(value),identity=scheduledServerIdentity(raw.id),schedule=messageSchedule(raw);
    if(raw['@type']!=='message'||raw.chat_id!==chatId||!identity||!id(raw.id)||raw.id>=previous||servers.has(identity.serverId)||raw.sending_state!=null||!schedule.known||schedule.kind==='none'||schedule.kind==='atDate'&&schedule.sendDate!==identity.sendDate||typeof raw.can_be_saved!=='boolean'||!raw.sender_id||!raw.content)throw new Error('定时队列身份、状态、来源或顺序无法核对');
    previous=raw.id;servers.add(identity.serverId);rows.push(messageProof(raw));
  }
  return rows;
}
export function scheduledCreationQueueFingerprint(page:TdObject,chatId:number):string {return canonical(scheduledCreationQueue(page,chatId));}
export function scheduledCreationMessage(raw:TdObject,chatId:number,ownerId:number,text:string,date:number):TdObject {
  const schedule=asObject(raw.scheduling_state),body=asObject(raw.content),formatted=asObject(body.text),sender=asObject(raw.sender_id);
  if(raw['@type']!=='message'||!id(raw.id)||raw.chat_id!==chatId||!id(chatId)||!id(ownerId)||ownerId<=0||raw.is_outgoing!==true||typeof raw.can_be_saved!=='boolean'||sender['@type']!=='messageSenderUser'||sender.user_id!==ownerId||schedule['@type']!=='messageSchedulingStateSendAtDate'||schedule.send_date!==date||schedule.repeat_period!==0||Object.keys(schedule).some(key=>!['@type','send_date','repeat_period'].includes(key))||!Number.isInteger(date)||date<=1073741824||date>2147483647)throw new Error('新定时文字的账号、目标或计划回执无法确认');
  scheduledCreationText(text,4096);
  if(body['@type']!=='messageText'||formatted['@type']!=='formattedText'||formatted.text!==text||!Array.isArray(formatted.entities)||formatted.entities.length!==0||body.link_preview!=null||raw.forward_info!=null||raw.import_info!=null||raw.reply_to!=null||raw.topic_id!=null||raw.self_destruct_type!=null||raw.ephemeral_content!=null||raw.guest_bot_caller_id!=null||raw.reply_markup!=null||raw.suggested_post_info!=null||!(raw.media_album_id===0||raw.media_album_id==='0')||raw.is_channel_post===true||raw.is_paid_star_suggested_post===true||raw.is_paid_gram_suggested_post===true||raw.via_bot_user_id!=null&&raw.via_bot_user_id!==0||raw.sender_business_bot_user_id!=null&&raw.sender_business_bot_user_id!==0||raw.paid_message_star_count!=null&&raw.paid_message_star_count!==0)throw new Error('新消息的完整普通正文或特殊范围不一致');
  return messageProof(raw);
}
// Return the exact original request's terminal receipt. A matching text/date in
// a queue cannot replace old_message_id correlation for a pending receipt.
export function scheduledCreationReceipt(receipt:TdObject,update:TdObject|undefined,chatId:number,ownerId:number,text:string,date:number,sendingId:number):TdObject {
  scheduledCreationMessage(receipt,chatId,ownerId,text,date);
  if(!Number.isInteger(sendingId)||sendingId<=0||sendingId>2147483647)throw new Error('发送关联号无效');
  const pending=asObject(receipt.sending_state);let terminal=receipt;
  if(receipt.sending_state!=null){
    if(pending['@type']!=='messageSendingStatePending'||pending.sending_id!==sendingId||!update||update['@type']!=='updateMessageSendSucceeded'||update.old_message_id!==receipt.id)throw new Error('原请求的发送成功关联尚未确认');
    terminal=asObject(update.message);scheduledCreationMessage(terminal,chatId,ownerId,text,date);
  }
  const identity=scheduledServerIdentity(terminal.id);
  if(terminal.sending_state!=null||!identity||identity.sendDate!==date)throw new Error('确切服务器定时消息身份尚未确认');
  return clone(terminal);
}
export function proveScheduledCreation(beforePage:TdObject,afterPage:TdObject,terminal:TdObject,chatId:number,ownerId:number,text:string,date:number,clock:number):number {
  requireFutureSchedule(date,clock);
  const before=scheduledCreationQueue(beforePage,chatId),after=scheduledCreationQueue(afterPage,chatId),created=scheduledCreationMessage(terminal,chatId,ownerId,text,date),identity=scheduledServerIdentity(terminal.id);
  if(terminal.sending_state!=null||!identity||identity.sendDate!==date||before.some(row=>row.id===terminal.id||scheduledServerIdentity(row.id)?.serverId===identity.serverId||messageSchedule(row).sendDate===date))throw new Error('新服务器身份或独立计划时间无法确认');
  const expected=[...before,created].sort((left,right)=>Number(right.id)-Number(left.id));
  if(canonical(after)!==canonical(expected))throw new Error('新消息与完整原队列尚未回读一致');
  return Number(terminal.id);
}
