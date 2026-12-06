import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {ScheduledMessages} from '../entry/src/main/ets/core/ScheduledMessages.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {ContentProtection} from '../entry/src/main/ets/core/ContentProtection.ts';
import {ContentWindowPolicy} from '../entry/src/main/ets/core/ContentWindowPolicy.ts';
class Controlled extends DemoTransport {
 requests=[];handlers=new Map();callback;
 start(fn){this.callback=fn;super.start(fn)}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.handlers.has(q['@type'])){const r=this.handlers.get(q['@type'])(q);if(r===null)return;if(r!==undefined){this.respond(q,r);return}}super.send(payload)}
 respond(q,value){this.callback(JSON.stringify({...value,'@extra':q['@extra']}))}
 event(value){this.callback(JSON.stringify(value))}
 calls(type){return this.requests.filter(q=>q['@type']===type)}
}
const config={apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='};
const at={'@type':'messageSchedulingStateSendAtDate',send_date:1800000000,repeat_period:86400};
const raw=(id=100,patch={})=>({'@type':'message',id,chat_id:8,can_be_saved:true,scheduling_state:at,content:{'@type':'messageText',text:{'@type':'formattedText',text:'Queue_only',entities:[]}},...patch});
const page=(messages=[raw()])=>({'@type':'messages',total_count:messages.length,messages});
async function fixture(t){const tr=new Controlled(),client=new TdClient(tr,1200),service=new TelegramService(client,config);t.after(()=>service.stop());await service.start();await service.loadChats();tr.handlers.set('getChatScheduledMessages',()=>page());return {tr,client,service,actor:service.scheduled,store:service.store}}
async function until(fn){for(let i=0;i<200;i++){if(fn())return;await delay(1)}assert.fail('No held request')}
test('scheduled actor has independent rows and no normal read, download, send or scheduling mutation',async t=>{
 const s=await fixture(t);s.store.touchWindow(8);s.store.mergeSent(raw(99,{scheduling_state:null}));const before=s.store.listMessages(8).map(m=>m.id),history={...s.service.history};assert.equal(before.length,1);s.tr.requests=[];await s.actor.open(8);
 assert.deepEqual(s.actor.snapshot().rows.map(r=>r.id),[100]);assert.deepEqual(s.store.listMessages(8).map(m=>m.id),before);assert.deepEqual(s.service.history,history);
 assert.deepEqual(s.tr.requests.map(q=>q['@type']),['getMe','getChat','getChatScheduledMessages','getMe']);assert.deepEqual(Object.keys(s.tr.calls('getChatScheduledMessages')[0]).sort(),['@extra','@type','chat_id']);
});
test('server ID order is preserved including the largest safe message ID, not date sorted',async t=>{
 const s=await fixture(t);s.tr.handlers.set('getChatScheduledMessages',()=>page([raw(Number.MAX_SAFE_INTEGER,{scheduling_state:{...at,send_date:1700000000}}),raw(100,{scheduling_state:{...at,send_date:1900000000}})]));await s.actor.open(8);assert.deepEqual(s.actor.snapshot().rows.map(r=>r.id),[Number.MAX_SAFE_INTEGER,100]);assert.equal(s.actor.snapshot().rows[0].schedule.sendDate,1700000000);
});
test('unknown and malformed nonnull states stay queued and never become ordinary sent messages',async t=>{
 const s=await fixture(t);for(const state of [false,0,'future',{}, {'@type':'future'},{...at,repeat_period:7},{...at,send_date:0}]){s.tr.handlers.set('getChatScheduledMessages',()=>page([raw(100,{scheduling_state:state})]));await s.actor.open(8);assert.equal(s.actor.snapshot().rows[0].schedule.known,false);assert.equal(s.store.listMessages(8).some(m=>m.id===100),false)}
});
test('known date, repeat, online and video states retain descriptive metadata',async t=>{
 const s=await fixture(t);s.tr.handlers.set('getChatScheduledMessages',()=>page([raw(3),raw(2,{scheduling_state:{'@type':'messageSchedulingStateSendWhenOnline'}}),raw(1,{scheduling_state:{'@type':'messageSchedulingStateSendWhenVideoProcessed',send_date:1800003600}})]));await s.actor.open(8);assert.deepEqual(s.actor.snapshot().rows.map(r=>r.schedule.kind),['atDate','whenOnline','videoProcessing']);assert.equal(s.actor.snapshot().rows[0].schedule.repeatPeriod,86400);
});
test('normal, duplicate, foreign, coerced, unsafe or non-descending rows reject the entire queue',async t=>{
 const s=await fixture(t);for(const messages of [[raw(1,{scheduling_state:null})],[raw(1,{scheduling_state:undefined})],[raw(2),raw(2)],[raw(1,{chat_id:9})],[raw('1')],[raw(1,{chat_id:'8'})],[raw(0)],[raw(-1)],[raw(9007199254740992)],[raw(1),raw(2)]]){s.tr.handlers.set('getChatScheduledMessages',()=>page(messages));await s.actor.open(8);assert.equal(s.actor.snapshot().received,false);assert.deepEqual(s.actor.snapshot().rows,[]);assert.match(s.actor.snapshot().error,/无法确认/)}
});
test('whole vector validation rejects bad hidden tails rather than publishing a good first hundred',async t=>{
 const s=await fixture(t);const rows=Array.from({length:101},(_,i)=>raw(200-i));rows[100]=raw(100,{chat_id:9});s.tr.handlers.set('getChatScheduledMessages',()=>page(rows));await s.actor.open(8);assert.equal(s.actor.snapshot().rows.length,0);assert.equal(s.actor.snapshot().received,false);
});
test('bounded whole vector distinguishes display truncation from real empty and has no pagination RPC',async t=>{
 const s=await fixture(t);for(const count of [0,100,101,1000]){s.tr.handlers.set('getChatScheduledMessages',()=>page(Array.from({length:count},(_,i)=>raw(2000-i))));await s.actor.open(8);assert.equal(s.actor.snapshot().loaded,count);assert.equal(s.actor.snapshot().rows.length,Math.min(100,count));assert.equal(s.actor.snapshot().limited,count>100);assert.equal(s.actor.snapshot().received,true)}s.tr.handlers.set('getChatScheduledMessages',()=>page(Array.from({length:1001},(_,i)=>raw(2000-i))));await s.actor.open(8);assert.match(s.actor.snapshot().error,/上限/);assert.equal(s.actor.snapshot().rows.length,0);
});
test('malformed top-level messages/count fails without keeping an earlier loaded title',async t=>{
 const s=await fixture(t);await s.actor.open(8);for(const result of [{'@type':'ok'},{...page(),messages:'bad'},{...page(),total_count:'1'},{...page(),total_count:-1}]){s.tr.handlers.set('getChatScheduledMessages',()=>result);await s.actor.open(8);assert.equal(s.actor.snapshot().title,'');assert.equal(s.actor.snapshot().rows.length,0);assert.equal(s.actor.snapshot().received,false)}
});
test('fresh chat identity/type/title/protection is mandatory before queue dispatch',async t=>{
 const s=await fixture(t);const original=await s.client.request('getChat',{chat_id:8});for(const patch of [{id:9},{id:'8'},{title:''},{title:'bad\nname'},{has_protected_content:undefined},{type:{'@type':'chatTypeSecret'}}]){s.tr.requests=[];s.tr.handlers.set('getChat',()=>({...original,...patch}));await s.actor.open(8);assert.equal(s.tr.calls('getChatScheduledMessages').length,0);assert.equal(s.actor.snapshot().rows.length,0);assert.match(s.actor.snapshot().error,/来源或内容保护/)}
});
test('fresh account checked both before and after queue, identity change closes all public content',async t=>{
 const s=await fixture(t);let calls=0;s.tr.handlers.set('getMe',()=>({'@type':'user',id:++calls===1?100:200}));await s.actor.open(8);assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().title,'');assert.equal(s.actor.snapshot().rows.length,0);
});
test('unknown account and queue RPC failures never turn into an empty successful result',async t=>{
 for(const method of ['getMe','getChatScheduledMessages']){const s=await fixture(t);s.tr.handlers.set(method,()=>({'@type':'error',code:500,message:'Read unavailable'}));await s.actor.open(8);assert.equal(s.actor.snapshot().received,false);assert.equal(s.actor.snapshot().rows.length,0);assert.match(s.actor.snapshot().error,/Read unavailable/)}
});
test('closing, stopping or backgrounding suppresses held queue publication',async t=>{
 for(const action of ['close','stop','background']){const s=await fixture(t);let held;s.tr.handlers.set('getChatScheduledMessages',q=>{held=q;return null});const work=s.actor.open(8);await until(()=>held);if(action==='close')s.actor.close(s.actor.snapshot().scope);else if(action==='stop')s.actor.stop();else s.service.setVisible(false);s.tr.respond(held,page());await work;assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().rows.length,0)}
});
test('authorization loss closes a pending queue and refuses further reads',async t=>{
 const s=await fixture(t);let held;s.tr.handlers.set('getChatScheduledMessages',q=>{held=q;return null});const work=s.actor.open(8);await until(()=>held);s.tr.event({'@type':'updateAuthorizationState',authorization_state:{'@type':'authorizationStateWaitPhoneNumber'}});s.tr.respond(held,page());await work;assert.equal(s.actor.snapshot().active,false);await assert.rejects(s.actor.open(8));
});
test('relevant updates while loading reject stale data, and loaded updates require explicit refresh',async t=>{
 for(const event of [{'@type':'updateChatTitle',chat_id:8,title:'New'},{'@type':'updateChatHasProtectedContent',chat_id:8,has_protected_content:true},{'@type':'updateChatHasScheduledMessages',chat_id:8,has_scheduled_messages:false},{'@type':'updateMessageContent',chat_id:8,message_id:100,new_content:{}},{'@type':'updateDeleteMessages',chat_id:8,message_ids:[100]},{'@type':'updateNewMessage',message:raw()}]){const s=await fixture(t);let held;s.tr.handlers.set('getChatScheduledMessages',q=>{held=q;return null});const work=s.actor.open(8);await until(()=>held);s.tr.event(event);s.tr.respond(held,page());await work;assert.equal(s.actor.snapshot().rows.length,0);assert.match(s.actor.snapshot().error,/已变化/)}const s=await fixture(t);await s.actor.open(8);const count=s.tr.calls('getChatScheduledMessages').length;s.tr.event({'@type':'updateMessageContent',chat_id:8,message_id:100,new_content:{}});assert.equal(s.actor.snapshot().rows.length,0);assert.equal(s.tr.calls('getChatScheduledMessages').length,count);
});
test('unrelated chat updates do not invalidate a queue and refresh suppresses older late results',async t=>{
 const s=await fixture(t);await s.actor.open(8);s.tr.event({'@type':'updateDeleteMessages',chat_id:9,message_ids:[100]});assert.equal(s.actor.snapshot().rows.length,1);let held;s.tr.handlers.set('getChatScheduledMessages',q=>{if(!held){held=q;return null}return page([])});const old=s.actor.open(8);await until(()=>held);await s.actor.open(8);s.tr.respond(held,page());await old;assert.equal(s.actor.snapshot().received,true);assert.equal(s.actor.snapshot().rows.length,0);
});
test('privacy is conservative before publication and for unknown save permission, scope closes independently',async t=>{
 const s=await fixture(t),policy=new ContentWindowPolicy(),protection=new ContentProtection(s.store,policy),content=protection.open();t.after(()=>protection.stop());const observations=[];const unsub=s.actor.subscribe(()=>{const next=s.actor.snapshot();content.update(next.sources);observations.push({title:next.title,rows:next.rows.length,protected:protection.snapshot().required})});t.after(unsub);s.tr.handlers.set('getChatScheduledMessages',()=>page([raw(100,{can_be_saved:undefined})]));await s.actor.open(8);assert.equal(observations[0].protected,true);assert.equal(observations.at(-1).protected,true);assert.equal(s.actor.snapshot().rows[0].canSave,false);s.actor.close(s.actor.snapshot().scope);assert.equal(protection.snapshot().required,false);content.close();
});
test('preview is bounded plain text without entity/link/media execution and snapshot is detached',async t=>{
 const s=await fixture(t);s.tr.handlers.set('getChatScheduledMessages',()=>page([raw(3,{content:{'@type':'messageText',text:{'@type':'formattedText',text:'😀'.repeat(700),entities:[]}}}),raw(2,{content:{'@type':'messageVideo',caption:{'@type':'formattedText',text:'Caption'},video:{video:{id:999}}}}),raw(1,{content:{'@type':'futureSecretContent',text:'hidden'}})]));await s.actor.open(8);const state=s.actor.snapshot();assert.equal(Array.from(state.rows[0].text).length,500);assert.equal(state.rows[1].kind,'视频');assert.equal(state.rows[1].text,'Caption');assert.equal(state.rows[2].text,'其他消息 · 仅显示类型');state.rows[0].schedule.kind='bad';state.sources[0]=999;assert.equal(s.actor.snapshot().rows[0].schedule.kind,'atDate');assert.equal(s.actor.snapshot().sources[0],8);assert.equal(s.tr.calls('downloadFile').length,0);
});
test('actual explicit demo has four known/unknown rows, protected row and real empty with no normal pollution',async t=>{
 const s=await fixture(t);s.tr.handlers.delete('getChatScheduledMessages');await s.actor.open(8);assert.deepEqual(s.actor.snapshot().rows.map(r=>r.schedule.kind),['atDate','whenOnline','videoProcessing','unknown']);assert.match(s.actor.snapshot().rows[0].text,/合成定时/);assert.equal(s.store.listMessages(8).some(m=>m.id===943718400),false);await s.actor.open(5);assert.deepEqual(s.actor.snapshot().sources,[0]);await s.actor.open(4);assert.equal(s.actor.snapshot().received,true);assert.equal(s.actor.snapshot().rows.length,0);
});
test('queue refresh and close preserve independent composer drafts',async t=>{
 const s=await fixture(t);await s.service.openChat(1);s.service.composer.change('Other_draft');await s.service.openChat(8);s.service.composer.change('Main_draft');const before=s.service.composer.snapshot();await s.actor.open(8);await s.actor.open(8);s.actor.close(s.actor.snapshot().scope);assert.equal(s.service.composer.snapshot().text,before.text);await s.service.openChat(1);assert.equal(s.service.composer.snapshot().text,'Other_draft');await s.service.openChat(8);assert.equal(s.service.composer.snapshot().text,'Main_draft');
});
test('invalid chat IDs and changed transport mode cannot dispatch a queue read',async t=>{
 const s=await fixture(t);for(const value of [0,'8',1.5,9007199254740992])await assert.rejects(s.actor.open(value));assert.equal(s.tr.calls('getChatScheduledMessages').length,0);s.tr.synthetic=false;await s.actor.open(8);assert.equal(s.tr.calls('getChatScheduledMessages').length,0);assert.match(s.actor.snapshot().error,/授权状态已变化/);assert.deepEqual(s.actor.snapshot().sources,[0]);
});
