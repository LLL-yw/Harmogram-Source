import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {pollCreationDraft} from '../entry/src/main/ets/core/PollCreation.ts';
import {createDemoPoll,answerDemoPoll,liveDemoQuiz} from '../entry/src/main/ets/core/DemoPolls.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
const draft=()=>({question:'Which are native tools?',options:['ArkUI','Swing','ArkTS'],anonymous:true,multiple:true,revoting:false,quiz:true,correctIndices:[0,2],explanation:'ArkUI and ArkTS.'});
class Controlled extends DemoTransport {
 requests=[];handlers=new Map();callback;
 start(fn){this.callback=fn;super.start(fn)}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.handlers.has(q['@type'])){const result=this.handlers.get(q['@type'])(q);if(result===null)return;if(result!==undefined){this.respond(q,result);return;}}super.send(payload)}
 respond(q,value){this.callback(JSON.stringify({...value,'@extra':q['@extra']}))}
 event(value){this.callback(JSON.stringify(value))}
 release(q){super.send(JSON.stringify(q))}
 calls(type){return this.requests.filter(q=>q['@type']===type)}
}
async function fixture(t){const transport=new Controlled(),client=new TdClient(transport,1000),service=new TelegramService(client,{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(8);return{transport,client,service,actor:service.pollCreation}}
function fill(actor){const scope=actor.snapshot().scope;actor.quiz(scope,true);actor.question(scope,draft().question);actor.option(scope,0,'ArkUI');actor.option(scope,1,'Swing');actor.add(scope);actor.option(scope,2,'ArkTS');actor.settings(scope,true,true,false);actor.correct(scope,2);actor.correct(scope,0);actor.explanation(scope,draft().explanation);return scope}
async function ready(s){await s.actor.open(8);const scope=fill(s.actor);await s.actor.prepare(scope);assert.equal(s.actor.snapshot().status,'review');return scope}
async function create(s){const scope=await ready(s);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'created');return s.actor.snapshot().messageId}
async function until(check){for(let i=0;i<100;i++){if(check())return;await delay(1)}assert.fail('Pending request missing')}
test('multiple quiz drafts normalize explicit increasing answer arrays and isolate caller data',()=>{
 const source=draft(),value=pollCreationDraft(source,10);assert.deepEqual(value.correctIndices,[0,2]);assert.equal(value.correct,0);value.correctIndices.push(1);assert.deepEqual(source.correctIndices,[0,2]);assert.deepEqual(pollCreationDraft({...draft(),multiple:false,correctIndices:[2]},10).correctIndices,[2]);
});
test('multiple quiz drafts reject empty, repeated, unsorted, unsafe and single-mode plural answers',()=>{
 for(const correctIndices of [[],[0,0],[2,0],[-1],[3],[1.5],[NaN],['1'],null,'0,2'])assert.throws(()=>pollCreationDraft({...draft(),correctIndices},10),/正确选项/);
 assert.throws(()=>pollCreationDraft({...draft(),multiple:false},10),/正确选项/);assert.equal(pollCreationDraft({...draft(),revoting:true},10).revoting,true);
});
test('multi-mode correct-answer controls toggle independently and retain increasing original indices',async t=>{
 const s=await fixture(t);await s.actor.open(8);const scope=fill(s.actor);assert.deepEqual(s.actor.snapshot().correctIndices,[0,2]);s.actor.correct(scope,2);assert.deepEqual(s.actor.snapshot().correctIndices,[0]);s.actor.correct(scope,0);assert.deepEqual(s.actor.snapshot().correctIndices,[]);await assert.rejects(s.actor.prepare(scope),/正确选项/);s.actor.correct(scope,2);s.actor.correct(scope,0);assert.deepEqual(s.actor.snapshot().correctIndices,[0,2]);
});
test('switching plural correct answers to single mode clears them instead of silently choosing an answer',async t=>{
 const s=await fixture(t);await s.actor.open(8);const scope=fill(s.actor);s.actor.settings(scope,true,false,false);assert.deepEqual(s.actor.snapshot().correctIndices,[]);assert.equal(s.actor.snapshot().correct,-1);await assert.rejects(s.actor.prepare(scope),/正确选项/);s.actor.correct(scope,1);s.actor.settings(scope,true,true,false);assert.deepEqual(s.actor.snapshot().correctIndices,[1]);s.actor.settings(scope,true,false,false);assert.deepEqual(s.actor.snapshot().correctIndices,[1]);
});
test('option removal remaps all remaining correct indices and requires a new mark after removing every answer',async t=>{
 const s=await fixture(t);await s.actor.open(8);const scope=fill(s.actor);s.actor.add(scope);s.actor.option(scope,3,'Other');s.actor.remove(scope,1);assert.deepEqual(s.actor.snapshot().options,['ArkUI','ArkTS','Other']);assert.deepEqual(s.actor.snapshot().correctIndices,[0,1]);s.actor.add(scope);s.actor.option(scope,3,'Last');s.actor.remove(scope,1);s.actor.remove(scope,0);assert.deepEqual(s.actor.snapshot().correctIndices,[]);await assert.rejects(s.actor.prepare(scope),/正确选项/);
});
test('creation sends a frozen increasing vector with multiple answers and no revoting',async t=>{
 const s=await fixture(t),scope=await ready(s),snapshot=s.actor.snapshot();snapshot.correctIndices.reverse();snapshot.correctIndices.push(1);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'created');const c=s.transport.calls('sendMessage')[0].input_message_content;assert.deepEqual(c.type.correct_option_ids,[0,2]);assert.equal(c.allows_multiple_answers,true);assert.equal(c.allows_revoting,false);assert.equal(c.type.explanation.text,draft().explanation);
});
test('a generated multiple quiz hides every correct answer until results become visible',async t=>{
 const s=await fixture(t),id=await create(s),poll=s.service.store.listMessages(8).find(m=>m.id===id).poll;assert.equal(poll.multiple,true);assert.equal(poll.resultsVisible,false);assert.equal(poll.options.some(o=>o.correct),false);assert.equal(poll.explanation,'');assert.equal(poll.options.some(o=>o.percentage!==undefined),false);
});
test('multiple quiz voting roundtrips both indices and preserves participant counts independently from selection totals',async t=>{
 const s=await fixture(t),id=await create(s),actor=s.service.pollVoting;await actor.open(8,id);const scope=actor.snapshot().scope;assert.equal(actor.snapshot().canSubmit,true);actor.select(scope,2);actor.select(scope,0);assert.deepEqual(actor.snapshot().selected,[0,2]);await actor.confirm(scope);assert.equal(actor.snapshot().status,'accepted');assert.deepEqual(s.transport.calls('setPollAnswer')[0].option_ids,[0,2]);const poll=actor.snapshot().poll;assert.equal(poll.totalVoters,1);assert.deepEqual(poll.options.map(o=>o.percentage),[100,0,100]);assert.deepEqual(poll.options.filter(o=>o.correct).map(o=>o.index),[0,2]);assert.equal(poll.explanation,draft().explanation);
});
test('a partial multi-quiz answer records only the actual choice while retaining all server-returned correct markers',async t=>{
 const s=await fixture(t),id=await create(s),actor=s.service.pollVoting;await actor.open(8,id);const scope=actor.snapshot().scope;actor.select(scope,0);await actor.confirm(scope);const poll=actor.snapshot().poll;assert.equal(actor.snapshot().status,'accepted');assert.deepEqual(poll.options.filter(o=>o.chosen).map(o=>o.index),[0]);assert.deepEqual(poll.options.filter(o=>o.correct).map(o=>o.index),[0,2]);assert.equal(poll.totalVoters,1);
});
test('a submitted multiple quiz cannot be changed or retracted after refresh',async t=>{
 const s=await fixture(t),id=await create(s),actor=s.service.pollVoting;await actor.open(8,id);let scope=actor.snapshot().scope;actor.select(scope,0);actor.select(scope,2);await actor.confirm(scope);assert.throws(()=>actor.retract(scope));await actor.refresh(scope);scope=actor.snapshot().scope;assert.equal(actor.snapshot().canSubmit,false);assert.throws(()=>actor.select(scope,1));assert.equal(s.transport.calls('setPollAnswer').length,1);
});
test('a changed multiple/single authority flag invalidates both pending choices before dispatch',async t=>{
 const s=await fixture(t),id=await create(s),actor=s.service.pollVoting,content=s.transport.calls('sendMessage')[0].input_message_content;await actor.open(8,id);const scope=actor.snapshot().scope;actor.select(scope,0);actor.select(scope,2);const poll=createDemoPoll(content,actor.snapshot().poll.id);poll.allows_multiple_answers=false;s.transport.handlers.set('getMessage',()=>({'@type':'message',id,chat_id:8,is_outgoing:true,content:{'@type':'messagePoll',poll}}));await actor.confirm(scope);assert.equal(actor.snapshot().stale,true);assert.equal(s.transport.calls('setPollAnswer').length,0);
});
test('a contradictory returned nonempty correct-answer vector stays uncertain without retries',async t=>{
 const s=await fixture(t),scope=await ready(s);s.transport.handlers.set('sendMessage',q=>{const poll=createDemoPoll(q.input_message_content,'8000000099');poll.type.correct_option_ids=[0];return {'@type':'message',id:1200000000,chat_id:8,is_outgoing:true,content:{'@type':'messagePoll',poll}}});await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');await assert.rejects(s.actor.confirm(scope));assert.equal(s.transport.calls('sendMessage').length,1);
});
test('multiple quiz confirmation does not accept a partial or pending own-choice readback',async t=>{
 for(const pending of [false,true]){const s=await fixture(t),id=await create(s),actor=s.service.pollVoting;let poll=createDemoPoll(s.transport.calls('sendMessage')[0].input_message_content,'8000000001');s.transport.handlers.set('getMessage',()=>({'@type':'message',id,chat_id:8,is_outgoing:true,content:{'@type':'messagePoll',poll}}));s.transport.handlers.set('setPollAnswer',()=>{poll=answerDemoPoll(poll,pending?[0,2]:[0]);if(pending)poll.options[2].is_being_chosen=true;return {'@type':'ok'}});await actor.open(8,id);const scope=actor.snapshot().scope;actor.select(scope,0);actor.select(scope,2);await actor.confirm(scope);assert.equal(actor.snapshot().status,'unconfirmed');await assert.rejects(actor.confirm(scope));assert.equal(s.transport.calls('setPollAnswer').length,1);}
});
test('a live closing update during a multiple quiz confirmation check prevents both answers from being sent',async t=>{
 const s=await fixture(t),id=await create(s),actor=s.service.pollVoting;await actor.open(8,id);const scope=actor.snapshot().scope;actor.select(scope,0);actor.select(scope,2);let pending;s.transport.handlers.set('getMessage',q=>{pending=q;return null});const work=actor.confirm(scope);await until(()=>pending);const poll=createDemoPoll(s.transport.calls('sendMessage')[0].input_message_content,actor.snapshot().poll.id);poll.is_closed=true;s.transport.event({'@type':'updatePoll',poll});s.transport.respond(pending,{'@type':'message',id,chat_id:8,is_outgoing:true,content:{'@type':'messagePoll',poll}});await work;assert.equal(s.transport.calls('setPollAnswer').length,0);
});
test('display order never becomes the submitted original-index answer vector for a multiple quiz',async t=>{
 const s=await fixture(t);let poll=liveDemoQuiz();poll.allows_multiple_answers=true;poll.option_order=[2,0,1];poll.type.correct_option_ids=[0,2];const id=419430400;s.transport.handlers.set('getMessage',()=>({'@type':'message',id,chat_id:12,is_outgoing:false,content:{'@type':'messagePoll',poll}}));s.transport.handlers.set('setPollAnswer',q=>{poll=answerDemoPoll(poll,q.option_ids);return {'@type':'ok'}});const actor=s.service.pollVoting;await actor.open(12,id);const scope=actor.snapshot().scope;assert.deepEqual(actor.snapshot().poll.order,[2,0,1]);actor.select(scope,2);actor.select(scope,0);await actor.confirm(scope);assert.equal(actor.snapshot().status,'accepted');assert.deepEqual(s.transport.calls('setPollAnswer')[0].option_ids,[0,2]);
});
test('multiple quiz creation and voting preserve two composer drafts and the original reply',async t=>{
 const s=await fixture(t);s.service.composer.change('Keep multi draft');s.service.composer.reply(s.service.store.listMessages(8)[0]);const reply=s.service.composer.snapshot().replyId;await s.service.openChat(4);s.service.composer.change('Other multi draft');await s.service.openChat(8);const id=await create(s),actor=s.service.pollVoting;await actor.open(8,id);const scope=actor.snapshot().scope;actor.select(scope,0);actor.select(scope,2);await actor.confirm(scope);assert.equal(s.service.composer.snapshot().text,'Keep multi draft');assert.equal(s.service.composer.snapshot().replyId,reply);await s.service.openChat(4);assert.equal(s.service.composer.snapshot().text,'Other multi draft');
});
