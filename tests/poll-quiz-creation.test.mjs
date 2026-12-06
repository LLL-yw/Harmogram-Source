import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {PollCreation,pollCreationDraft} from '../entry/src/main/ets/core/PollCreation.ts';
import {createDemoPoll} from '../entry/src/main/ets/core/DemoPolls.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
const draft=()=>({question:'Which toolkit?',options:['Swing','ArkUI','UIKit'],anonymous:true,multiple:false,revoting:false,quiz:true,correct:1,explanation:'ArkUI is the native toolkit.'});
class Controlled extends DemoTransport {
 requests=[];handlers=new Map();callback;
 start(fn){this.callback=fn;super.start(fn)}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.handlers.has(q['@type'])){const result=this.handlers.get(q['@type'])(q);if(result===null)return;if(result!==undefined){this.respond(q,result);return;}}super.send(payload)}
 respond(q,value){this.callback(JSON.stringify({...value,'@extra':q['@extra']}))}
 event(value){this.callback(JSON.stringify(value))}
 release(q){super.send(JSON.stringify(q))}
 calls(type){return this.requests.filter(q=>q['@type']===type)}
}
async function fixture(t){const transport=new Controlled(),client=new TdClient(transport,1000),service=new TelegramService(client,{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(8);return {transport,client,service,actor:service.pollCreation}}
function fill(actor,value=draft()){const scope=actor.snapshot().scope;actor.quiz(scope,true);actor.question(scope,value.question);value.options.forEach((text,index)=>{if(index>=actor.snapshot().options.length)actor.add(scope);actor.option(scope,index,text)});actor.settings(scope,value.anonymous,false,false);actor.correct(scope,value.correct);actor.explanation(scope,value.explanation);return scope}
async function ready(s,value=draft()){await s.actor.open(8);const scope=fill(s.actor,value);await s.actor.prepare(scope);assert.equal(s.actor.snapshot().status,'review');return scope}
async function until(check){for(let i=0;i<100;i++){if(check())return;await delay(1)}assert.fail('Pending request missing')}
function response(q,mutate=()=>{}){const poll=createDemoPoll(q.input_message_content,'8000000099');mutate(poll);return {'@type':'message',chat_id:8,id:1200000000,is_outgoing:true,sending_state:{'@type':'messageSendingStatePending'},content:{'@type':'messagePoll',poll}}}
test('quiz explanations count Unicode characters and permit only two literal LF line breaks',()=>{
 const value=pollCreationDraft({...draft(),explanation:'😀'.repeat(198)+'\n\n'},10);assert.equal(Array.from(value.explanation).length,200);
 for(const explanation of ['😀'.repeat(201),'one\ntwo\nthree\nfour','a\rb','a\tb','a\u0000b',1])assert.throws(()=>pollCreationDraft({...draft(),explanation},10),/解析/);
 assert.equal(pollCreationDraft({...draft(),explanation:''},10).explanation,'');
});
test('quiz validation requires exactly one valid answer index and valid single selection settings',()=>{
 for(const correct of [-1,undefined,3,1.5,NaN])assert.throws(()=>pollCreationDraft({...draft(),correct},10),/正确选项/);
 for(const patch of [{revoting:'true'},{quiz:'true'}])assert.throws(()=>pollCreationDraft({...draft(),...patch},10));
 assert.equal(pollCreationDraft({...draft(),correct:0},10).correct,0);
});
test('quiz mode leaves revoting, choice and public versus anonymous explicitly configurable',async t=>{
 const s=await fixture(t);await s.actor.open(8);const scope=fill(s.actor);s.actor.settings(scope,true,true,false);assert.equal(s.actor.snapshot().multiple,true);s.actor.settings(scope,true,false,true);assert.equal(s.actor.snapshot().revoting,true);s.actor.settings(scope,false,false,false);assert.equal(s.actor.snapshot().anonymous,false);assert.equal(s.actor.snapshot().multiple,false);assert.equal(s.actor.snapshot().revoting,false);assert.equal(s.transport.calls('sendMessage').length,0);
});
test('an unmarked correct answer cannot preview or generate any message',async t=>{
 const s=await fixture(t);await s.actor.open(8);const scope=fill(s.actor);s.actor.quiz(scope,true);await assert.rejects(s.actor.prepare(scope),/正确选项/);assert.equal(s.actor.snapshot().status,'editing');await assert.rejects(s.actor.confirm(scope));assert.equal(s.transport.calls('sendMessage').length,0);
});
test('removing options shifts a selected answer and removing the answer itself requires reselection',async t=>{
 const s=await fixture(t);await s.actor.open(8);const scope=fill(s.actor);s.actor.correct(scope,2);s.actor.remove(scope,0);assert.equal(s.actor.snapshot().correct,1);assert.equal(s.actor.snapshot().options[1],'UIKit');s.actor.add(scope);s.actor.option(scope,2,'Other');s.actor.remove(scope,1);assert.equal(s.actor.snapshot().correct,-1);await assert.rejects(s.actor.prepare(scope),/正确选项/);assert.equal(s.actor.snapshot().status,'editing');
});
test('returning to ordinary mode clears private answer/explanation and restores normal revoting defaults',async t=>{
 const s=await fixture(t);await s.actor.open(8);const scope=fill(s.actor);s.actor.quiz(scope,false);assert.equal(s.actor.snapshot().quiz,false);assert.equal(s.actor.snapshot().correct,-1);assert.equal(s.actor.snapshot().explanation,'');assert.equal(s.actor.snapshot().revoting,true);assert.deepEqual(s.actor.snapshot().options,draft().options);await s.actor.prepare(scope);await s.actor.confirm(scope);assert.equal(s.transport.calls('sendMessage')[0].input_message_content.type['@type'],'inputPollTypeRegular');assert.equal(s.actor.snapshot().status,'created');
});
test('quiz creation freezes exact pinned constructors, answer index and literal explanation into send',async t=>{
 const s=await fixture(t);const scope=await ready(s);await s.actor.confirm(scope);const q=s.transport.calls('sendMessage')[0],content=q.input_message_content;
 assert.deepEqual(content.type,{'@type':'inputPollTypeQuiz',correct_option_ids:[1],explanation:{'@type':'formattedText',text:draft().explanation,entities:[]},explanation_media:null});assert.equal(content.allows_multiple_answers,false);assert.equal(content.allows_revoting,false);assert.equal(q.reply_to,null);assert.equal(q.topic_id,null);assert.equal('correct_option_id' in content,false);assert.equal('clear_draft' in content,false);assert.equal(s.actor.snapshot().status,'created');
 const message=s.service.store.listMessages(8).find(m=>m.id===s.actor.snapshot().messageId);assert.equal(message.poll.kind,'quiz');assert.equal(message.poll.resultsVisible,false);assert.equal(message.poll.explanation,'');assert.equal(message.poll.options.some(o=>o.correct),false);
});
test('hidden local pending answer metadata can generate a message without fabricating answer verification',async t=>{
 const s=await fixture(t);const scope=await ready(s);s.transport.handlers.set('sendMessage',q=>response(q,p=>{p.type.correct_option_ids=[];p.type.explanation.text='';p.can_see_results=false}));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'created');const m=s.service.store.listMessages(8).find(m=>m.id===1200000000);assert.equal(m.state,'pending');assert.equal(m.poll.options.some(o=>o.correct),false);assert.equal(m.poll.explanation,'');
});
test('a contradictory explicit returned answer locks the uncertain result and never retries',async t=>{
 const s=await fixture(t);const scope=await ready(s);s.transport.handlers.set('sendMessage',q=>response(q,p=>{p.type.correct_option_ids=[0]}));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');await assert.rejects(s.actor.confirm(scope));assert.equal(s.transport.calls('sendMessage').length,1);assert.equal(s.service.store.listMessages(8).some(m=>m.id===1200000000),false);
});
test('contradictory or malformed returned quiz metadata is not accepted as a generated matching quiz',async t=>{
 const s=await fixture(t);for(const mutate of [p=>{p.type.correct_option_ids='1'},p=>{p.type.explanation.text='Wrong explanation'},p=>{p.type.explanation_media={'@type':'pollMediaPhoto'}},p=>{p.type={'@type':'pollTypeRegular'}}]){const scope=await ready(s);s.transport.handlers.set('sendMessage',q=>response(q,mutate));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');s.actor.acknowledge(scope);}assert.equal(s.transport.calls('sendMessage').length,4);
});
test('quiz plan cannot be rewritten through snapshots or settings while in review',async t=>{
 const s=await fixture(t);const scope=await ready(s),snapshot=s.actor.snapshot();snapshot.correct=0;snapshot.explanation='Changed';snapshot.options[1]='Changed';assert.throws(()=>s.actor.correct(scope,0));assert.throws(()=>s.actor.quiz(scope,false));await s.actor.confirm(scope);const type=s.transport.calls('sendMessage')[0].input_message_content.type;assert.deepEqual(type.correct_option_ids,[1]);assert.equal(type.explanation.text,draft().explanation);
});
test('expired quiz review refuses dispatch and preserves the selected answer for a fresh preview',async t=>{
 const s=await fixture(t);let now=100000;const actor=new PollCreation(s.client,s.service.store,()=>true,()=>now);t.after(()=>actor.stop());await actor.open(8);const scope=fill(actor);await actor.prepare(scope);now+=60001;await actor.confirm(scope);assert.equal(actor.snapshot().status,'editing');assert.equal(actor.snapshot().correct,1);assert.equal(s.transport.calls('sendMessage').length,0);
});
test('quiz creation rechecks permissions before sending just like ordinary polls',async t=>{
 const s=await fixture(t);const scope=await ready(s);s.transport.handlers.set('getBasicGroup',()=>({'@type':'basicGroup',id:80,is_active:true,status:{'@type':'chatMemberStatusLeft'}}));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'editing');assert.equal(s.transport.calls('sendMessage').length,0);
});
test('background during quiz preflight never submits the late plan',async t=>{
 const s=await fixture(t);const scope=await ready(s);let pending;s.transport.handlers.set('getBasicGroup',q=>{pending=q;return null});const work=s.actor.confirm(scope);await until(()=>pending);s.service.setVisible(false);s.transport.release(pending);await work;assert.equal(s.actor.snapshot().chatId,0);assert.equal(s.transport.calls('sendMessage').length,0);
});
test('a late send response after background remains unconfirmed across page reopening',async t=>{
 const s=await fixture(t);const scope=await ready(s);let pending;s.transport.handlers.set('sendMessage',q=>{pending=q;return null});const work=s.actor.confirm(scope);await until(()=>pending);s.service.setVisible(false);s.transport.release(pending);await work;assert.equal(s.actor.snapshot().chatId,0);s.service.setVisible(true);await s.actor.open(8);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.actor.snapshot().quiz,true);assert.equal(s.actor.snapshot().correct,1);assert.equal(s.actor.snapshot().explanation,draft().explanation);assert.equal(s.transport.calls('sendMessage').length,1);s.actor.acknowledge(s.actor.snapshot().scope);assert.equal(s.actor.snapshot().quiz,false);assert.equal(s.actor.snapshot().correct,-1);
});
test('a newly created synthetic quiz hides answers before selection and reveals actual correct metadata after voting',async t=>{
 const s=await fixture(t);const scope=await ready(s);await s.actor.confirm(scope);const id=s.actor.snapshot().messageId;await s.service.pollVoting.open(8,id);const voteScope=s.service.pollVoting.snapshot().scope;assert.equal(s.service.pollVoting.snapshot().poll.explanation,'');s.service.pollVoting.select(voteScope,0);await s.service.pollVoting.confirm(voteScope);const accepted=s.service.pollVoting.snapshot();assert.equal(accepted.status,'accepted');assert.equal(accepted.poll.options[1].correct,true);assert.equal(accepted.poll.options[0].chosen,true);assert.equal(accepted.poll.explanation,draft().explanation);await s.service.pollVoting.refresh(voteScope);assert.equal(s.service.pollVoting.snapshot().canSubmit,false);
});
test('quiz creation preserves formatted source text, reply and an unrelated draft',async t=>{
 const s=await fixture(t);s.service.composer.change('Keep original');s.service.composer.format(0,4,'bold');s.service.composer.reply(s.service.store.listMessages(8)[0]);const original=s.service.composer.snapshot();await s.service.openChat(4);s.service.composer.change('Other quiz draft');await s.service.openChat(8);const scope=await ready(s);await s.actor.confirm(scope);assert.equal(s.service.composer.snapshot().text,original.text);assert.deepEqual(s.service.composer.snapshot().entities,original.entities);assert.equal(s.service.composer.snapshot().replyId,original.replyId);await s.service.openChat(4);assert.equal(s.service.composer.snapshot().text,'Other quiz draft');assert.equal(s.transport.calls('setPollAnswer').length,0);
});
test('public quiz settings stay explicit and duplicate sends are blocked during the in-flight request',async t=>{
 const s=await fixture(t);const scope=await ready(s,{...draft(),anonymous:false});let pending;s.transport.handlers.set('sendMessage',q=>{pending=q;return null});const work=s.actor.confirm(scope);await until(()=>pending);assert.equal(pending.input_message_content.is_anonymous,false);await assert.rejects(s.actor.confirm(scope));await assert.rejects(s.actor.open(8));s.transport.release(pending);await work;assert.equal(s.actor.snapshot().status,'created');assert.equal(s.transport.calls('sendMessage').length,1);
});
