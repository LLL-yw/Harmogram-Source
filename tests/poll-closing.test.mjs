import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {demoPolls,answerDemoPoll} from '../entry/src/main/ets/core/DemoPolls.ts';
import {PollClosing} from '../entry/src/main/ets/core/PollClosing.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
const first=104857600,multi=209715200;
const message=(poll=demoPolls()[0],id=first)=>({'@type':'message',chat_id:12,id,date:1791000000,is_outgoing:true,sending_state:null,scheduling_state:null,content:{'@type':'messagePoll',poll}});
const closed=()=>({...demoPolls()[0],is_closed:true,can_see_results:true,vote_restriction_reason:{'@type':'pollVoteRestrictionReasonClosed'}});
class Controlled extends DemoTransport {
 requests=[];handlers=new Map();callback;
 start(fn){this.callback=fn;super.start(fn)}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.handlers.has(q['@type'])){const result=this.handlers.get(q['@type'])(q);if(result===null)return;if(result!==undefined){this.respond(q,result);return;}}super.send(payload)}
 respond(q,value){this.callback(JSON.stringify({...value,'@extra':q['@extra']}))}
 event(value){this.callback(JSON.stringify(value))}
 release(q){super.send(JSON.stringify(q))}
 calls(type){return this.requests.filter(q=>q['@type']===type)}
}
async function fixture(t){const transport=new Controlled(),client=new TdClient(transport,1000),service=new TelegramService(client,{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(12);return{transport,client,service,actor:service.pollClosing};}
async function until(check){for(let i=0;i<100;i++){if(check())return;await delay(1)}assert.fail('Expected request was not dispatched')}
test('message actions separate poll close permission from text editing, and loading is read-only',async t=>{
 const s=await fixture(t);const own=await s.service.actions.inspect(12,first);assert.equal(own.canClosePoll,true);assert.equal(own.canEdit,false);assert.equal((await s.service.actions.inspect(12,multi)).canClosePoll,false);await s.actor.open(12,first);assert.equal(s.actor.snapshot().canClose,true);assert.equal(s.transport.calls('stopPoll').length,0);s.actor.close(s.actor.snapshot().scope);assert.equal(s.service.store.listMessages(12).find(m=>m.id===first).poll.closed,false);
});
test('ending an owned poll requires explicit confirmation and exact closed state readback',async t=>{
 const s=await fixture(t);await s.actor.open(12,first);await s.actor.confirm(s.actor.snapshot().scope);assert.equal(s.actor.snapshot().status,'accepted');assert.equal(s.actor.snapshot().poll.closed,true);assert.equal(s.service.store.listMessages(12).find(m=>m.id===first).poll.closed,true);assert.deepEqual(s.transport.calls('stopPoll').map(q=>[q.chat_id,q.message_id,q.reply_markup]),[[12,first,null]]);assert.equal(s.transport.calls('getMessage').length,3);assert.equal((await s.service.actions.inspect(12,first)).canClosePoll,false);
});
test('fresh message properties revoke closing permission before dispatch',async t=>{
 const s=await fixture(t);await s.actor.open(12,first);s.transport.handlers.set('getMessageProperties',()=>({'@type':'messageProperties',can_be_edited:false}));await s.actor.confirm(s.actor.snapshot().scope);assert.equal(s.transport.calls('stopPoll').length,0);assert.equal(s.actor.snapshot().canClose,false);assert.match(s.actor.snapshot().error,/权限/);
});
test('an already closed poll loads read-only and never dispatches a second close',async t=>{
 const s=await fixture(t);s.transport.handlers.set('getMessage',()=>message(closed()));await s.actor.open(12,first);assert.equal(s.actor.snapshot().canClose,false);await assert.rejects(s.actor.confirm(s.actor.snapshot().scope));assert.equal(s.transport.calls('stopPoll').length,0);
});
test('secret, pending, ephemeral and mismatched messages cannot enable close',async t=>{
 const s=await fixture(t);for(const raw of [{...message(),sending_state:{'@type':'messageSendingStatePending'}},{...message(),self_destruct_in:2},{...message(),chat_id:99},{...message(),id:multi},{...message(),content:{'@type':'messageText'}}]){s.transport.handlers.set('getMessage',()=>raw);await s.actor.open(12,first);assert.equal(s.actor.snapshot().canClose,false)}s.transport.handlers.set('getMessage',()=>message());s.transport.handlers.set('getChat',()=>({'@type':'chat',id:12,type:{'@type':'chatTypeSecret',secret_chat_id:1,user_id:1000}}));await s.actor.open(12,first);assert.equal(s.actor.snapshot().canClose,false);assert.equal(s.transport.calls('stopPoll').length,0);
});
test('changed question or option identity invalidates a prepared close without sending',async t=>{
 const s=await fixture(t);await s.actor.open(12,first);const p=demoPolls()[0];p.options[1].text.text='Replaced option';s.transport.event({'@type':'updatePoll',poll:p});assert.equal(s.actor.snapshot().stale,true);await assert.rejects(s.actor.confirm(s.actor.snapshot().scope));assert.equal(s.transport.calls('stopPoll').length,0);
});
test('other participants and own selections may change while reviewing a close',async t=>{
 const s=await fixture(t);await s.actor.open(12,first);const p=answerDemoPoll(demoPolls()[0],[1]);s.transport.event({'@type':'updatePoll',poll:p});assert.equal(s.actor.snapshot().canClose,true);s.transport.handlers.set('getMessage',()=>message(s.transport.calls('stopPoll').length?{...p,is_closed:true}:p));s.transport.handlers.set('stopPoll',()=>({'@type':'ok'}));await s.actor.confirm(s.actor.snapshot().scope);assert.equal(s.actor.snapshot().status,'accepted');
});
test('a stale fresh query cannot beat a live replacement or deletion',async t=>{
 const s=await fixture(t);await s.actor.open(12,first);let held;s.transport.handlers.set('getMessage',q=>{held=q;return null});const work=s.actor.confirm(s.actor.snapshot().scope);await until(()=>held);s.transport.event({'@type':'updateDeleteMessages',chat_id:12,message_ids:[first],is_permanent:true,from_cache:false});s.transport.respond(held,message());await work;assert.equal(s.transport.calls('stopPoll').length,0);assert.equal(s.service.store.listMessages(12).some(m=>m.id===first),false);
});
test('expired and rewound review clocks require refresh before mutation',async t=>{
 const s=await fixture(t);let now=100000;const actor=new PollClosing(s.client,s.service.store,()=>true,()=>now);t.after(()=>actor.stop());for(const delta of [60001,-1]){await actor.open(12,first);now+=delta;await actor.confirm(actor.snapshot().scope);assert.equal(actor.snapshot().canClose,false);assert.equal(s.transport.calls('stopPoll').length,0)}
});
test('ok alone or an unchanged readback cannot claim that a poll ended',async t=>{
 const s=await fixture(t);s.transport.handlers.set('stopPoll',()=>({'@type':'ok'}));await s.actor.open(12,first);await s.actor.confirm(s.actor.snapshot().scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.actor.snapshot().canClose,false);await assert.rejects(s.actor.confirm(s.actor.snapshot().scope));assert.equal(s.transport.calls('stopPoll').length,1);
});
test('unknown and failed close results lock submission without automatic retry',async t=>{
 const s=await fixture(t);for(const response of [{'@type':'unexpected'},{'@type':'error',code:500,message:'unknown dispatch result'}]){s.transport.handlers.set('stopPoll',()=>response);await s.actor.open(12,first);await s.actor.confirm(s.actor.snapshot().scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.actor.snapshot().canClose,false)}assert.equal(s.transport.calls('stopPoll').length,2);
});
test('duplicate confirmation is rejected while the original request is in flight',async t=>{
 const s=await fixture(t);let held;s.transport.handlers.set('stopPoll',q=>{held=q;return null});await s.actor.open(12,first);const scope=s.actor.snapshot().scope,work=s.actor.confirm(scope);await until(()=>held);await assert.rejects(s.actor.confirm(scope));s.transport.release(held);await work;assert.equal(s.actor.snapshot().status,'accepted');assert.equal(s.transport.calls('stopPoll').length,1);
});
test('closing the page during a request suppresses late success and blocks another pending close',async t=>{
 const s=await fixture(t);let held;s.transport.handlers.set('stopPoll',q=>{held=q;return null});await s.actor.open(12,first);const scope=s.actor.snapshot().scope,work=s.actor.confirm(scope);await until(()=>held);s.actor.close(scope);await assert.rejects(s.actor.open(12,first));s.transport.release(held);await work;assert.equal(s.actor.snapshot().chatId,0);assert.equal(s.transport.calls('getMessage').length,2);
});
test('backgrounding before confirmation cancels the close and preserves snapshots',async t=>{
 const s=await fixture(t);await s.actor.open(12,first);const snapshot=s.actor.snapshot(),scope=snapshot.scope;snapshot.poll.options[0].text='Mutated outside';assert.notEqual(s.actor.snapshot().poll.options[0].text,'Mutated outside');s.service.setVisible(false);await assert.rejects(s.actor.confirm(scope));assert.equal(s.actor.snapshot().chatId,0);assert.equal(s.transport.calls('stopPoll').length,0);
});
test('a newer poll update wins over stale closed confirmation readback',async t=>{
 const s=await fixture(t);await s.actor.open(12,first);let reads=0;s.transport.handlers.set('stopPoll',()=>({'@type':'ok'}));s.transport.handlers.set('getMessage',()=>{if(++reads===1)return message();s.transport.event({'@type':'updatePoll',poll:{...demoPolls()[0],question:{'@type':'formattedText',text:'Replaced',entities:[]}}});return message(closed());});await s.actor.confirm(s.actor.snapshot().scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.service.store.listMessages(12).find(m=>m.id===first).poll.question,'Replaced');
});
test('poll close keeps the composer, reply, and another chat draft intact',async t=>{
 const s=await fixture(t);await s.service.openChat(1);s.service.composer.change('Close_other_draft');await s.service.openChat(12);s.service.composer.change('Close_group_draft');s.service.composer.reply(s.service.store.listMessages(12)[0]);const draft=s.service.composer.snapshot();await s.actor.open(12,first);await s.actor.confirm(s.actor.snapshot().scope);assert.equal(s.service.composer.snapshot().text,draft.text);assert.equal(s.service.composer.snapshot().replyId,draft.replyId);await s.service.openChat(1);assert.equal(s.service.composer.snapshot().text,'Close_other_draft');
});
test('an owned quiz can be ended without answering it, using the same closed readback checks',async t=>{
 const s=await fixture(t),quiz={...demoPolls()[2],is_closed:false,vote_restriction_reason:null};s.transport.handlers.set('getMessage',()=>message(s.transport.calls('stopPoll').length?{...quiz,is_closed:true}:quiz));s.transport.handlers.set('stopPoll',()=>({'@type':'ok'}));await s.actor.open(12,first);assert.equal(s.actor.snapshot().canClose,true);await s.actor.confirm(s.actor.snapshot().scope);assert.equal(s.actor.snapshot().status,'accepted');assert.equal(s.actor.snapshot().poll.kind,'quiz');assert.equal(s.transport.calls('setPollAnswer').length,0);
});
test('forwarding another persons poll never grants close permission, including hidden-author copies',async t=>{
 const s=await fixture(t);await s.service.openChat(1);for(const options of [undefined,{hideAuthor:true,removeCaption:false}]){await s.service.actions.forward(12,multi,1,options);const forwarded=s.service.store.listMessages(1).at(-1);assert.equal(s.transport.calls('forwardMessages').at(-1).send_copy,options?.hideAuthor===true);assert.equal(forwarded.outgoing,true);assert.equal((await s.service.actions.inspect(1,forwarded.id)).canClosePoll,false);await s.actor.open(1,forwarded.id);assert.equal(s.actor.snapshot().canClose,false);await assert.rejects(s.client.request('stopPoll',{chat_id:1,message_id:forwarded.id,reply_markup:null}));assert.equal((await s.client.request('getMessage',{chat_id:12,message_id:multi})).content.poll.is_closed,false)}
});
test('a preserved-author forward of the owners poll cannot act as the original management message',async t=>{
 const s=await fixture(t);await s.service.openChat(1);await s.service.actions.forward(12,first,1);const forwarded=s.service.store.listMessages(1).at(-1);assert.equal((await s.service.actions.inspect(1,forwarded.id)).canClosePoll,false);assert.equal((await s.service.actions.inspect(12,first)).canClosePoll,true);await s.actor.open(12,first);await s.actor.confirm(s.actor.snapshot().scope);assert.equal(s.actor.snapshot().status,'accepted');
});
