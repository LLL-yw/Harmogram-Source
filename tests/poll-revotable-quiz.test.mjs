import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {pollCreationDraft} from '../entry/src/main/ets/core/PollCreation.ts';
import {decodePoll,pollCanPrepare} from '../entry/src/main/ets/core/PollModels.ts';
import {liveDemoQuiz,answerDemoPoll,createDemoPoll} from '../entry/src/main/ets/core/DemoPolls.ts';
class Controlled extends DemoTransport {
 requests=[];handlers=new Map();callback;
 start(fn){this.callback=fn;super.start(fn)}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.handlers.has(q['@type'])){const r=this.handlers.get(q['@type'])(q);if(r===null)return;if(r!==undefined){this.respond(q,r);return}}super.send(payload)}
 respond(q,value){this.callback(JSON.stringify({...value,'@extra':q['@extra']}))}
 event(value){this.callback(JSON.stringify(value))}
 calls(type){return this.requests.filter(q=>q['@type']===type)}
}
async function fixture(t){const transport=new Controlled(),client=new TdClient(transport,1200),service=new TelegramService(client,{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(8);return {transport,client,service,create:service.pollCreation,vote:service.pollVoting}}
async function create(s,multiple=true,revoting=true){await s.create.open(8);const scope=s.create.snapshot().scope;s.create.quiz(scope,true);assert.equal(s.create.snapshot().revoting,false);s.create.question(scope,'Revotable_quiz');s.create.option(scope,0,'ArkUI');s.create.option(scope,1,'Swing');s.create.add(scope);s.create.option(scope,2,'ArkTS');s.create.settings(scope,true,multiple,revoting);s.create.correct(scope,0);if(multiple)s.create.correct(scope,2);s.create.explanation(scope,'Returned explanation');await s.create.prepare(scope);await s.create.confirm(scope);assert.equal(s.create.snapshot().status,'created');return s.create.snapshot().messageId}
async function vote(s,id,selected){await s.vote.open(8,id);const scope=s.vote.snapshot().scope;const old=s.vote.snapshot().selected;for(const index of old.filter(index=>!selected.includes(index)))s.vote.select(scope,index);for(const index of selected.filter(index=>!old.includes(index)))s.vote.select(scope,index);await s.vote.confirm(scope);return s.vote.snapshot()}
async function until(check){for(let i=0;i<150;i++){if(check())return;await delay(1)}assert.fail('Request was not dispatched')}

test('revotable quiz creation keeps strict answer vectors and explicit boolean settings',()=>{
 const draft={question:'Which?',options:['A','B'],anonymous:true,multiple:false,revoting:true,quiz:true,correctIndices:[1],explanation:''};assert.equal(pollCreationDraft(draft,10).revoting,true);for(const revoting of [undefined,null,0,'true'])assert.throws(()=>pollCreationDraft({...draft,revoting},10));assert.throws(()=>pollCreationDraft({...draft,correctIndices:[0,1]},10));
});
test('quiz mode defaults remain immutable until explicit author opt-in and toggling preserves answers',async t=>{
 const s=await fixture(t);await s.create.open(8);const scope=s.create.snapshot().scope;s.create.quiz(scope,true);assert.equal(s.create.snapshot().revoting,false);s.create.correct(scope,1);s.create.explanation(scope,'Keep me');s.create.settings(scope,true,false,true);assert.deepEqual(s.create.snapshot().correctIndices,[1]);assert.equal(s.create.snapshot().explanation,'Keep me');s.create.settings(scope,true,false,false);assert.equal(s.create.snapshot().revoting,false);assert.deepEqual(s.create.snapshot().correctIndices,[1]);
});
test('single and multiple quiz creation send the explicit revoting flag without weakening normal defaults',async t=>{
 const s=await fixture(t);for(const multiple of [false,true]){await create(s,multiple);const q=s.transport.calls('sendMessage').at(-1).input_message_content;assert.equal(q.allows_revoting,true);assert.equal(q.allows_multiple_answers,multiple);assert.deepEqual(q.type.correct_option_ids,multiple?[0,2]:[0])}await create(s,false,false);assert.equal(s.transport.calls('sendMessage').at(-1).input_message_content.allows_revoting,false);
});
test('a revotable single quiz can change its choice with one participant and exact actual readback',async t=>{
 const s=await fixture(t),id=await create(s,false);let result=await vote(s,id,[1]);assert.equal(result.status,'accepted');result=await vote(s,id,[0]);assert.equal(result.status,'accepted');assert.deepEqual(result.selected,[0]);assert.equal(result.poll.totalVoters,1);assert.equal(result.poll.options[1].voters,0);assert.equal(result.poll.options[0].voters,1);assert.deepEqual(s.transport.calls('setPollAnswer').map(q=>q.option_ids),[[1],[0]]);
});
test('a revotable multiple quiz preserves per-option percentages without inflating distinct participants',async t=>{
 const s=await fixture(t),id=await create(s);let result=await vote(s,id,[0,2]);assert.equal(result.poll.totalVoters,1);assert.equal(result.poll.options[0].percentage,100);assert.equal(result.poll.options[2].percentage,100);result=await vote(s,id,[2]);assert.equal(result.status,'accepted');assert.deepEqual(result.selected,[2]);assert.equal(result.poll.totalVoters,1);assert.equal(result.poll.options[0].voters,0);assert.equal(result.poll.options[2].voters,1);
});
test('explicit withdrawal readback clears all own choices and hides returned result/answer metadata',async t=>{
 const s=await fixture(t),id=await create(s);await vote(s,id,[0,2]);await s.vote.open(8,id);const scope=s.vote.snapshot().scope;s.vote.retract(scope);assert.equal(s.transport.calls('setPollAnswer').length,1);assert.deepEqual(s.vote.snapshot().selected,[]);await s.vote.confirm(scope);const result=s.vote.snapshot();assert.equal(result.status,'accepted');assert.deepEqual(result.selected,[]);assert.equal(result.poll.resultsVisible,false);assert.equal(result.poll.explanation,'');assert.equal(result.poll.options.some(o=>o.correct||o.percentage!==undefined||o.voters!==undefined),false);assert.deepEqual(s.transport.calls('setPollAnswer').at(-1).option_ids,[]);
});
test('a withdrawn revotable quiz can be answered again only after an explicit fresh page operation',async t=>{
 const s=await fixture(t),id=await create(s);await vote(s,id,[0]);await s.vote.open(8,id);let scope=s.vote.snapshot().scope;s.vote.retract(scope);await s.vote.confirm(scope);assert.throws(()=>s.vote.select(scope,2));await s.vote.refresh(scope);scope=s.vote.snapshot().scope;assert.equal(s.vote.snapshot().canSubmit,true);s.vote.select(scope,2);await s.vote.confirm(scope);assert.deepEqual(s.vote.snapshot().selected,[2]);assert.equal(s.vote.snapshot().poll.totalVoters,1);
});
test('local cancellation of a new choice or withdrawal sends no request',async t=>{
 const s=await fixture(t),id=await create(s);await vote(s,id,[0]);for(const retract of [false,true]){await s.vote.open(8,id);const scope=s.vote.snapshot().scope;if(retract)s.vote.retract(scope);else s.vote.select(scope,2);s.vote.close(scope)}assert.equal(s.transport.calls('setPollAnswer').length,1);await s.vote.open(8,id);assert.deepEqual(s.vote.snapshot().selected,[0]);
});
test('unchanged revotable quiz choices are not submitted again',async t=>{
 const s=await fixture(t),id=await create(s,false);await vote(s,id,[0]);await s.vote.open(8,id);await s.vote.confirm(s.vote.snapshot().scope);assert.equal(s.transport.calls('setPollAnswer').length,1);assert.match(s.vote.snapshot().error,/未变化/);
});
test('immutable quiz still rejects changing and withdrawing an accepted answer',async t=>{
 const s=await fixture(t),id=await create(s,true,false);await vote(s,id,[0,2]);await s.vote.open(8,id);assert.equal(s.vote.snapshot().canSubmit,false);assert.throws(()=>s.vote.retract(s.vote.snapshot().scope));assert.throws(()=>s.vote.select(s.vote.snapshot().scope,1));assert.equal(s.transport.calls('setPollAnswer').length,1);
});
test('unknown revoting or multiple flags never become a writable quiz from the new capability',()=>{
 const raw=liveDemoQuiz();for(const change of [{allows_revoting:undefined},{allows_multiple_answers:undefined},{is_closed:undefined}]){const p=decodePoll({...raw,...change});assert.equal(pollCanPrepare(p),false)}assert.equal(pollCanPrepare(decodePoll({...raw,allows_revoting:true})),true);
});
test('a fresh revoting withdrawal permission change prevents dispatch instead of reinterpreting the plan',async t=>{
 const s=await fixture(t),id=await create(s);await vote(s,id,[0]);await s.vote.open(8,id);const scope=s.vote.snapshot().scope;s.vote.retract(scope);const same=answerDemoPoll(createDemoPoll(s.transport.calls('sendMessage')[0].input_message_content,s.vote.snapshot().poll.id),[0]);s.transport.handlers.set('getMessage',()=>({'@type':'message',chat_id:8,id,is_outgoing:true,sending_state:null,content:{'@type':'messagePoll',poll:{...same,allows_revoting:false}}}));await s.vote.confirm(scope);assert.equal(s.transport.calls('setPollAnswer').length,1);assert.equal(s.vote.snapshot().canSubmit,false);
});
test('a bare ok without an actual changed quiz readback remains unconfirmed and never retries',async t=>{
 const s=await fixture(t),id=await create(s);await s.vote.open(8,id);const scope=s.vote.snapshot().scope;s.vote.select(scope,0);s.transport.handlers.set('setPollAnswer',()=>({'@type':'ok'}));await s.vote.confirm(scope);assert.equal(s.vote.snapshot().status,'unconfirmed');await assert.rejects(s.vote.confirm(scope));assert.equal(s.transport.calls('setPollAnswer').length,1);
});
test('a pending or partial changed choice cannot confirm the whole selected vector',async t=>{
 for(const pending of [false,true]){
  const s=await fixture(t),id=await create(s);let held;s.transport.handlers.set('setPollAnswer',q=>{held=q;return null});await s.vote.open(8,id);const scope=s.vote.snapshot().scope,raw=createDemoPoll(s.transport.calls('sendMessage')[0].input_message_content,s.vote.snapshot().poll.id);s.vote.select(scope,0);s.vote.select(scope,2);const work=s.vote.confirm(scope);await until(()=>held);
  const readback=answerDemoPoll(raw,pending?[0,2]:[0]);if(pending)readback.options[2].is_being_chosen=true;
  s.transport.handlers.set('getMessage',()=>({'@type':'message',chat_id:8,id,is_outgoing:true,sending_state:null,content:{'@type':'messagePoll',poll:readback}}));s.transport.respond(held,{'@type':'ok'});await work;assert.equal(s.vote.snapshot().status,'unconfirmed');assert.equal(s.transport.calls('setPollAnswer').length,1);
 }
});
test('background after revotable quiz dispatch suppresses late success and never restores selection UI',async t=>{
 const s=await fixture(t),id=await create(s);let held;s.transport.handlers.set('setPollAnswer',q=>{held=q;return null});await s.vote.open(8,id);const scope=s.vote.snapshot().scope;s.vote.select(scope,2);const work=s.vote.confirm(scope);await until(()=>held);s.service.setVisible(false);s.transport.respond(held,{'@type':'ok'});await work;assert.equal(s.vote.snapshot().chatId,0);assert.equal(s.transport.calls('setPollAnswer').length,1);
});
test('the synthetic protocol only changes hidden results after an actual explicitly chosen vector',()=>{
 const raw={...liveDemoQuiz(),allows_revoting:true},first=answerDemoPoll(raw,[0]),second=answerDemoPoll(first,[1]),empty=answerDemoPoll(second,[]);assert.equal(first.total_voter_count,11);assert.equal(second.total_voter_count,11);assert.equal(empty.total_voter_count,10);assert.equal(empty.can_see_results,false);assert.equal(decodePoll(empty).explanation,'');assert.equal(answerDemoPoll({...raw,allows_revoting:false},[]),undefined);
});
test('normal chat drafts and reply stay isolated through changing and withdrawing quiz answers',async t=>{
 const s=await fixture(t);await s.service.openChat(1);s.service.composer.change('Revote_other');await s.service.openChat(8);s.service.composer.change('Revote_source');s.service.composer.reply(s.service.store.listMessages(8)[0]);const before=s.service.composer.snapshot(),id=await create(s);await vote(s,id,[0,2]);await vote(s,id,[1]);await s.vote.open(8,id);const scope=s.vote.snapshot().scope;s.vote.retract(scope);await s.vote.confirm(scope);assert.equal(s.service.composer.snapshot().text,before.text);assert.equal(s.service.composer.snapshot().replyId,before.replyId);await s.service.openChat(1);assert.equal(s.service.composer.snapshot().text,'Revote_other');
});
