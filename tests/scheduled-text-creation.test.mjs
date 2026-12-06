import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {ScheduledTextCreation} from '../entry/src/main/ets/core/ScheduledTextCreation.ts';
import {ScheduledSubmissionJournal} from '../entry/src/main/ets/core/ScheduledSubmissionJournal.ts';
import {scheduledMessageId} from '../entry/src/main/ets/core/ScheduledMessageIdentity.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {ChatStore} from '../entry/src/main/ets/core/ChatStore.ts';
import {localScheduledParts,localScheduledTimestamp} from '../entry/src/main/ets/core/LocalScheduledTime.ts';
const owner={mode:'demo',userId:1000},TEXT='  独立定时正文🙂\n第二行  ';
const clone=value=>structuredClone(value);
function row(server=900,date=1800000000,text='原有文字'){return {'@type':'message',id:scheduledMessageId(server,date),chat_id:3,sender_id:{'@type':'messageSenderUser',user_id:1000},is_outgoing:true,can_be_saved:true,media_album_id:'0',sending_state:null,scheduling_state:{'@type':'messageSchedulingStateSendAtDate',send_date:date,repeat_period:0},content:{'@type':'messageText',text:{'@type':'formattedText',text,entities:[]},link_preview:null}};}
class Storage {
 rows=new Map();writes=[];sequence=0;readHook;writeHook;tokenHook;
 async read(key){return this.readHook?this.readHook(key):this.rows.get(key)}
 async write(key,value){this.writes.push({key,value});if(this.writeHook)return this.writeHook(key,value);this.rows.set(key,value)}
 async token(){return this.tokenHook?this.tokenHook():(++this.sequence).toString(16).padStart(32,'0')}
}
class Controlled {
 synthetic=true;owner=1000;clock=1700000000;rows=[row(899,1800003600,'另一项'),row()];requests=[];handlers=new Map();mode='early';lastTerminal;lastPending;
 chat={'@type':'chat',id:3,title:'普通群',type:{'@type':'chatTypeBasicGroup',basic_group_id:30},has_protected_content:false,message_auto_delete_time:0,business_bot_manage_bar:null,message_sender_id:{'@type':'messageSenderUser',user_id:1000},permissions:{'@type':'chatPermissions',can_send_basic_messages:true}};
 group={'@type':'basicGroup',id:30,is_active:true,upgraded_to_supergroup_id:0,status:{'@type':'chatMemberStatusMember',member_until_date:0}};
 start(fn){this.cb=fn}stop(){}event(value){this.cb(JSON.stringify(value))}respond(q,value){this.event({...value,'@extra':q['@extra']})}
 base(q){switch(q['@type']){
  case 'getMe':return {'@type':'user',id:this.owner};
  case 'getChat':return clone({...this.chat,id:q.chat_id});
  case 'getBasicGroup':return clone(this.group);
  case 'getOption':return {'@type':'optionValueInteger',value:q.name==='message_text_length_max'?'4096':String(this.clock)};
  case 'getChatScheduledMessages':return {'@type':'messages',total_count:this.rows.length,messages:clone(this.rows.map(value=>({...value,chat_id:q.chat_id})))};
  case 'sendMessage':{
   const terminal=row(501,q.options.scheduling_state.send_date,q.input_message_content.text.text);terminal.chat_id=q.chat_id;
   const pending={...clone(terminal),id:1073741832,sending_state:{'@type':'messageSendingStatePending',sending_id:q.options.sending_id}};
   this.lastTerminal=clone(terminal);this.lastPending=clone(pending);this.rows.push(terminal);this.rows.sort((a,b)=>b.id-a.id);
   this.event({'@type':'updateNewMessage',message:terminal});const success={'@type':'updateMessageSendSucceeded',old_message_id:pending.id,message:terminal};
   if(this.mode==='early')this.event(success);else if(this.mode==='late')setTimeout(()=>this.event(success),5);else if(this.mode==='failed')this.event({'@type':'updateMessageSendFailed',old_message_id:pending.id,message:pending});
   return this.mode==='direct'?terminal:pending;
  }
  default:return {'@type':'error',code:400,message:'Unexpected request'};
 }}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);const handler=this.handlers.get(q['@type']);if(handler){const value=handler(q);if(value===null)return;if(value!==undefined){this.respond(q,value);return}}this.respond(q,this.base(q));}
 calls(method){return this.requests.filter(q=>q['@type']===method)}
}
async function fixture(t,{storage=new Storage(),journal=true,wait=25}={}){
 const tr=new Controlled(),client=new TdClient(tr,150),book=new ScheduledSubmissionJournal(storage);let now=100000,allowed=true;
 const actor=new ScheduledTextCreation(client,()=>allowed,journal?book:undefined,()=>now,wait);client.start();
 t.after(async()=>{actor.stop();await client.stop()});return {tr,client,actor,storage,book,time:value=>now=value,advance:value=>now+=value,deny:()=>allowed=false};
}
async function ready(s){await s.actor.open(3);assert.equal(s.actor.snapshot().status,'editing',s.actor.snapshot().error);const scope=s.actor.snapshot().scope;s.actor.setText(scope,TEXT);await s.actor.choose(scope,30);assert.equal(s.actor.snapshot().status,'editing',s.actor.snapshot().error);await s.actor.review(scope);assert.equal(s.actor.snapshot().status,'review',s.actor.snapshot().error);return scope;}
async function until(fn){for(let i=0;i<100;i++){if(fn())return;await delay(1)}assert.fail('Held operation not reached');}

test('scheduled creation editing/review uses separate exact body and never writes or sends before explicit confirm',async t=>{
 const s=await fixture(t),scope=await ready(s);assert.equal(s.actor.snapshot().text,TEXT);assert.equal(s.actor.snapshot().selectedDate,1700001800);assert.equal(s.storage.writes.length,0);assert.equal(s.tr.calls('sendMessage').length,0);assert.equal(s.tr.calls('setChatDraftMessage').length,0);
 s.actor.edit(scope);await assert.rejects(s.actor.confirm(scope));s.actor.setText(scope,'Changed');assert.equal(s.actor.snapshot().status,'editing');
});
test('scheduled creation reserves before single RPC, preserves draft and exact original queue, and clears only after readback',async t=>{
 const s=await fixture(t),scope=await ready(s),before=clone(s.tr.rows);let reservedAtDispatch;
 s.tr.handlers.set('sendMessage',q=>{reservedAtDispatch=JSON.parse([...s.storage.rows.values()][0]);return s.tr.base(q)});
 await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'created',s.actor.snapshot().error);assert.equal(s.actor.snapshot().messageId,scheduledMessageId(501,1700001800));assert.equal(s.actor.snapshot().text,'');assert.equal(await s.book.load(owner),undefined);
 assert.equal(reservedAtDispatch.pending.chatId,3);assert.equal(reservedAtDispatch.operation,'sendScheduledText');assert.equal(s.storage.writes.length,2);
 const q=s.tr.calls('sendMessage')[0];assert.equal(s.tr.calls('sendMessage').length,1);assert.deepEqual(q.input_message_content.text,{'@type':'formattedText',text:TEXT,entities:[]});assert.equal(q.input_message_content.clear_draft,false);assert.equal(q.input_message_content.link_preview_options.is_disabled,true);assert.deepEqual(q.options.scheduling_state,{'@type':'messageSchedulingStateSendAtDate',send_date:1700001800,repeat_period:0});
 assert.equal(q.topic_id,null);assert.equal(q.reply_to,null);assert.equal(q.reply_markup,null);assert.equal(q.options.only_preview,false);assert.equal(q.options.paid_message_star_count,0);assert.equal(q.options.allow_paid_broadcast,false);assert.equal(q.options.from_background,false);assert.equal(q.options.protect_content,false);
 for(const original of before)assert.deepEqual(s.tr.rows.find(v=>v.id===original.id),original);
 for(const method of ['deleteMessages','editMessageSchedulingState','setChatDraftMessage','viewMessages'])assert.equal(s.tr.calls(method).length,0);
 await assert.rejects(s.actor.confirm(scope));
});
test('scheduled creation correlates success arriving before the RPC receipt as well as after it',async t=>{
 for(const mode of ['early','late','direct']){const s=await fixture(t);s.tr.mode=mode;const scope=await ready(s);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'created',mode+': '+s.actor.snapshot().error);assert.equal(s.tr.calls('sendMessage').length,1);}
});
test('queued matching text without original pending success remains unknown and blocks automatic retry after recreation',async t=>{
 const s=await fixture(t);s.tr.mode='none';const scope=await ready(s);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.actor.snapshot().text,'');assert.equal(s.actor.snapshot().selectedDate,0);assert.deepEqual(s.actor.snapshot().sources,[0]);assert.ok(await s.book.load(owner));
 s.actor.close(scope);await s.actor.open(3);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.actor.snapshot().text,'');assert.equal(s.actor.snapshot().pendingChatId,3);assert.equal(s.tr.calls('sendMessage').length,1);await assert.rejects(s.actor.confirm(s.actor.snapshot().scope));
 const replacement=new ScheduledTextCreation(s.client,()=>true,new ScheduledSubmissionJournal(s.storage));t.after(()=>replacement.stop());await replacement.open(3);assert.equal(replacement.snapshot().status,'unconfirmed');assert.equal(s.tr.calls('sendMessage').length,1);
});
test('failed pending success and a success for another local ID cannot become a created result',async t=>{
 for(const mode of ['failed','wrong-old']){const s=await fixture(t);s.tr.mode=mode;const scope=await ready(s);if(mode==='wrong-old')s.tr.handlers.set('sendMessage',q=>{const result=s.tr.base(q);s.tr.event({'@type':'updateMessageSendSucceeded',old_message_id:result.id+1,message:s.tr.lastTerminal});return result});await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.ok(await s.book.load(owner));}
});
test('send error and lost send acknowledgement retain exact persistent guard and never resend',async t=>{
 for(const response of [{'@type':'error',code:400,message:'Rejected'},null]){const s=await fixture(t),scope=await ready(s);s.tr.handlers.set('sendMessage',()=>response);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal((await s.book.load(owner)).chatId,3);assert.equal(s.tr.calls('sendMessage').length,1);await assert.rejects(s.actor.confirm(scope));}
});
test('storage unavailable, corrupt or missing integration cannot be bypassed by new text or target',async t=>{
 const absent=await fixture(t,{journal:false});await absent.actor.open(3);assert.equal(absent.actor.snapshot().status,'unavailable');assert.equal(absent.tr.calls('sendMessage').length,0);
 for(const value of ['', '{}','broken']){const s=await fixture(t);s.storage.rows.set('harmogram.scheduled-text.v1.demo.1000',value);await s.actor.open(3);assert.equal(s.actor.snapshot().status,'unavailable');assert.equal(s.tr.calls('sendMessage').length,0);}
});
test('reserve write acknowledgement loss retains guard and prevents dispatch even if native storage committed',async t=>{
 const s=await fixture(t),scope=await ready(s);s.storage.writeHook=(key,value)=>{s.storage.rows.set(key,value);throw Error('ack lost')};await s.actor.confirm(scope);s.storage.writeHook=undefined;assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.tr.calls('sendMessage').length,0);assert.equal((await s.book.load(owner)).chatId,3);
});
test('reserve without exact readback is unknown without dispatch and does not assume confirmed absence',async t=>{
 const s=await fixture(t),scope=await ready(s);s.storage.writeHook=()=>{};await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.tr.calls('sendMessage').length,0);assert.equal(await s.book.load(owner),undefined);s.actor.close(scope);await s.actor.open(3);assert.equal(s.actor.snapshot().status,'unconfirmed');
});
test('permission and full queue changes before reservation stop without creating a journal marker',async t=>{
 for(const change of [s=>s.tr.chat.permissions.can_send_basic_messages=false,s=>s.tr.rows[0].content.text.text='changed',s=>s.tr.chat.title='renamed']){const s=await fixture(t),scope=await ready(s);change(s);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'stale');assert.equal(s.tr.calls('sendMessage').length,0);assert.equal(s.storage.writes.length,0);assert.equal(s.actor.snapshot().text,'');}
});
test('fresh permission recheck after reserve prevents dispatch but retains the exact unknown protection',async t=>{
 const s=await fixture(t),scope=await ready(s);s.storage.writeHook=(key,value)=>{s.storage.rows.set(key,value);s.tr.chat.permissions.can_send_basic_messages=false};await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.tr.calls('sendMessage').length,0);assert.ok(await s.book.load(owner));
});
test('final TDLib time after reserve is read again and prevents immediate-send normalization at ten seconds',async t=>{
 const s=await fixture(t),scope=await ready(s),chosen=s.actor.snapshot().selectedDate;let protectedClockReads=0;
 s.tr.handlers.set('getOption',q=>{if(q.name==='unix_time'&&s.storage.writes.length&&++protectedClockReads===2)return {'@type':'optionValueInteger',value:String(chosen-10)};});
 await s.actor.confirm(scope);assert.equal(protectedClockReads,2);assert.equal(s.tr.calls('sendMessage').length,0);assert.equal(s.actor.snapshot().status,'unconfirmed');
});
test('elapsed time during final clock read is included rather than trusting a stale estimated timestamp',async t=>{
 const s=await fixture(t),scope=await ready(s),chosen=s.actor.snapshot().selectedDate;let count=0;
 s.tr.handlers.set('getOption',q=>{if(q.name==='unix_time'&&s.storage.writes.length&&++count===2){s.advance(2000);return {'@type':'optionValueInteger',value:String(chosen-181)};}});
 await s.actor.confirm(scope);assert.equal(s.tr.calls('sendMessage').length,0);assert.equal(s.actor.snapshot().status,'unconfirmed');
});
test('expired or rewound review clock stops before reserve and a long in-flight reserve stops before dispatch',async t=>{
 for(const time of [160001,99999]){const s=await fixture(t),scope=await ready(s);s.time(time);await s.actor.confirm(scope);assert.equal(s.storage.writes.length,0);assert.equal(s.tr.calls('sendMessage').length,0);}
 const s=await fixture(t),scope=await ready(s);s.storage.writeHook=(key,value)=>{s.storage.rows.set(key,value);s.advance(60001)};await s.actor.confirm(scope);assert.equal(s.tr.calls('sendMessage').length,0);assert.equal(s.actor.snapshot().status,'unconfirmed');
});
test('account change and authorization loss during confirmation clear private state and cannot send',async t=>{
 const s=await fixture(t),scope=await ready(s);s.tr.owner=2000;await s.actor.confirm(scope);assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().text,'');assert.equal(s.tr.calls('sendMessage').length,0);
 const other=await fixture(t),otherScope=await ready(other);other.tr.event({'@type':'updateAuthorizationState',authorization_state:{'@type':'authorizationStateLoggingOut'}});assert.equal(other.actor.snapshot().active,false);await assert.rejects(other.actor.confirm(otherScope));assert.equal(other.tr.calls('sendMessage').length,0);
});
test('ordinary new chat messages preserve the independent draft but scheduled/group changes invalidate its source',async t=>{
 const s=await fixture(t),scope=await ready(s);s.actor.edit(scope);s.tr.event({'@type':'updateNewMessage',message:{...row(),scheduling_state:null}});assert.equal(s.actor.snapshot().text,TEXT);assert.equal(s.actor.snapshot().status,'editing');
 s.tr.event({'@type':'updateNewMessage',message:row()});assert.equal(s.actor.snapshot().status,'stale');assert.equal(s.actor.snapshot().text,'');assert.deepEqual(s.actor.snapshot().sources,[0]);
 const other=await fixture(t);await ready(other);other.tr.event({'@type':'updateBasicGroup',basic_group:{...other.tr.group,status:{'@type':'chatMemberStatusLeft'}}});assert.equal(other.actor.snapshot().status,'stale');
});
test('an event during fresh access cannot produce a mixed source snapshot or send',async t=>{
 const s=await fixture(t);let once=false;s.tr.handlers.set('getBasicGroup',q=>{if(!once){once=true;s.tr.event({'@type':'updateChatHasProtectedContent',chat_id:3,has_protected_content:true})}return s.tr.base(q)});await s.actor.open(3);assert.equal(s.actor.snapshot().status,'unavailable');assert.equal(s.actor.snapshot().title,'');assert.deepEqual(s.actor.snapshot().sources,[0]);assert.equal(s.tr.calls('sendMessage').length,0);
});
test('post-send partial queue, changed original content or mismatched receipt remains unknown with persistent guard',async t=>{
 for(const mode of ['partial','changed','receipt']){const s=await fixture(t),scope=await ready(s);s.tr.handlers.set('sendMessage',q=>{const r=s.tr.base(q);if(mode==='partial')s.tr.handlers.set('getChatScheduledMessages',()=>({'@type':'messages',total_count:s.tr.rows.length+1,messages:s.tr.rows}));if(mode==='changed')s.tr.rows[0].content.text.text='changed old';if(mode==='receipt')r.content.text.text='different receipt';return r});await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed',mode);assert.ok(await s.book.load(owner));assert.equal(s.tr.calls('sendMessage').length,1);}
});
test('clear readback failure never advertises success or dispatches again',async t=>{
 const s=await fixture(t),scope=await ready(s);s.storage.writeHook=(key,value)=>{if(JSON.parse(value).pending!==null)s.storage.rows.set(key,value)};await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.actor.snapshot().messageId,0);assert.ok(await s.book.load(owner));assert.equal(s.tr.calls('sendMessage').length,1);
});
test('duplicate confirmation and two independent actors share one persisted unresolved reservation',async t=>{
 const s=await fixture(t);s.tr.mode='none';const scope=await ready(s),work=s.actor.confirm(scope);await assert.rejects(s.actor.confirm(scope));await work;assert.equal(s.tr.calls('sendMessage').length,1);
 const f=await fixture(t);f.tr.mode='none';const scopeA=await ready(f),b=new ScheduledTextCreation(f.client,()=>true,f.book,()=>100000,25);t.after(()=>b.stop());await b.open(3);const scopeB=b.snapshot().scope;b.setText(scopeB,'Other request');await b.choose(scopeB,120);await b.review(scopeB);await Promise.all([f.actor.confirm(scopeA),b.confirm(scopeB)]);assert.equal(f.tr.calls('sendMessage').length,1);assert.ok(await f.book.load(owner));
});
test('closing before a held reserve completes ignores late results and retains storage without dispatch',async t=>{
 const s=await fixture(t),scope=await ready(s);let release;s.storage.writeHook=(key,value)=>new Promise(resolve=>{release=()=>{s.storage.rows.set(key,value);resolve()}});const work=s.actor.confirm(scope);await until(()=>release);s.actor.close(scope);release();await work;assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().text,'');assert.equal(s.tr.calls('sendMessage').length,0);s.storage.writeHook=undefined;assert.ok(await s.book.load(owner));
});
test('closing while awaiting original success resolves the waiter and retains the unknown marker without timeout UI resurrection',async t=>{
 const s=await fixture(t,{wait:1000});s.tr.mode='none';const scope=await ready(s),work=s.actor.confirm(scope);await until(()=>s.tr.calls('sendMessage').length===1);await delay(1);s.actor.close(scope);await work;s.tr.event({'@type':'updateMessageSendSucceeded',old_message_id:s.tr.lastPending.id,message:s.tr.lastTerminal});assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().messageId,0);assert.ok(await s.book.load(owner));
});
test('unknown gate binds the original destination even when another chat has identical text or queue',async t=>{
 const s=await fixture(t);await s.book.reserve(owner,8,123);await s.actor.open(3);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.actor.snapshot().pendingChatId,8);await s.actor.reviewRecovery(s.actor.snapshot().scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.match(s.actor.snapshot().error,/原目标/);assert.equal((await s.book.load(owner)).chatId,8);assert.equal(s.tr.calls('sendMessage').length,0);
});
test('unknown recovery is separate two-step exact-marker clearing and never sends, cancels or edits the queue',async t=>{
 const s=await fixture(t);s.tr.mode='none';const scope=await ready(s);await s.actor.confirm(scope);const before=clone(s.tr.rows);await assert.rejects(s.actor.confirmRecovery(scope));await s.actor.reviewRecovery(scope);assert.equal(s.actor.snapshot().status,'recovery-review');assert.ok(await s.book.load(owner));await s.actor.confirmRecovery(scope);assert.equal(s.actor.snapshot().status,'resolved');assert.equal(await s.book.load(owner),undefined);assert.deepEqual(s.tr.rows,before);assert.equal(s.tr.calls('sendMessage').length,1);assert.equal(s.tr.calls('deleteMessages').length,0);assert.equal(s.tr.calls('editMessageSchedulingState').length,0);await assert.rejects(s.actor.confirm(scope));
});
test('unknown recovery still permits inspecting an original queue after send permissions were lost',async t=>{
 const s=await fixture(t);await s.book.reserve(owner,3,123);s.tr.chat.permissions.can_send_basic_messages=false;await s.actor.open(3);const scope=s.actor.snapshot().scope;await s.actor.reviewRecovery(scope);assert.equal(s.actor.snapshot().status,'recovery-review');await s.actor.confirmRecovery(scope);assert.equal(s.actor.snapshot().status,'resolved');assert.equal(s.tr.calls('sendMessage').length,0);
});
test('recovery refuses old marker, changed queue, expired confirmation and source protection changes',async t=>{
 for(const change of [async s=>{const old=await s.book.load(owner);await s.book.clear(owner,old);await s.book.reserve(owner,3,124)},async s=>{s.tr.rows[0].content.text.text='changed'},async s=>s.advance(60001),async s=>{s.tr.chat.has_protected_content=true}]){
  const s=await fixture(t);await s.book.reserve(owner,3,123);await s.actor.open(3);const scope=s.actor.snapshot().scope;await s.actor.reviewRecovery(scope);assert.equal(s.actor.snapshot().status,'recovery-review');await change(s);await s.actor.confirmRecovery(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.ok(await s.book.load(owner));assert.equal(s.tr.calls('sendMessage').length,0);
 }
});
test('recovery refresh rebinds a changed marker but requires another explicit review before clear',async t=>{
 const s=await fixture(t),first=await s.book.reserve(owner,3,123);await s.actor.open(3);const scope=s.actor.snapshot().scope;await s.book.clear(owner,first);const second=await s.book.reserve(owner,3,124);await s.actor.reviewRecovery(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.match(s.actor.snapshot().error,/重新读取/);assert.deepEqual(await s.book.load(owner),second);await s.actor.reviewRecovery(scope);assert.equal(s.actor.snapshot().status,'recovery-review');await s.actor.confirmRecovery(scope);assert.equal(await s.book.load(owner),undefined);
});
test('source scopes remain conservative for protected groups and close/background clears independent private data',async t=>{
 const s=await fixture(t);s.tr.chat.has_protected_content=true;await ready(s);assert.deepEqual(s.actor.snapshot().sources,[0]);const snap=s.actor.snapshot();snap.sources[0]=3;assert.deepEqual(s.actor.snapshot().sources,[0]);s.actor.suspend();assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().text,'');assert.equal(s.actor.snapshot().selectedDate,0);assert.equal(s.tr.calls('sendMessage').length,0);
});
test('mode changes and invalid targets cannot enter another account namespace or dispatch',async t=>{
 const s=await fixture(t);for(const id of [0,NaN,1.5,'3',Number.MAX_SAFE_INTEGER+1])await assert.rejects(s.actor.open(id));assert.equal(s.tr.requests.length,0);const scope=await ready(s);s.tr.synthetic=false;await assert.rejects(s.actor.confirm(scope));assert.equal(s.storage.writes.length,0);assert.equal(s.tr.calls('sendMessage').length,0);
});
test('a protection event during final journal clear cannot restore a previously public source scope',async t=>{
 const s=await fixture(t),scope=await ready(s);s.storage.writeHook=(key,value)=>{s.storage.rows.set(key,value);if(JSON.parse(value).pending===null)s.tr.event({'@type':'updateChatHasProtectedContent',chat_id:3,has_protected_content:true})};
 await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'created');assert.deepEqual(s.actor.snapshot().sources,[0]);assert.equal(s.actor.snapshot().text,'');assert.equal(s.tr.calls('sendMessage').length,1);
});
const config={apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='};
class Trace extends DemoTransport {requests=[];send(payload){this.requests.push(JSON.parse(payload));super.send(payload)}}
test('full Service and Demo create an exact scheduled ID without touching ordinary history, two drafts or existing mixed queue',async t=>{
 const tr=new Trace(),client=new TdClient(tr),storage=new Storage(),book=new ScheduledSubmissionJournal(storage),service=new TelegramService(client,config,new ChatStore(),undefined,undefined,undefined,book);t.after(()=>service.stop());await service.start();await service.loadChats();
 await service.openChat(1);service.composer.change('Creation_other_draft');await service.openChat(3);service.composer.change('Creation_source_draft');const history=clone(service.store.listMessages(3));service.composer.reply(history[0]);const originalReply=service.composer.snapshot().replyId,before=await client.request('getChatScheduledMessages',{chat_id:3});assert.notEqual(originalReply,0);
 const actor=service.scheduledTextCreation;await actor.open(3);assert.equal(actor.snapshot().status,'editing',actor.snapshot().error);assert.deepEqual(actor.snapshot().sources,[3]);const scope=actor.snapshot().scope;actor.setText(scope,TEXT);await actor.choose(scope,30);const date=actor.snapshot().selectedDate;await actor.review(scope);await actor.confirm(scope);assert.equal(actor.snapshot().status,'created',actor.snapshot().error);assert.equal(actor.snapshot().messageId,scheduledMessageId(951,date));
 const after=await client.request('getChatScheduledMessages',{chat_id:3});assert.equal(after.messages.length,3);for(const raw of before.messages)assert.deepEqual(after.messages.find(v=>v.id===raw.id),raw);assert.deepEqual(service.store.listMessages(3),history);assert.equal(service.composer.snapshot().text,'Creation_source_draft');assert.equal(service.composer.snapshot().replyId,originalReply);assert.equal(await book.load(owner),undefined);assert.equal(tr.requests.filter(v=>v['@type']==='sendMessage').length,1);
 await service.scheduled.open(3);assert.deepEqual(service.scheduled.snapshot().sources,[0]);assert.equal(service.scheduled.snapshot().rows.find(v=>v.id===actor.snapshot().messageId).text,TEXT);
 actor.close(scope);await service.scheduledCancellation.open(3,scheduledMessageId(951,date));await service.scheduledCancellation.confirm(service.scheduledCancellation.snapshot().scope);assert.equal(service.scheduledCancellation.snapshot().status,'removed');assert.deepEqual((await client.request('getChatScheduledMessages',{chat_id:3})).messages,before.messages);
 await service.openChat(1);assert.equal(service.composer.snapshot().text,'Creation_other_draft');await actor.open(3);actor.setText(actor.snapshot().scope,'private');service.setVisible(false);assert.equal(actor.snapshot().active,false);assert.equal(actor.snapshot().text,'');
});
test('Demo unresolved original correlation persists in the journal across service replacement without restoring private text or auto-send',async t=>{
 const storage=new Storage(),book=new ScheduledSubmissionJournal(storage),firstTr=new Trace(),first=new TelegramService(new TdClient(firstTr),config,new ChatStore(),undefined,undefined,undefined,book);t.after(()=>first.stop());await first.start();const actor=first.scheduledTextCreation;await actor.open(14);assert.equal(actor.snapshot().status,'editing',actor.snapshot().error);const scope=actor.snapshot().scope;actor.setText(scope,'Unknown synthetic create');await actor.choose(scope,30);await actor.review(scope);
 await actor.confirm(scope);assert.equal(actor.snapshot().status,'unconfirmed');assert.equal(firstTr.requests.filter(v=>v['@type']==='sendMessage').length,1);assert.equal((await first.client.request('getChatScheduledMessages',{chat_id:14})).messages.length,1);
 const pending=await book.load(owner);assert.equal(pending.chatId,14);await first.stop();const nextTr=new Trace(),next=new TelegramService(new TdClient(nextTr),config,new ChatStore(),undefined,undefined,undefined,new ScheduledSubmissionJournal(storage));t.after(()=>next.stop());await next.start();await next.scheduledTextCreation.open(14);const state=next.scheduledTextCreation.snapshot();assert.equal(state.status,'unconfirmed');assert.equal(state.text,'');assert.equal(state.pendingChatId,14);assert.deepEqual(await book.load(owner),pending);assert.equal(nextTr.requests.filter(v=>v['@type']==='sendMessage').length,0);
 await next.scheduledTextCreation.reviewRecovery(state.scope);await next.scheduledTextCreation.confirmRecovery(state.scope);assert.equal(next.scheduledTextCreation.snapshot().status,'resolved');assert.equal(await book.load(owner),undefined);assert.equal(nextTr.requests.filter(v=>v['@type']==='sendMessage').length,0);
});
test('creation custom window refreshes the source without staging a date, reserving storage or sending',async t=>{
 const s=await fixture(t);await s.actor.open(3);const scope=s.actor.snapshot().scope;s.actor.setText(scope,TEXT);s.tr.clock+=30;const window=await s.actor.prepareCustom(scope);assert.equal(window.clock,1700000030);assert.equal(window.selected%60,0);assert.ok(window.selected>=window.clock+7200);assert.equal(s.actor.snapshot().selectedDate,0);assert.equal(s.actor.snapshot().text,TEXT);assert.equal(s.storage.writes.length,0);assert.equal(s.tr.calls('sendMessage').length,0);
});
test('creation custom minute selection copies civil fields and uses the same original-request and full-queue confirmation',async t=>{
 const s=await fixture(t);await s.actor.open(3);const scope=s.actor.snapshot().scope,parts=localScheduledParts(Math.ceil((s.tr.clock+10000)/60)*60),date=localScheduledTimestamp(parts);s.actor.setText(scope,TEXT);await s.actor.chooseDate(scope,parts);parts.minute=(parts.minute+11)%60;assert.equal(s.actor.snapshot().selectedDate,date);await s.actor.review(scope);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'created',s.actor.snapshot().error);assert.equal(s.actor.snapshot().messageId,scheduledMessageId(501,date));assert.equal(s.tr.calls('sendMessage').length,1);assert.equal(s.tr.calls('sendMessage')[0].options.scheduling_state.send_date,date);
});
test('creation custom opening/canceling preserves the already staged minute and does not create a second intent',async t=>{
 const s=await fixture(t);await s.actor.open(3);const scope=s.actor.snapshot().scope,parts=localScheduledParts(Math.ceil((s.tr.clock+7200)/60)*60),date=localScheduledTimestamp(parts);s.actor.setText(scope,TEXT);await s.actor.chooseDate(scope,parts);const before=s.actor.snapshot();assert.equal((await s.actor.prepareCustom(scope)).selected,date);assert.equal(s.actor.snapshot().selectedDate,before.selectedDate);assert.equal(s.actor.snapshot().text,before.text);assert.equal(s.storage.writes.length,0);assert.equal(s.tr.calls('sendMessage').length,0);
});
test('invalid custom calendar input leaves a prior valid selection intact without reading or reserving',async t=>{
 const s=await fixture(t),scope=await ready(s);s.actor.edit(scope);const before=s.actor.snapshot(),count=s.tr.requests.length;await assert.rejects(s.actor.chooseDate(scope,{year:2026,month:2,day:30,hour:12,minute:0}));assert.deepEqual(s.actor.snapshot(),before);assert.equal(s.tr.requests.length,count);assert.equal(s.storage.writes.length,0);
});
test('creation custom past, too-close, beyond-window or existing-queue date cannot reach submission',async t=>{
 for(const delta of [-600,60,2592060]){const s=await fixture(t);await s.actor.open(3);await s.actor.chooseDate(s.actor.snapshot().scope,localScheduledParts(Math.floor((s.tr.clock+delta)/60)*60));assert.equal(s.actor.snapshot().status,'stale');assert.equal(s.storage.writes.length,0);assert.equal(s.tr.calls('sendMessage').length,0);}
 const s=await fixture(t),date=Math.ceil((s.tr.clock+7200)/60)*60;s.tr.rows[0]=row(899,date,'same date');s.tr.rows.sort((a,b)=>b.id-a.id);await s.actor.open(3);await s.actor.chooseDate(s.actor.snapshot().scope,localScheduledParts(date));assert.equal(s.actor.snapshot().status,'stale');assert.match(s.actor.snapshot().error,/相同/);
});
test('creation custom timezone changes after selection or review never shift the plan or dispatch',async t=>{
 const original=process.env.TZ;try{for(const stage of ['selection','review']){process.env.TZ='Etc/UTC';const s=await fixture(t);await s.actor.open(3);const scope=s.actor.snapshot().scope;s.actor.setText(scope,TEXT);await s.actor.chooseDate(scope,localScheduledParts(Math.ceil((s.tr.clock+7200)/60)*60));const date=s.actor.snapshot().selectedDate;if(stage==='review')await s.actor.review(scope);process.env.TZ='Asia/Shanghai';if(stage==='review'){await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'stale');}else{await assert.rejects(s.actor.review(scope),/时区/);assert.equal(s.actor.snapshot().selectedDate,date);}assert.equal(s.storage.writes.length,0);assert.equal(s.tr.calls('sendMessage').length,0);}}
 finally{if(original===undefined)delete process.env.TZ;else process.env.TZ=original;}
});
test('creation custom parts are copied before an awaited read and a timezone change during that read invalidates the choice',async t=>{
 const original=process.env.TZ;try{for(const changeZone of [false,true]){process.env.TZ='Etc/UTC';const s=await fixture(t);await s.actor.open(3);const scope=s.actor.snapshot().scope,parts=localScheduledParts(Math.ceil((s.tr.clock+7200)/60)*60),date=localScheduledTimestamp(parts);let held;s.tr.handlers.set('getOption',q=>{if(q.name==='unix_time'){held=q;return null}});const work=s.actor.chooseDate(scope,parts);await until(()=>held);parts.minute=(parts.minute+9)%60;if(changeZone)process.env.TZ='Asia/Kathmandu';s.tr.respond(held,{'@type':'optionValueInteger',value:String(s.tr.clock)});await work;assert.equal(s.actor.snapshot().status,changeZone?'stale':'editing');assert.equal(s.actor.snapshot().selectedDate,changeZone?0:date);assert.equal(s.tr.calls('sendMessage').length,0);}}
 finally{if(original===undefined)delete process.env.TZ;else process.env.TZ=original;}
});
test('creation custom fresh reads mask source and cannot resurrect a closed editor',async t=>{
 const s=await fixture(t);await s.actor.open(3);const scope=s.actor.snapshot().scope;let held;s.tr.handlers.set('getOption',q=>{if(q.name==='unix_time'){held=q;return null}});const work=s.actor.prepareCustom(scope);await until(()=>held);assert.deepEqual(s.actor.snapshot().sources,[0]);assert.equal(s.actor.snapshot().busy,true);s.actor.close(scope);const done=assert.rejects(work,/页面或账号状态/);s.tr.respond(held,{'@type':'optionValueInteger',value:String(s.tr.clock)});await done;assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().selectedDate,0);assert.equal(s.tr.calls('sendMessage').length,0);
});
test('unrelated group updates and ordinary message edits/deletes/success preserve an active independent review',async t=>{
 const s=await fixture(t),scope=await ready(s);for(const update of [
  {'@type':'updateBasicGroup',basic_group:{...s.tr.group,id:80,status:{'@type':'chatMemberStatusLeft'}}},
  {'@type':'updateSupergroup',supergroup:{'@type':'supergroup',id:30,status:{'@type':'chatMemberStatusLeft'}}},
  {'@type':'updateMessageContent',chat_id:3,message_id:1048576,new_content:{'@type':'messageText'}},
  {'@type':'updateMessageEdited',chat_id:3,message_id:1048576},
  {'@type':'updateDeleteMessages',chat_id:3,message_ids:[1048576]},
  {'@type':'updateMessageSendSucceeded',old_message_id:2097152,message:{...row(),id:1048576,scheduling_state:null}},
  {'@type':'updateChatPermissions',chat_id:8,permissions:{can_send_basic_messages:false}}
 ]){s.tr.event(update);assert.equal(s.actor.snapshot().status,'review');assert.equal(s.actor.snapshot().text,TEXT);}
 await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'created',s.actor.snapshot().error);assert.equal(s.tr.calls('sendMessage').length,1);
});
test('actual target group, scheduling IDs, permissions, sender and auto-delete events invalidate old confirmation',async t=>{
 for(const update of [
  {'@type':'updateBasicGroup',basic_group:{'@type':'basicGroup',id:30,status:{'@type':'chatMemberStatusLeft'}}},
  {'@type':'updateMessageContent',chat_id:3,message_id:scheduledMessageId(900,1800000000)},
  {'@type':'updateDeleteMessages',chat_id:3,message_ids:[scheduledMessageId(900,1800000000)]},
  {'@type':'updateChatPermissions',chat_id:3,permissions:{can_send_basic_messages:false}},
  {'@type':'updateChatMessageSender',chat_id:3,message_sender_id:{'@type':'messageSenderChat',chat_id:3}},
  {'@type':'updateChatMessageAutoDeleteTime',chat_id:3,message_auto_delete_time:10},
  {'@type':'updateChatBusinessBotManageBar',chat_id:3,business_bot_manage_bar:{}}
 ]){const s=await fixture(t),scope=await ready(s);s.tr.event(update);assert.equal(s.actor.snapshot().status,'stale');assert.equal(s.actor.snapshot().text,'');assert.deepEqual(s.actor.snapshot().sources,[0]);await assert.rejects(s.actor.confirm(scope));assert.equal(s.storage.writes.length,0);}
});
