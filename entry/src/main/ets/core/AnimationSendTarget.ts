import {asObject} from './Models';
import type {TdObject} from './Models';
export interface AnimationSendTarget {title:string;identity:string;}
const positive=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
function canonical(v:unknown):string {if(Array.isArray(v))return `[${v.map(canonical).join(',')}]`;if(v&&typeof v==='object'){const o=v as {[key:string]:unknown};return `{${Object.keys(o).filter(k=>k!=='@extra').sort().map(k=>`${JSON.stringify(k)}:${canonical(o[k])}`).join(',')}}`;}return JSON.stringify(v);}
// Fresh target proof only; this does not authorize a send without a source and
// a distinct confirmation. Paid, business, secret, forum and channel routes
// need separate UX and are deliberately not inferred from cached chat rows.
export function animationSendTarget(chat:TdObject,peer:TdObject,full:TdObject,owner:number,clock:number):AnimationSendTarget {
 const type=asObject(chat.type),kind=type['@type'],sender=asObject(chat.message_sender_id);
 if(!positive(owner)||!Number.isInteger(clock)||clock<=0||chat['@type']!=='chat'||typeof chat.id!=='number'||!Number.isSafeInteger(chat.id)||chat.id===0||typeof chat.title!=='string'||!chat.title.trim()||chat.title.length>512||/[\u0000-\u001f\u007f]/.test(chat.title)||chat.has_protected_content!==false||chat.message_auto_delete_time!==0||chat.business_bot_manage_bar!=null||sender['@type']!=='messageSenderUser'||sender.user_id!==owner||asObject(chat.block_list)['@type']==='blockListMain')throw new Error('目标聊天、发送者或有效期无法确认');
 let identity:unknown;
 if(kind==='chatTypePrivate'){
  if(!positive(type.user_id)||peer['@type']!=='user'||peer.id!==type.user_id||peer.have_access!==true||!['userTypeRegular','userTypeBot'].includes(asObject(peer.type)['@type'])||peer.paid_message_star_count!==0||full['@type']!=='userFullInfo'||full.outgoing_paid_message_star_count!==0||asObject(full.block_list)['@type']==='blockListMain')throw new Error('私聊访问、屏蔽或付费状态无法确认');
  identity=[peer.id,peer.type,peer.have_access,peer.paid_message_star_count,full.outgoing_paid_message_star_count,full.block_list??null];
 }else{
  const status=asObject(peer.status),role=status['@type'];
  if(kind==='chatTypeBasicGroup'){
   if(!positive(type.basic_group_id)||peer['@type']!=='basicGroup'||peer.id!==type.basic_group_id||peer.is_active!==true||peer.upgraded_to_supergroup_id!==0)throw new Error('普通群来源无法确认');
  }else if(kind==='chatTypeSupergroup'){
   if(!positive(type.supergroup_id)||type.is_channel!==false||peer['@type']!=='supergroup'||peer.id!==type.supergroup_id||peer.is_channel!==false||peer.is_forum!==false||peer.is_direct_messages_group!==false||peer.paid_message_star_count!==0)throw new Error('此群类型暂不支持发送动图');
  }else throw new Error('此目标暂不支持发送动图');
  const elevated=role==='chatMemberStatusAdministrator'||role==='chatMemberStatusCreator'&&status.is_member===true;
  const member=role==='chatMemberStatusMember'||role==='chatMemberStatusRestricted'&&status.is_member===true;
  if(!elevated&&!member||role==='chatMemberStatusMember'&&(!Number.isInteger(status.member_until_date)||Number(status.member_until_date)<0||Number(status.member_until_date)>0&&Number(status.member_until_date)<=clock)||!elevated&&(asObject(chat.permissions).can_send_other_messages!==true||role==='chatMemberStatusRestricted'&&asObject(status.permissions).can_send_other_messages!==true))throw new Error('目标群动图权限无法确认');
  identity=[peer.id,peer.is_active??null,peer.upgraded_to_supergroup_id??null,peer.is_channel??null,peer.is_forum??null,peer.is_direct_messages_group??null,peer.paid_message_star_count??null,status];
 }
 return {title:chat.title,identity:canonical([chat.id,chat.title,chat.type,chat.message_sender_id,chat.has_protected_content,chat.message_auto_delete_time,chat.business_bot_manage_bar??null,chat.block_list??null,asObject(chat.permissions).can_send_other_messages??null,identity])};
}
