import test from 'node:test';
import assert from 'node:assert/strict';
import {scheduledCreationAccess,scheduledCreationText,scheduledCreationQueue,scheduledCreationMessage,scheduledCreationReceipt,proveScheduledCreation} from '../entry/src/main/ets/core/ScheduledCreationProof.ts';
import {scheduledMessageId} from '../entry/src/main/ets/core/ScheduledMessageIdentity.ts';
const date=1800000000,clock=date-600,chatId=3,owner=1000,text='  完整正文🙂\nSecond line  ';
const copy=value=>structuredClone(value),option=value=>({'@type':'optionValueInteger',value});
function chat(){return {'@type':'chat',id:chatId,title:'普通群',type:{'@type':'chatTypeBasicGroup',basic_group_id:10},message_sender_id:{'@type':'messageSenderUser',user_id:owner},has_protected_content:false,message_auto_delete_time:0,business_bot_manage_bar:null,permissions:{'@type':'chatPermissions',can_send_basic_messages:true}};}
function group(){return {'@type':'basicGroup',id:10,is_active:true,upgraded_to_supergroup_id:0,status:{'@type':'chatMemberStatusMember',member_until_date:0}};}
function superFixture(){const c=chat();c.type={'@type':'chatTypeSupergroup',supergroup_id:11,is_channel:false};return {c,g:{'@type':'supergroup',id:11,is_channel:false,is_forum:false,is_direct_messages_group:false,paid_message_star_count:0,status:{'@type':'chatMemberStatusMember',member_until_date:0}}};}
function message(serverId=901,at=date,body=text){return {'@type':'message',id:scheduledMessageId(serverId,at),chat_id:chatId,sender_id:{'@type':'messageSenderUser',user_id:owner},is_outgoing:true,can_be_saved:true,sending_state:null,scheduling_state:{'@type':'messageSchedulingStateSendAtDate',send_date:at,repeat_period:0},media_album_id:'0',content:{'@type':'messageText',text:{'@type':'formattedText',text:body,entities:[]},link_preview:null}};}
const page=(...rows)=>({'@type':'messages',total_count:rows.length,messages:rows.sort((a,b)=>b.id-a.id)});
function queue(){return page(message(900,date+7200,'原有受保护消息'),message(899,date+3600,'原有公开消息'));}
function pending(){return {...message(),id:1073741832,sending_state:{'@type':'messageSendingStatePending',sending_id:71}};}
const success=(receipt,terminal=message())=>({'@type':'updateMessageSendSucceeded',old_message_id:receipt.id,message:terminal});
const access=(c=chat(),g=group(),o=option('4096'))=>scheduledCreationAccess(c,g,owner,clock,o);

test('creation access accepts an explicitly joined basic group or non-paid ordinary supergroup',()=>{
  assert.deepEqual(access().sources,[chatId]);const {c,g}=superFixture();assert.equal(access(c,g).title,'普通群');
  c.has_protected_content=true;assert.deepEqual(access(c,g).sources,[0]);
});
test('creation access rejects private, secret, channel, forum, direct-message and unknown-fee scopes',()=>{
  for(const type of [{'@type':'chatTypePrivate',user_id:owner},{'@type':'chatTypeSecret',secret_chat_id:1},{'@type':'chatTypeFuture'}])assert.throws(()=>access({...chat(),type}));
  for(const changes of [{is_channel:true},{is_forum:true},{is_direct_messages_group:true},{paid_message_star_count:1},{paid_message_star_count:undefined}]){const {c,g}=superFixture();assert.throws(()=>access(c,{...g,...changes}));}
  const {c,g}=superFixture();c.type.is_channel=true;assert.throws(()=>access(c,g));
});
test('creation access refuses inactive/upgraded groups, unknown sender, auto-delete or managed bot scope',()=>{
  for(const changes of [{is_active:false},{upgraded_to_supergroup_id:11},{id:11},{'@type':'supergroup'}])assert.throws(()=>access(chat(),{...group(),...changes}));
  for(const changes of [{message_sender_id:null},{message_sender_id:{'@type':'messageSenderChat',chat_id:3}},{message_sender_id:{'@type':'messageSenderUser',user_id:1001}},{message_auto_delete_time:10},{message_auto_delete_time:undefined},{business_bot_manage_bar:{}},{has_protected_content:undefined}])assert.throws(()=>access({...chat(),...changes}));
});
test('creation access uses membership and restricted basic-message rights rather than poll permission',()=>{
  for(const role of ['chatMemberStatusLeft','chatMemberStatusBanned','chatMemberStatusFuture'])assert.throws(()=>access(chat(),{...group(),status:{'@type':role}}));
  const c=chat();c.permissions.can_send_basic_messages=false;c.permissions.can_send_polls=true;assert.throws(()=>access(c));
  for(const is_member of [false,undefined])assert.throws(()=>access(chat(),{...group(),status:{'@type':'chatMemberStatusRestricted',is_member,permissions:{can_send_basic_messages:true}}}));
  for(const allowed of [false,undefined])assert.throws(()=>access(chat(),{...group(),status:{'@type':'chatMemberStatusRestricted',is_member:true,permissions:{can_send_basic_messages:allowed}}}));
  assert.ok(access(chat(),{...group(),status:{'@type':'chatMemberStatusRestricted',is_member:true,permissions:{can_send_basic_messages:true}}}));
});
test('creation member expiry is checked against supplied TDLib clock and elevated roles require current membership',()=>{
  for(const until of [-1,clock,clock-1,1.5,undefined])assert.throws(()=>access(chat(),{...group(),status:{'@type':'chatMemberStatusMember',member_until_date:until}}));
  assert.ok(access(chat(),{...group(),status:{'@type':'chatMemberStatusMember',member_until_date:clock+1}}));
  for(const role of ['chatMemberStatusAdministrator','chatMemberStatusCreator']){const c=chat();c.permissions.can_send_basic_messages=false;assert.ok(access(c,{...group(),status:{'@type':role,is_member:true}}));}
  assert.throws(()=>access(chat(),{...group(),status:{'@type':'chatMemberStatusCreator',is_member:false}}));
});
test('creation typed option requires a canonical bounded text length instead of coercion',()=>{
  for(const value of [4096,'04096','0','4097','1.5','+12','12\n','999999',undefined])assert.throws(()=>access(chat(),group(),option(value)));
  assert.throws(()=>access(chat(),group(),{'@type':'optionValueString',value:'4096'}));
  assert.equal(access(chat(),group(),option('1')).limit,1);
});
test('creation access fingerprint is order-independent, binds permissions/protection/title, and snapshots sources',()=>{
  const c=chat(),g=group(),a=access(c,g),reordered=Object.fromEntries(Object.entries(g).reverse());
  assert.equal(access(c,reordered).identity,a.identity);assert.equal(scheduledCreationAccess(c,g,owner,clock+1,option('4096')).identity,a.identity);
  assert.equal(access(c,{...g,'@extra':'a different transport request'}).identity,a.identity);
  for(const changes of [{title:'新名称'},{has_protected_content:true},{permissions:{...c.permissions,can_send_polls:true}}])assert.notEqual(access({...c,...changes},g).identity,a.identity);
  a.sources[0]=0;assert.deepEqual(access().sources,[3]);
});
test('creation text preserves exact spaces, multiline and astral characters within a scalar limit',()=>{
  assert.equal(scheduledCreationText(text,4096),text);assert.equal(scheduledCreationText('🙂'.repeat(4096),4096),'🙂'.repeat(4096));
  assert.equal(scheduledCreationText('a\tb\nc',5),'a\tb\nc');
  for(const value of ['', ' \n\t', '🙂'.repeat(4097), '\ud800','\udc00','abc\u0000','abc\r\ndef','abc\u007f'])assert.throws(()=>scheduledCreationText(value,4096));
  for(const limit of [0,4097,1.5,NaN])assert.throws(()=>scheduledCreationText('a',limit));
});
test('creation queue accepts only a complete sorted exact-server queue, preserving protected provenance',()=>{
  const q=queue();q.messages[0].can_be_saved=false;const result=scheduledCreationQueue(q,chatId);assert.equal(result.length,2);assert.equal(result[0].can_be_saved,false);
  result[0].content.text.text='changed';assert.equal(q.messages[0].content.text.text,'原有受保护消息');
  const empty=scheduledCreationQueue(page(),chatId);assert.deepEqual(empty,[]);
});
test('creation queue refuses partial, duplicate, wrong-target and non-server message identities',()=>{
  for(const mutate of [q=>q.total_count++,q=>q.messages.reverse(),q=>q.messages.push(copy(q.messages[0])),q=>q.messages[0].chat_id=8,q=>q.messages[0].id=123,q=>q.messages[0].scheduling_state.send_date++,q=>q.messages[0].can_be_saved=undefined]){
    const q=queue();mutate(q);assert.throws(()=>scheduledCreationQueue(q,chatId));
  }
  assert.throws(()=>scheduledCreationQueue(page(message(900,date),message(900,date+3600)),chatId));
  const q=queue();q.messages=Array.from({length:1001},()=>copy(q.messages[0]));q.total_count=1001;assert.throws(()=>scheduledCreationQueue(q,chatId));
});
test('creation queue refuses pending/failed/unknown states and ordinary messages without scheduling',()=>{
  for(const state of [null,{'@type':'messageSchedulingStateFuture'},{'@type':'messageSchedulingStateSendAtDate',send_date:date,repeat_period:1}]){const raw=message();raw.scheduling_state=state;assert.throws(()=>scheduledCreationQueue(page(raw),chatId));}
  for(const sending_state of [{'@type':'messageSendingStatePending',sending_id:71},{'@type':'messageSendingStateFailed'}])assert.throws(()=>scheduledCreationQueue(page({...message(),sending_state}),chatId));
});
test('pending creation success requires the exact original local ID and sending ID, never matching text alone',()=>{
  const r=pending();assert.equal(scheduledCreationReceipt(r,success(r),chatId,owner,text,date,71).id,message().id);
  for(const u of [undefined,{...success(r),old_message_id:r.id+1},{...success(r),'@type':'updateNewMessage'},{...success(r),message:{...message(),chat_id:8}}])assert.throws(()=>scheduledCreationReceipt(r,u,chatId,owner,text,date,71));
  assert.throws(()=>scheduledCreationReceipt(r,success(r),chatId,owner,text,date,72));
});
test('terminal creation receipt must have encoded scheduled server identity and no pending or failed state',()=>{
  const r=pending();assert.equal(scheduledCreationReceipt(message(),undefined,chatId,owner,text,date,71).id,message().id);
  for(const raw of [{...message(),id:123},{...message(),id:scheduledMessageId(901,date+1)},{...message(),sending_state:{'@type':'messageSendingStateFailed'}}])assert.throws(()=>scheduledCreationReceipt(raw,undefined,chatId,owner,text,date,71));
  assert.throws(()=>scheduledCreationReceipt(r,success(r,pending()),chatId,owner,text,date,71));
  for(const sending of [0,-1,1.5,2147483648])assert.throws(()=>scheduledCreationReceipt(message(),undefined,chatId,owner,text,date,sending));
});
test('creation receipt rejects other owner/chat/date/repeat and malformed scheduling state',()=>{
  for(const changes of [{chat_id:8},{sender_id:{'@type':'messageSenderUser',user_id:1001}},{is_outgoing:false},{can_be_saved:undefined},{scheduling_state:null},{scheduling_state:{...message().scheduling_state,send_date:date+1}},{scheduling_state:{...message().scheduling_state,repeat_period:86400}},{scheduling_state:{...message().scheduling_state,unknown:true}}])assert.throws(()=>scheduledCreationMessage({...message(),...changes},chatId,owner,text,date));
});
test('creation receipt rejects forwarding, album, topic, reply, paid/bot/ephemeral or interactive content',()=>{
  for(const key of ['forward_info','import_info','topic_id','reply_to','self_destruct_type','ephemeral_content','guest_bot_caller_id','reply_markup','suggested_post_info'])assert.throws(()=>scheduledCreationMessage({...message(),[key]:{}},chatId,owner,text,date));
  for(const key of ['is_channel_post','is_paid_star_suggested_post','is_paid_gram_suggested_post'])assert.throws(()=>scheduledCreationMessage({...message(),[key]:true},chatId,owner,text,date));
  for(const key of ['via_bot_user_id','sender_business_bot_user_id','paid_message_star_count','media_album_id'])assert.throws(()=>scheduledCreationMessage({...message(),[key]:1},chatId,owner,text,date));
});
test('creation compares complete body and empty entities instead of a shortened preview or normalized whitespace',()=>{
  for(const body of [{...message().content,text:{'@type':'formattedText',text:text.trim(),entities:[]}},{...message().content,text:{'@type':'formattedText',text,entities:[{offset:0,length:1,type:{'@type':'textEntityTypeBold'}}]}},{...message().content,link_preview:{}},{'@type':'messagePoll'}])assert.throws(()=>scheduledCreationMessage({...message(),content:body},chatId,owner,text,date));
  const p=scheduledCreationMessage(message(),chatId,owner,text,date);assert.equal(p.content.text.text,text);p.content.text.text='changed';assert.equal(message().content.text.text,text);
});
test('creation proof requires exactly the correlated server message added and every original queue item preserved',()=>{
  const before=queue(),after=page(...copy(before.messages),message());after.messages[1].content.text=Object.fromEntries(Object.entries(after.messages[1].content.text).reverse());
  assert.equal(proveScheduledCreation(before,after,message(),chatId,owner,text,date,clock),message().id);
  assert.equal(before.messages.length,2);assert.equal(after.messages.length,3);
});
test('creation proof rejects changed old text, author, repeat, media, privacy, paid scope or missing/extra messages',()=>{
  for(const mutate of [q=>q.messages.pop(),q=>{q.messages.push(message(898,date+9000,'extra'));q.messages.sort((a,b)=>b.id-a.id);q.total_count++;},q=>q.messages[0].content.text.text='changed',q=>q.messages[0].sender_id.user_id=99,q=>q.messages[0].can_be_saved=false,q=>q.messages[0].scheduling_state.repeat_period=86400,q=>q.messages[0].media_album_id='9',q=>q.messages[0].is_paid_star_suggested_post=true]){
    const before=queue(),after=page(...copy(before.messages),message());mutate(after);assert.throws(()=>proveScheduledCreation(before,after,message(),chatId,owner,text,date,clock));
  }
});
test('creation proof rejects reused server identity, same-date batch collision and receipt missing from queue',()=>{
  for(const before of [page(message()),page(message(901,date+3600,'same server')),page(message(900,date,'same date'))])assert.throws(()=>proveScheduledCreation(before,page(...copy(before.messages),message()),message(),chatId,owner,text,date,clock));
  const before=queue();assert.throws(()=>proveScheduledCreation(before,copy(before),message(),chatId,owner,text,date,clock));
});
test('creation final queue proof refuses a late clock at the immediate-send boundary or beyond the client window',()=>{
  const before=queue(),after=page(...copy(before.messages),message());
  for(const current of [date-180,date-10,date,date+1,date-2592001])assert.throws(()=>proveScheduledCreation(before,after,message(),chatId,owner,text,date,current));
  assert.equal(proveScheduledCreation(before,after,message(),chatId,owner,text,date,date-181),message().id);
});
