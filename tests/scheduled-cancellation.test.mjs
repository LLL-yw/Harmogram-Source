import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {ScheduledCancellation} from '../entry/src/main/ets/core/ScheduledCancellation.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
class Controlled extends DemoTransport {
 requests=[];handlers=new Map();callback;
 start(fn){this.callback=fn;super.start(fn)}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.handlers.has(q['@type'])){const r=this.handlers.get(q['@type'])(q);if(r===null)return;if(r!==undefined){this.respond(q,r);return}}super.send(payload)}
 respond(q,value){this.callback(JSON.stringify({...value,'@extra':q['@extra']}))}
 event(value){this.callback(JSON.stringify(value))}
 calls(type){return this.requests.filter(q=>q['@type']===type)}
}
const at={'@type':'messageSchedulingStateSendAtDate',send_date:1800000000,repeat_period:0};
const raw=(patch={})=>({'@type':'message',id:943718400,chat_id:8,is_outgoing:true,can_be_saved:true,scheduling_state:at,content:{'@type':'messageText',text:{'@type':'formattedText',text:'Chosen_scheduled',entities:[]}},...patch});
const chat=(patch={})=>({'@type':'chat',id:8,title:'Synthetic group',type:{'@type':'chatTypeBasicGroup',basic_group_id:80},has_protected_content:false,...patch});
const page=(messages=[])=>({'@type':'messages',total_count:messages.length,messages});
async function fixture(t){const tr=new Controlled(),client=new TdClient(tr,1200),actor=new ScheduledCancellation(client,()=>true);t.after(async()=>{actor.stop();await client.stop()});client.start();tr.handlers.set('getMe',()=>({'@type':'user',id:1000}));tr.handlers.set('getChat',()=>chat());tr.handlers.set('getMessage',()=>raw());tr.handlers.set('getMessageProperties',()=>({'@type':'messageProperties',can_be_deleted_for_all_users:true}));tr.handlers.set('deleteMessages',()=>({'@type':'ok'}));tr.handlers.set('getChatScheduledMessages',()=>page());return {tr,client,actor}}
async function review(s){await s.actor.open(8,943718400);assert.equal(s.actor.snapshot().canCancel,true);return s.actor.snapshot().scope}
async function until(fn){for(let i=0;i<200;i++){if(fn())return;await delay(1)}assert.fail('No held request')}
test('review never mutates and confirmation sends exactly one reviewed ID then proves queue absence',async t=>{
 const s=await fixture(t),scope=await review(s);assert.equal(s.tr.calls('deleteMessages').length,0);assert.equal(s.actor.snapshot().text,'Chosen_scheduled');await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'removed');assert.deepEqual(s.tr.calls('deleteMessages').map(q=>({chat_id:q.chat_id,message_ids:q.message_ids,revoke:q.revoke})),[{chat_id:8,message_ids:[943718400],revoke:true}]);assert.equal(s.tr.calls('getChatScheduledMessages').length,1);assert.equal(s.tr.calls('sendMessage').length,0);assert.equal(s.tr.calls('editMessageSchedulingState').length,0);await assert.rejects(s.actor.confirm(scope));
});
test('self-only, absent, malformed or revoked permissions never allow destructive confirmation',async t=>{
 const s=await fixture(t);for(const props of [{'@type':'messageProperties',can_be_deleted_only_for_self:true},{'@type':'ok',can_be_deleted_for_all_users:true},{'@type':'messageProperties',can_be_deleted_for_all_users:'true'},{'@type':'messageProperties',can_be_deleted_for_all_users:false}]){s.tr.handlers.set('getMessageProperties',()=>props);await s.actor.open(8,943718400);assert.equal(s.actor.snapshot().canCancel,false);await assert.rejects(s.actor.confirm(s.actor.snapshot().scope))}assert.equal(s.tr.calls('deleteMessages').length,0);
});
test('ordinary, incoming, pending, ephemeral, foreign and unknown scheduled sources are refused',async t=>{
 const s=await fixture(t);for(const patch of [{scheduling_state:null},{scheduling_state:{}},{scheduling_state:{'@type':'future'}},{is_outgoing:false},{sending_state:{'@type':'messageSendingStatePending'}},{self_destruct_type:{}},{ephemeral_content:{}},{id:'943718400'},{id:419430401},{chat_id:'8'},{chat_id:9}]){s.tr.handlers.set('getMessage',()=>raw(patch));await s.actor.open(8,943718400);assert.equal(s.actor.snapshot().canCancel,false);assert.equal(s.actor.snapshot().text,'')}assert.equal(s.tr.calls('deleteMessages').length,0);
});
test('fresh exact chat identity and protection are required, secret chat remains unsupported',async t=>{
 const s=await fixture(t);for(const patch of [{id:'8'},{id:9},{title:''},{title:'Bad\nname'},{has_protected_content:undefined},{type:{'@type':'chatTypeSecret'}}]){s.tr.handlers.set('getChat',()=>chat(patch));await s.actor.open(8,943718400);assert.equal(s.actor.snapshot().canCancel,false);assert.deepEqual(s.actor.snapshot().sources,[0])}
});
test('changed content, time, repeat, topic, album, forward source or save flag requires a new review',async t=>{
 for(const patch of [{content:{'@type':'messageText',text:{'@type':'formattedText',text:'Changed'}}},{scheduling_state:{...at,send_date:1900000000}},{scheduling_state:{...at,repeat_period:86400}},{topic_id:{'@type':'messageTopicForum',forum_topic_id:7}},{media_album_id:'9223372036854775807'},{forward_info:{'@type':'messageForwardInfo'}},{can_be_saved:false}]){const s=await fixture(t),scope=await review(s);s.tr.handlers.set('getMessage',()=>raw(patch));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'stale');assert.equal(s.tr.calls('deleteMessages').length,0)}
});
test('changed chat title/protection or fresh rights cannot reuse an old destructive review',async t=>{
 for(const method of ['getChat','getMessageProperties']){const s=await fixture(t),scope=await review(s);s.tr.handlers.set(method,()=>method==='getChat'?chat({title:'Changed'}):{'@type':'messageProperties',can_be_deleted_for_all_users:false});await s.actor.confirm(scope);assert.equal(s.tr.calls('deleteMessages').length,0);assert.equal(s.actor.snapshot().canCancel,false)}
});
test('review expires after sixty seconds and a backward clock cannot authorize cancellation',async t=>{
 for(const delta of [60001,-1]){const s=await fixture(t);s.actor.stop();let now=100000;const actor=new ScheduledCancellation(s.client,()=>true,()=>now);t.after(()=>actor.stop());await actor.open(8,943718400);now+=delta;await actor.confirm(actor.snapshot().scope);assert.equal(s.tr.calls('deleteMessages').length,0);assert.equal(actor.snapshot().status,'stale')}
});
test('fresh account change closes the previous private review before dispatch',async t=>{
 const s=await fixture(t),scope=await review(s);s.tr.handlers.set('getMe',()=>({'@type':'user',id:2000}));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().text,'');assert.equal(s.tr.calls('deleteMessages').length,0);
});
test('duplicate confirmation and another review are blocked while deletion is pending',async t=>{
 const s=await fixture(t),scope=await review(s);let held;s.tr.handlers.set('deleteMessages',q=>{held=q;return null});const work=s.actor.confirm(scope);await until(()=>held);await assert.rejects(s.actor.confirm(scope));await assert.rejects(s.actor.open(8,943718400));assert.equal(s.tr.calls('deleteMessages').length,1);s.tr.respond(held,{'@type':'ok'});await work;assert.equal(s.actor.snapshot().status,'removed');
});
test('non-ok and transport errors stay unconfirmed without automatic retry or leaked server details',async t=>{
 for(const result of [{'@type':'unexpected'},{'@type':'error',code:408,message:'Private_internal_detail'}]){const s=await fixture(t),scope=await review(s);s.tr.handlers.set('deleteMessages',()=>result);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.doesNotMatch(s.actor.snapshot().error,/Private_internal_detail/);await assert.rejects(s.actor.confirm(scope));assert.equal(s.tr.calls('deleteMessages').length,1)}
});
test('ok alone is insufficient when the selected message remains scheduled',async t=>{
 const s=await fixture(t),scope=await review(s);s.tr.handlers.set('getChatScheduledMessages',()=>page([raw()]));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.match(s.actor.snapshot().error,/队列结果未确认/);assert.equal(s.actor.snapshot().canCancel,false);
});
test('failed, foreign, duplicate, ordinary, out-of-order or over-budget queue readback cannot prove removal',async t=>{
 for(const result of [{'@type':'error',code:500,message:'read failed'},{'@type':'ok'},page([raw({chat_id:9})]),page([raw({id:2}),raw({id:2})]),page([raw({id:2,scheduling_state:null})]),page([raw({id:1}),raw({id:2})]),page(Array.from({length:1001},(_,i)=>raw({id:2000-i})))]){const s=await fixture(t),scope=await review(s);s.tr.handlers.set('getChatScheduledMessages',()=>result);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed')}
});
test('removing one target permits unrelated known or unknown scheduled rows to remain',async t=>{
 const s=await fixture(t),scope=await review(s);s.tr.handlers.set('getChatScheduledMessages',()=>page([raw({id:30,scheduling_state:{'@type':'future'}}),raw({id:20})]));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'removed');
});
test('updates before confirmation invalidate review without an implicit reread or mutation',async t=>{
 const s=await fixture(t),scope=await review(s),before=s.tr.requests.length;s.tr.event({'@type':'updateMessageContent',chat_id:8,message_id:943718400,new_content:{}});assert.equal(s.actor.snapshot().status,'stale');assert.equal(s.actor.snapshot().text,'');assert.equal(s.tr.requests.length,before);await assert.rejects(s.actor.confirm(scope));assert.equal(s.tr.calls('deleteMessages').length,0);
});
test('update during final preflight blocks deletion even when a late old target matches',async t=>{
 const s=await fixture(t),scope=await review(s);let held;s.tr.handlers.set('getMessage',q=>{held=q;return null});const work=s.actor.confirm(scope);await until(()=>held);s.tr.event({'@type':'updateChatHasProtectedContent',chat_id:8,has_protected_content:true});s.tr.respond(held,raw());await work;assert.equal(s.actor.snapshot().status,'stale');assert.equal(s.tr.calls('deleteMessages').length,0);
});
test('expected delete events before readback do not replace queue proof or cause replay',async t=>{
 const s=await fixture(t),scope=await review(s);s.tr.handlers.set('deleteMessages',()=>{s.tr.event({'@type':'updateDeleteMessages',chat_id:8,message_ids:[943718400],is_permanent:true,from_cache:false});return {'@type':'ok'}});await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'removed');assert.equal(s.tr.calls('getChatScheduledMessages').length,1);assert.equal(s.tr.calls('deleteMessages').length,1);
});
test('updates during held readback reject a stale absence result',async t=>{
 const s=await fixture(t),scope=await review(s);let held;s.tr.handlers.set('getChatScheduledMessages',q=>{held=q;return null});const work=s.actor.confirm(scope);await until(()=>held);s.tr.event({'@type':'updateChatHasScheduledMessages',chat_id:8,has_scheduled_messages:true});s.tr.respond(held,page());await work;assert.equal(s.actor.snapshot().status,'unconfirmed');
});
test('closing or authorization loss before mutation suppresses held final metadata',async t=>{
 for(const auth of [false,true]){const s=await fixture(t),scope=await review(s);let held;s.tr.handlers.set('getMessage',q=>{held=q;return null});const work=s.actor.confirm(scope);await until(()=>held);if(auth)s.tr.event({'@type':'updateAuthorizationState',authorization_state:{'@type':'authorizationStateClosed'}});else s.actor.close(scope);s.tr.respond(held,raw());await work;assert.equal(s.actor.snapshot().active,false);assert.equal(s.tr.calls('deleteMessages').length,0)}
});
test('late deletion response after close cannot republish old confirmation content',async t=>{
 const s=await fixture(t),scope=await review(s);let held;s.tr.handlers.set('deleteMessages',q=>{held=q;return null});const work=s.actor.confirm(scope);await until(()=>held);s.actor.close(scope);s.tr.respond(held,{'@type':'ok'});await work;assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().title,'');assert.equal(s.tr.calls('getChatScheduledMessages').length,0);
});
test('unknown source is protected before content, no-save and protected chats retain conservative scope',async t=>{
 const s=await fixture(t),seen=[];const unsub=s.actor.subscribe(()=>seen.push(s.actor.snapshot()));t.after(unsub);s.tr.handlers.set('getMessage',()=>raw({can_be_saved:false}));await review(s);assert.deepEqual(seen[0].sources,[0]);assert.equal(seen[0].text,'');assert.deepEqual(s.actor.snapshot().sources,[0]);assert.equal(s.actor.snapshot().canCancel,true);const snapshot=s.actor.snapshot();snapshot.sources[0]=8;snapshot.schedule.kind='none';assert.deepEqual(s.actor.snapshot().sources,[0]);assert.equal(s.actor.snapshot().schedule.kind,'atDate');
});
test('invalid IDs and changing mode make no deletion request',async t=>{
 const s=await fixture(t);for(const [chatId,messageId] of [[0,1],['8',1],[8,0],[8,-1],[8,'943718400'],[8,9007199254740992]])await assert.rejects(s.actor.open(chatId,messageId));const scope=await review(s);s.tr.synthetic=false;await assert.rejects(s.actor.confirm(scope));assert.equal(s.tr.calls('deleteMessages').length,0);
});
test('real explicit demo removes only one scheduled row, preserves ordinary window and retains removal until new transport',async t=>{
 const tr=new Controlled(),client=new TdClient(tr,1200),service=new TelegramService(client,{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(8);service.composer.change('Draft_kept');const before=service.store.listMessages(8).map(m=>m.id);await service.scheduled.open(8);assert.equal(service.scheduled.snapshot().rows.length,4);await service.scheduledCancellation.open(8,943718400);await service.scheduledCancellation.confirm(service.scheduledCancellation.snapshot().scope);assert.equal(service.scheduledCancellation.snapshot().status,'removed');await service.scheduled.open(8);assert.deepEqual(service.scheduled.snapshot().rows.map(r=>r.id),[942669824,941621248,940572672]);assert.deepEqual(service.store.listMessages(8).map(m=>m.id),before);assert.equal(service.composer.snapshot().text,'Draft_kept');assert.equal(tr.calls('sendMessage').length,0);
});
