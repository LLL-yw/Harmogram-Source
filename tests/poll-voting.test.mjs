import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {demoPolls,answerDemoPoll} from '../entry/src/main/ets/core/DemoPolls.ts';
import {PollVoting,pollVoteSignature} from '../entry/src/main/ets/core/PollVoting.ts';
import {PollCache,decodePoll} from '../entry/src/main/ets/core/PollModels.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
const first=104857600,multi=209715200,quiz=314572800;
const message=(poll=demoPolls()[0],id=first)=>({'@type':'message',chat_id:12,id,date:1791000000,is_outgoing:false,sending_state:null,scheduling_state:null,content:{'@type':'messagePoll',poll}});
class Controlled extends DemoTransport {
 requests=[];handlers=new Map();callback;
 start(fn){this.callback=fn;super.start(fn)}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.handlers.has(q['@type'])){const result=this.handlers.get(q['@type'])(q);if(result===null)return;if(result!==undefined){this.respond(q,result);return;}}super.send(payload)}
 respond(q,value){this.callback(JSON.stringify({...value,'@extra':q['@extra']}))}
 event(value){this.callback(JSON.stringify(value))}
 release(q){super.send(JSON.stringify(q))}
 calls(type){return this.requests.filter(q=>q['@type']===type)}
}
async function fixture(t){const transport=new Controlled(),client=new TdClient(transport,1000),service=new TelegramService(client,{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(12);return{transport,client,service,actor:service.pollVoting};}
async function until(test){for(let i=0;i<100;i++){if(test())return;await delay(1)}assert.fail('Expected pending request was not dispatched')}
test('opening and changing local radio selection do not send votes or modify the source draft',async t=>{
 const s=await fixture(t);s.service.composer.change('Poll_draft');await s.actor.open(12,first);s.actor.select(s.actor.snapshot().scope,1);assert.deepEqual(s.actor.snapshot().selected,[1]);assert.equal(s.transport.calls('setPollAnswer').length,0);assert.equal(s.service.store.listMessages(12).find(m=>m.id===first).poll.options.some(o=>o.chosen),false);assert.equal(s.service.composer.snapshot().text,'Poll_draft');
});
test('single vote uses exact message and 0-based option and succeeds only after actual readback',async t=>{
 const s=await fixture(t);await s.actor.open(12,first);const scope=s.actor.snapshot().scope;s.actor.select(scope,1);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'accepted');assert.deepEqual(s.transport.calls('setPollAnswer').map(q=>[q.chat_id,q.message_id,q.option_ids]),[[12,first,[1]]]);assert.deepEqual(s.service.store.listMessages(12).find(m=>m.id===first).poll.options.filter(o=>o.chosen).map(o=>o.index),[1]);assert.equal(s.transport.calls('getMessage').filter(q=>q.message_id===first).length,3);
});
test('multi-choice draft and explicit withdrawal preserve sorted option indices and participant accounting',async t=>{
 const s=await fixture(t);await s.actor.open(12,multi);let scope=s.actor.snapshot().scope;s.actor.select(scope,1);s.actor.select(scope,0);assert.deepEqual(s.actor.snapshot().selected,[1,2]);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'accepted');assert.equal(s.actor.snapshot().poll.totalVoters,6);await s.actor.refresh(scope);scope=s.actor.snapshot().scope;s.actor.retract(scope);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'accepted');assert.deepEqual(s.transport.calls('setPollAnswer').map(q=>q.option_ids),[[1,2],[]]);assert.equal(s.actor.snapshot().poll.totalVoters,5);assert.equal(s.actor.snapshot().poll.resultsVisible,false);
});
test('unchanged selection has no RPC and an empty non-voted draft is not treated as withdrawal',async t=>{
 const s=await fixture(t);await s.actor.open(12,first);await s.actor.confirm(s.actor.snapshot().scope);assert.equal(s.transport.calls('setPollAnswer').length,0);assert.match(s.actor.snapshot().error,/选择未变化/);
});
test('quiz, closed, restricted, unknown capability, media and ambiguous option IDs are read-only',async t=>{
 const s=await fixture(t);for(const raw of [demoPolls()[2],{...demoPolls()[0],is_closed:true},{...demoPolls()[0],vote_restriction_reason:{'@type':'pollVoteRestrictionReasonOther'}},{...demoPolls()[0],allows_revoting:undefined},{...demoPolls()[0],members_only:true},{...demoPolls()[0],country_codes:['CN']}]){s.transport.handlers.set('getMessage',()=>message(raw));await s.actor.open(12,first);assert.equal(s.actor.snapshot().canSubmit,false);}for(const mutation of [p=>p.options[0].media={'@type':'pollMediaPhoto'},p=>p.options[0].id=p.options[1].id,p=>p.options[0].is_being_chosen=true]){const p=demoPolls()[0];mutation(p);s.transport.handlers.set('getMessage',()=>message(p));await s.actor.open(12,first);assert.equal(s.actor.snapshot().canSubmit,false);}assert.equal(s.transport.calls('setPollAnswer').length,0);
});
test('fresh question/option/order changes require another explicit review and never dispatch',async t=>{
 const s=await fixture(t);for(const mutate of [p=>p.question.text='Changed question',p=>p.options[0].text.text='Changed option',p=>p.option_order=[2,1,0]]){s.transport.handlers.delete('getMessage');await s.actor.open(12,first);const scope=s.actor.snapshot().scope;s.actor.select(scope,0);const p=demoPolls()[0];mutate(p);s.transport.handlers.set('getMessage',()=>message(p));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().stale,true);assert.equal(s.actor.snapshot().canSubmit,false);}assert.equal(s.transport.calls('setPollAnswer').length,0);
});
test('own vote changed on another device is not silently overwritten',async t=>{
 const s=await fixture(t);await s.actor.open(12,first);const scope=s.actor.snapshot().scope;s.actor.select(scope,0);s.transport.handlers.set('getMessage',()=>message(answerDemoPoll(demoPolls()[0],[2])));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().stale,true);assert.deepEqual(s.actor.snapshot().selected,[2]);assert.equal(s.transport.calls('setPollAnswer').length,0);
});
test('vote totals changing on other devices do not invalidate the confirmation scope',async t=>{
 const s=await fixture(t);await s.actor.open(12,first);const scope=s.actor.snapshot().scope;s.actor.select(scope,0);const p=demoPolls()[0];p.total_voter_count=20;s.transport.event({'@type':'updatePoll',poll:p});assert.equal(s.actor.snapshot().stale,false);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'accepted');assert.equal(s.transport.calls('setPollAnswer').length,1);
});
test('a fresh-looking stale RPC cannot defeat a live authority change during preflight',async t=>{
 const s=await fixture(t);await s.actor.open(12,first);const scope=s.actor.snapshot().scope;s.actor.select(scope,0);let pending;s.transport.handlers.set('getMessage',q=>{pending=q;return null});const work=s.actor.confirm(scope);await until(()=>pending);s.transport.event({'@type':'updatePoll',poll:{...demoPolls()[0],is_closed:true}});s.transport.respond(pending,message());await work;assert.equal(s.actor.snapshot().stale,true);assert.equal(s.transport.calls('setPollAnswer').length,0);
});
test('double confirmation is single-flight and changing snapshots cannot widen the captured option list',async t=>{
 const s=await fixture(t);await s.actor.open(12,first);const scope=s.actor.snapshot().scope;s.actor.select(scope,0);let pending;s.transport.handlers.set('setPollAnswer',q=>{pending=q;return null});const work=s.actor.confirm(scope);await until(()=>pending);const snapshot=s.actor.snapshot();snapshot.selected.push(2);snapshot.poll.options[0].text='changed';await assert.rejects(s.actor.confirm(scope),/刷新/);await assert.rejects(s.actor.open(12,multi),/正在检查/);assert.deepEqual(pending.option_ids,[0]);s.transport.release(pending);await work;assert.equal(s.actor.snapshot().status,'accepted');assert.equal(s.transport.calls('setPollAnswer').length,1);
});
test('an ok response with unchanged readback is unconfirmed, locked, and never automatically retried',async t=>{
 const s=await fixture(t);await s.actor.open(12,first);const scope=s.actor.snapshot().scope;s.actor.select(scope,0);s.transport.handlers.set('setPollAnswer',()=>({'@type':'ok'}));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.actor.snapshot().canSubmit,false);await assert.rejects(s.actor.confirm(scope),/刷新/);assert.equal(s.transport.calls('setPollAnswer').length,1);await s.actor.refresh(scope);assert.equal(s.actor.snapshot().status,'ready');assert.deepEqual(s.actor.snapshot().selected,[]);
});
test('post-dispatch error is kept uncertain and does not fabricate an accepted choice',async t=>{
 const s=await fixture(t);await s.actor.open(12,first);const scope=s.actor.snapshot().scope;s.actor.select(scope,0);s.transport.handlers.set('setPollAnswer',()=>({'@type':'error',code:500,message:'failure'}));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.service.store.listMessages(12).find(m=>m.id===first).poll.options[0].chosen,false);
});
test('background and immediate resume during preflight cannot send a late vote',async t=>{
 const s=await fixture(t);await s.actor.open(12,first);const scope=s.actor.snapshot().scope;s.actor.select(scope,0);let pending;s.transport.handlers.set('getMessage',q=>{pending=q;return null});const work=s.actor.confirm(scope);await until(()=>pending);s.service.setVisible(false);s.service.setVisible(true);s.transport.respond(pending,message());await work;assert.equal(s.actor.snapshot().chatId,0);assert.equal(s.transport.calls('setPollAnswer').length,0);
});
test('closing during dispatch suppresses late UI success and prevents another pending vote',async t=>{
 const s=await fixture(t);await s.actor.open(12,first);const scope=s.actor.snapshot().scope;s.actor.select(scope,0);let pending;s.transport.handlers.set('setPollAnswer',q=>{pending=q;return null});const work=s.actor.confirm(scope);await until(()=>pending);s.actor.close(scope);await assert.rejects(s.actor.open(12,multi),/正在检查/);s.transport.release(pending);await work;assert.equal(s.actor.snapshot().chatId,0);assert.equal(s.actor.snapshot().status,'idle');assert.equal(s.transport.calls('setPollAnswer').length,1);
});
test('deleted message during preflight cannot be revived by a stale getMessage response',async t=>{
 const s=await fixture(t);await s.actor.open(12,first);const scope=s.actor.snapshot().scope;s.actor.select(scope,0);let pending;s.transport.handlers.set('getMessage',q=>{pending=q;return null});const work=s.actor.confirm(scope);await until(()=>pending);s.transport.event({'@type':'updateDeleteMessages',chat_id:12,message_ids:[first],is_permanent:true});s.transport.respond(pending,message());await work;assert.equal(s.transport.calls('setPollAnswer').length,0);assert.equal(s.service.store.isDeleted(12,first),true);
});
test('a changed chat identity, secret chat, scheduled or pending message is never dispatched',async t=>{
 const s=await fixture(t);for(const raw of [{...message(),chat_id:13},{...message(),sending_state:{'@type':'messageSendingStatePending'}},{...message(),scheduling_state:{'@type':'messageSchedulingStateSendAtDate'}}]){s.transport.handlers.set('getMessage',()=>raw);await s.actor.open(12,first);assert.equal(s.actor.snapshot().canSubmit,false);}s.transport.handlers.delete('getMessage');s.transport.handlers.set('getChat',()=>({'@type':'chat',id:12,type:{'@type':'chatTypeSecret'}}));await s.actor.open(12,first);assert.equal(s.actor.snapshot().canSubmit,false);assert.equal(s.transport.calls('setPollAnswer').length,0);
});
test('expired/rewound confirmation time forces refresh before any write',async t=>{
 const s=await fixture(t);let now=1791000000000;const actor=new PollVoting(s.client,s.service.store,()=>true,()=>now);t.after(()=>actor.stop());for(const delta of [60001,-1]){now=1791000000000;await actor.open(12,first);const scope=actor.snapshot().scope;actor.select(scope,0);now+=delta;await actor.confirm(scope);assert.equal(actor.snapshot().stale,true);}assert.equal(s.transport.calls('setPollAnswer').length,0);
});
test('invalid targets/option indices are rejected without widening state or sending writes',async t=>{
 const s=await fixture(t);for(const [chat,id]of [[0,first],[12,-1],[NaN,first]])await assert.rejects(s.actor.open(chat,id),/不能打开/);await s.actor.open(12,first);const scope=s.actor.snapshot().scope;for(const index of [-1,3,NaN,0.5])assert.throws(()=>s.actor.select(scope,index),/不能选择/);assert.deepEqual(s.actor.snapshot().selected,[]);assert.equal(s.transport.calls('setPollAnswer').length,0);
});
test('non-revotable regular poll allows its first answer but becomes read-only afterward',async t=>{
 const s=await fixture(t);let p={...demoPolls()[0],allows_revoting:false};s.transport.handlers.set('getMessage',()=>message(p));s.transport.handlers.set('setPollAnswer',q=>{p=answerDemoPoll(p,q.option_ids);return{'@type':'ok'}});await s.actor.open(12,first);let scope=s.actor.snapshot().scope;s.actor.select(scope,0);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'accepted');await s.actor.refresh(scope);assert.equal(s.actor.snapshot().canSubmit,false);assert.match(s.actor.snapshot().error,/不允许再次修改/);
});
test('confirmation overlay respects newer target updates, unrelated updates, clear and eviction fences',()=>{
 const c=new PollCache(),p=demoPolls()[0];let version=c.version(p.id);c.receive({...p,id:'2'});assert.equal(c.confirm({...p,is_closed:true},version).closed,true);version=c.version(p.id);c.receive({...p,is_closed:false});assert.equal(c.confirm({...p,is_closed:true},version).closed,false);version=c.version(p.id);c.clear();assert.equal(c.confirm(p,version),undefined);const initial=c.version(p.id);for(let i=1;i<=501;i++)c.receive({...p,id:String(i)});assert.equal(c.confirm(p,initial),undefined);
});
test('successful voting keeps the composer text, reply and unrelated draft intact',async t=>{
 const s=await fixture(t);await s.service.openChat(1);s.service.composer.change('Unrelated_poll_draft');await s.service.openChat(12);s.service.composer.change('Group_poll_draft');s.service.composer.reply(s.service.store.listMessages(12)[0]);const draft=s.service.composer.snapshot();await s.actor.open(12,first);let scope=s.actor.snapshot().scope;s.actor.select(scope,1);await s.actor.confirm(scope);assert.equal(s.service.composer.snapshot().text,draft.text);assert.equal(s.service.composer.snapshot().replyId,draft.replyId);assert.deepEqual(s.service.composer.snapshot().entities,draft.entities);await s.service.openChat(1);assert.equal(s.service.composer.snapshot().text,'Unrelated_poll_draft');
});
test('readback with changed question cannot claim the originally confirmed choice was accepted',async t=>{
 const s=await fixture(t);let p=demoPolls()[0];s.transport.handlers.set('getMessage',()=>message(p));s.transport.handlers.set('setPollAnswer',q=>{p=answerDemoPoll(p,q.option_ids);p.question.text='Changed after dispatch';return{'@type':'ok'}});await s.actor.open(12,first);const scope=s.actor.snapshot().scope;s.actor.select(scope,0);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.transport.calls('setPollAnswer').length,1);
});
test('a newer real poll update wins over an older successful-looking confirmation readback',async t=>{
 const s=await fixture(t);await s.actor.open(12,first);const scope=s.actor.snapshot().scope;s.actor.select(scope,0);let reads=0;s.transport.handlers.set('setPollAnswer',()=>({'@type':'ok'}));s.transport.handlers.set('getMessage',()=>{if(++reads===1)return message();s.transport.event({'@type':'updatePoll',poll:answerDemoPoll(demoPolls()[0],[2])});return message(answerDemoPoll(demoPolls()[0],[0]));});await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.deepEqual(s.service.store.listMessages(12).find(m=>m.id===first).poll.options.filter(o=>o.chosen).map(o=>o.index),[2]);
});
