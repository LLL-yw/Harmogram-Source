import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {liveDemoQuiz,answerDemoPoll,demoPolls} from '../entry/src/main/ets/core/DemoPolls.ts';
import {decodePoll,pollCanPrepare} from '../entry/src/main/ets/core/PollModels.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
const id=419430400;
const message=(poll=liveDemoQuiz(),change={})=>({'@type':'message',chat_id:12,id,date:1791000000,is_outgoing:false,sending_state:null,scheduling_state:null,content:{'@type':'messagePoll',poll},...change});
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
async function until(check){for(let i=0;i<100;i++){if(check())return;await delay(1)}assert.fail('Expected request was not dispatched')}
test('card preparation includes unanswered immutable single/multiple quizzes and supported regular polls',()=>{
 const p=decodePoll(liveDemoQuiz());assert.equal(pollCanPrepare(p),true);assert.equal(pollCanPrepare({...p,multiple:true}),true);for(const changed of [{multiple:undefined},{revoting:undefined},{closed:true},{flagsKnown:false},{orderKnown:false},{restriction:'restricted'},{options:p.options.map((o,i)=>({...o,chosen:i===0}))},{options:p.options.map((o,i)=>({...o,pending:i===0}))},{options:p.options.map(o=>({...o,id:'same'}))},{options:p.options.map(o=>({...o,hasMedia:true}))}])assert.equal(pollCanPrepare({...p,...changed}),false);assert.equal(pollCanPrepare(decodePoll(demoPolls()[0])),true);assert.equal(pollCanPrepare(decodePoll({...demoPolls()[0],allows_revoting:false,options:answerDemoPoll(demoPolls()[0],[0]).options})),false);
});
test('quiz preview and local selection reveal no returned hidden correct answer or explanation',async t=>{
 const s=await fixture(t);await s.actor.open(12,id);const scope=s.actor.snapshot().scope;s.actor.select(scope,0);const p=s.actor.snapshot().poll;assert.equal(p.kind,'quiz');assert.equal(p.explanation,'');assert.equal(p.options.some(o=>o.correct),false);assert.equal(p.options.some(o=>o.percentage!==undefined),false);assert.equal(s.transport.calls('setPollAnswer').length,0);s.actor.close(scope);assert.equal(s.service.store.listMessages(12).find(m=>m.id===id).poll.options.some(o=>o.chosen),false);
});
test('a wrong single answer confirms only its actual selection and then displays returned correct metadata',async t=>{
 const s=await fixture(t);await s.actor.open(12,id);const scope=s.actor.snapshot().scope;s.actor.select(scope,0);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'accepted');assert.deepEqual(s.transport.calls('setPollAnswer').map(q=>q.option_ids),[[0]]);const p=s.service.store.listMessages(12).find(m=>m.id===id).poll;assert.equal(p.options[0].chosen,true);assert.equal(p.options[0].correct,false);assert.equal(p.options[1].correct,true);assert.match(p.explanation,/合成/);assert.equal(p.totalVoters,11);
});
test('a correct single answer is immutable after confirmation and explicit refresh',async t=>{
 const s=await fixture(t);await s.actor.open(12,id);const scope=s.actor.snapshot().scope;s.actor.select(scope,1);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().poll.options[1].correct,true);assert.throws(()=>s.actor.retract(scope));await s.actor.refresh(scope);assert.equal(s.actor.snapshot().canSubmit,false);assert.match(s.actor.snapshot().error,/不能改票或撤回/);assert.throws(()=>s.actor.select(s.actor.snapshot().scope,0));assert.equal(s.transport.calls('setPollAnswer').length,1);
});
test('unknown or closed quizzes remain read-only',async t=>{
 const s=await fixture(t);for(const change of [{allows_multiple_answers:undefined},{allows_revoting:undefined},{is_closed:true}]){s.transport.handlers.set('getMessage',()=>message({...liveDemoQuiz(),...change}));await s.actor.open(12,id);assert.equal(s.actor.snapshot().canSubmit,false)}assert.equal(s.transport.calls('setPollAnswer').length,0);
});
test('an empty quiz plan never sends an answer or withdraw request',async t=>{
 const s=await fixture(t);await s.actor.open(12,id);const scope=s.actor.snapshot().scope;assert.throws(()=>s.actor.retract(scope));await s.actor.confirm(scope);assert.equal(s.transport.calls('setPollAnswer').length,0);assert.notEqual(s.actor.snapshot().status,'accepted');
});
test('a quiz answered from another device invalidates an unsubmitted local plan',async t=>{
 const s=await fixture(t);await s.actor.open(12,id);const scope=s.actor.snapshot().scope;s.actor.select(scope,0);s.transport.event({'@type':'updatePoll',poll:answerDemoPoll(liveDemoQuiz(),[1])});assert.equal(s.actor.snapshot().stale,true);await assert.rejects(s.actor.confirm(scope));assert.equal(s.transport.calls('setPollAnswer').length,0);
});
test('quiz closed during confirmation checks cannot be answered by a stale query',async t=>{
 const s=await fixture(t);await s.actor.open(12,id);const scope=s.actor.snapshot().scope;s.actor.select(scope,0);let held;s.transport.handlers.set('getMessage',q=>{held=q;return null});const work=s.actor.confirm(scope);await until(()=>held);s.transport.event({'@type':'updatePoll',poll:{...liveDemoQuiz(),is_closed:true}});s.transport.respond(held,message());await work;assert.equal(s.transport.calls('setPollAnswer').length,0);assert.equal(s.actor.snapshot().canSubmit,false);
});
test('pending quiz readback never counts as an accepted answer and never automatically resends',async t=>{
 const s=await fixture(t);let p=liveDemoQuiz();s.transport.handlers.set('getMessage',()=>message(p));s.transport.handlers.set('setPollAnswer',q=>{p=answerDemoPoll(p,q.option_ids);p.options[0].is_being_chosen=true;return{'@type':'ok'}});await s.actor.open(12,id);const scope=s.actor.snapshot().scope;s.actor.select(scope,0);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');await assert.rejects(s.actor.confirm(scope));assert.equal(s.transport.calls('setPollAnswer').length,1);
});
test('background during quiz submission suppresses late accepted UI without an automatic second answer',async t=>{
 const s=await fixture(t);await s.actor.open(12,id);const scope=s.actor.snapshot().scope;s.actor.select(scope,1);let held;s.transport.handlers.set('setPollAnswer',q=>{held=q;return null});const work=s.actor.confirm(scope);await until(()=>held);s.service.setVisible(false);s.transport.release(held);await work;assert.equal(s.actor.snapshot().chatId,0);assert.equal(s.transport.calls('setPollAnswer').length,1);assert.equal(s.transport.calls('getMessage').filter(q=>q.message_id===id).length,2);
});
test('polls with unrendered question media cannot enable answer confirmation',async t=>{
 const s=await fixture(t);s.transport.handlers.set('getMessage',()=>message(liveDemoQuiz(),{content:{'@type':'messagePoll',poll:liveDemoQuiz(),media:{'@type':'pollMediaPhoto'}}}));await s.actor.open(12,id);assert.equal(s.actor.snapshot().canSubmit,false);assert.equal(s.transport.calls('setPollAnswer').length,0);
});
test('immutable quiz submission preserves both chat drafts and the pending reply',async t=>{
 const s=await fixture(t);await s.service.openChat(1);s.service.composer.change('Quiz_other');await s.service.openChat(12);s.service.composer.change('Quiz_group');s.service.composer.reply(s.service.store.listMessages(12)[0]);const draft=s.service.composer.snapshot();await s.actor.open(12,id);const scope=s.actor.snapshot().scope;s.actor.select(scope,0);await s.actor.confirm(scope);assert.equal(s.service.composer.snapshot().text,draft.text);assert.equal(s.service.composer.snapshot().replyId,draft.replyId);await s.service.openChat(1);assert.equal(s.service.composer.snapshot().text,'Quiz_other');
});
