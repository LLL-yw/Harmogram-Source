import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {PollCreation,pollCreationDraft} from '../entry/src/main/ets/core/PollCreation.ts';
import {createDemoPoll} from '../entry/src/main/ets/core/DemoPolls.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
const baseDraft=()=>({question:'Lunch?',options:['Rice','Noodles'],anonymous:true,multiple:false,revoting:true});
const group=(status={'@type':'chatMemberStatusMember'})=>({'@type':'supergroup',id:120,is_channel:false,is_forum:false,is_direct_messages_group:false,paid_message_star_count:0,status});
class Controlled extends DemoTransport {
 requests=[];handlers=new Map();callback;
 start(fn){this.callback=fn;super.start(fn)}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.handlers.has(q['@type'])){const result=this.handlers.get(q['@type'])(q);if(result===null)return;if(result!==undefined){this.respond(q,result);return;}}super.send(payload)}
 respond(q,value){this.callback(JSON.stringify({...value,'@extra':q['@extra']}))}
 event(value){this.callback(JSON.stringify(value))}
 release(q){super.send(JSON.stringify(q))}
 calls(type){return this.requests.filter(q=>q['@type']===type)}
}
async function fixture(t){const transport=new Controlled(),client=new TdClient(transport,1000),service=new TelegramService(client,{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(12);return{transport,client,service,actor:service.pollCreation};}
function fill(actor,draft=baseDraft()){const scope=actor.snapshot().scope;actor.question(scope,draft.question);draft.options.forEach((text,index)=>{if(index>=actor.snapshot().options.length)actor.add(scope);actor.option(scope,index,text)});actor.settings(scope,draft.anonymous,draft.multiple,draft.revoting);return scope}
async function ready(s,draft=baseDraft()){await s.actor.open(12);const scope=fill(s.actor,draft);await s.actor.prepare(scope);assert.equal(s.actor.snapshot().status,'review');return scope}
async function until(check){for(let i=0;i<100;i++){if(check())return;await delay(1)}assert.fail('Expected request was not dispatched')}
const response=(q,change={})=>({'@type':'message',chat_id:q.chat_id,id:1100000000,is_outgoing:true,sending_state:null,content:{'@type':'messagePoll',poll:createDemoPoll(q.input_message_content,'9007199254741999')},...change});
test('poll text limits count Unicode code points and preserve trimmed literal text',()=>{
 const draft=baseDraft();draft.question=' '+ '😀'.repeat(255)+' ';draft.options=[' a ','😀'.repeat(100)];const result=pollCreationDraft(draft,10);assert.equal(Array.from(result.question).length,255);assert.deepEqual(result.options,['a','😀'.repeat(100)]);draft.question='😀'.repeat(256);assert.throws(()=>pollCreationDraft(draft,10));for(const bad of ['','\nQuestion','a\u0000b'])assert.throws(()=>pollCreationDraft({...baseDraft(),question:bad},10));
});
test('poll creation rejects incomplete, duplicate and over-limit options or invalid flags',()=>{
 for(const options of [[],['A'],['A',' A '],['A',''],['A','x'.repeat(101)],Array(11).fill(0).map((_,i)=>String(i))])assert.throws(()=>pollCreationDraft({...baseDraft(),options},10));assert.throws(()=>pollCreationDraft({...baseDraft(),options:['A','B','C']},2));assert.throws(()=>pollCreationDraft({...baseDraft(),multiple:1},10));
});
test('opening, editing and previewing are read-only and returning to edit invalidates the plan',async t=>{
 const s=await fixture(t);const scope=await ready(s);assert.equal(s.transport.calls('sendMessage').length,0);s.actor.edit(scope);s.actor.question(scope,'Changed');await assert.rejects(s.actor.confirm(scope));assert.equal(s.transport.calls('sendMessage').length,0);
});
test('confirmed ordinary poll uses pinned input constructors and receives a real synthetic message',async t=>{
 const s=await fixture(t);const scope=await ready(s);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'created');const q=s.transport.calls('sendMessage').at(-1),c=q.input_message_content;assert.equal(q.chat_id,12);assert.equal(q.reply_to,null);assert.equal(q.topic_id,null);assert.equal(c['@type'],'inputMessagePoll');assert.deepEqual(c.type,{'@type':'inputPollTypeRegular',allow_adding_options:false});assert.deepEqual(c.options.map(o=>o.text.text),['Rice','Noodles']);assert.equal(c.members_only,false);assert.deepEqual(c.country_codes,[]);assert.equal(c.is_closed,false);assert.equal(c.open_period,0);assert.equal(c.close_date,0);assert.equal(c.shuffle_options,false);assert.equal(c.hide_results_until_closes,false);assert.equal('clear_draft' in c,false);const m=s.service.store.listMessages(12).find(m=>m.id===s.actor.snapshot().messageId);assert.equal(m.poll.question,'Lunch?');assert.equal(m.poll.kind,'regular');assert.equal(m.outgoing,true);
});
test('public multi-choice and no-revote settings are frozen into the confirmed content',async t=>{
 const s=await fixture(t);const scope=await ready(s,{...baseDraft(),anonymous:false,multiple:true,revoting:false});await s.actor.confirm(scope);const c=s.transport.calls('sendMessage')[0].input_message_content;assert.equal(c.is_anonymous,false);assert.equal(c.allows_multiple_answers,true);assert.equal(c.allows_revoting,false);assert.equal(s.actor.snapshot().status,'created');
});
test('basic groups can create ordinary polls without using a forum topic or private target',async t=>{
 const s=await fixture(t);await s.actor.open(8);const scope=fill(s.actor);await s.actor.prepare(scope);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'created');assert.equal(s.transport.calls('sendMessage')[0].chat_id,8);assert.ok(s.transport.calls('getBasicGroup').length>=3);
});
test('private, channels, forums, direct-message and paid or inactive groups are refused',async t=>{
 const s=await fixture(t);for(const chat of [1,5,7,11]){await s.actor.open(chat);assert.equal(s.actor.snapshot().permitted,false)}for(const change of [{is_direct_messages_group:true},{paid_message_star_count:1},{paid_message_star_count:undefined},{is_forum:undefined}]){s.transport.handlers.set('getSupergroup',()=>({...group(),...change}));await s.actor.open(12);assert.equal(s.actor.snapshot().permitted,false)}s.transport.handlers.set('getBasicGroup',()=>({'@type':'basicGroup',id:80,is_active:false,status:{'@type':'chatMemberStatusCreator',is_member:true}}));await s.actor.open(8);assert.equal(s.actor.snapshot().permitted,false);assert.equal(s.transport.calls('sendMessage').length,0);
});
test('restricted, left, banned, unknown and expired membership does not permit poll creation',async t=>{
 const s=await fixture(t);for(const status of [{'@type':'chatMemberStatusRestricted',is_member:true,permissions:{can_send_polls:false}},{'@type':'chatMemberStatusRestricted',is_member:false,permissions:{can_send_polls:true}},{'@type':'chatMemberStatusLeft'},{'@type':'chatMemberStatusBanned'},{'@type':'unknown'},{'@type':'chatMemberStatusMember',member_until_date:1}]){s.transport.handlers.set('getSupergroup',()=>group(status));await s.actor.open(12);assert.equal(s.actor.snapshot().permitted,false)}
});
test('poll permission is independent of text permission, while admins bypass general member restrictions',async t=>{
 const s=await fixture(t);s.transport.handlers.set('getChat',()=>({'@type':'chat',id:12,title:'Group',type:{'@type':'chatTypeSupergroup',supergroup_id:120,is_channel:false},permissions:{can_send_polls:true,can_send_basic_messages:false}}));await s.actor.open(12);assert.equal(s.actor.snapshot().permitted,true);s.transport.handlers.set('getChat',()=>({'@type':'chat',id:12,title:'Group',type:{'@type':'chatTypeSupergroup',supergroup_id:120,is_channel:false},permissions:{can_send_polls:false}}));await s.actor.open(12);assert.equal(s.actor.snapshot().permitted,false);for(const status of [{'@type':'chatMemberStatusCreator',is_member:true},{'@type':'chatMemberStatusAdministrator',rights:{}}]){s.transport.handlers.set('getSupergroup',()=>group(status));await s.actor.open(12);assert.equal(s.actor.snapshot().permitted,true)}
});
test('unknown option limits refuse creation instead of inventing server defaults',async t=>{
 const s=await fixture(t);for(const option of [{'@type':'ok'},{'@type':'optionValueInteger',value:'0'},{'@type':'optionValueInteger',value:'1'},{'@type':'optionValueInteger',value:'9007199254740993'},{'@type':'optionValueString',value:'10'}]){s.transport.handlers.set('getOption',()=>option);await s.actor.open(12);assert.equal(s.actor.snapshot().permitted,false)}
});
test('add/remove options respect current bounds and expose only cloned snapshots',async t=>{
 const s=await fixture(t);await s.actor.open(12);const scope=s.actor.snapshot().scope;assert.throws(()=>s.actor.remove(scope,0));for(let i=2;i<10;i++)s.actor.add(scope);assert.throws(()=>s.actor.add(scope));s.actor.option(scope,9,'Last');s.actor.remove(scope,2);assert.equal(s.actor.snapshot().options.length,9);const snapshot=s.actor.snapshot();snapshot.options[0]='Mutated';assert.equal(s.actor.snapshot().options[0],'');
});
test('fresh permissions and server option limits are rechecked before dispatch',async t=>{
 const s=await fixture(t);let scope=await ready(s);s.transport.handlers.set('getSupergroup',()=>group({'@type':'chatMemberStatusLeft'}));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'editing');assert.equal(s.transport.calls('sendMessage').length,0);s.transport.handlers.delete('getSupergroup');scope=await ready(s,{...baseDraft(),options:['A','B','C']});s.transport.handlers.set('getOption',()=>({'@type':'optionValueInteger',value:'2'}));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'editing');assert.equal(s.transport.calls('sendMessage').length,0);
});
test('the private plan cannot be changed through snapshots or editing during review',async t=>{
 const s=await fixture(t);const scope=await ready(s);const snap=s.actor.snapshot();snap.question='Changed';snap.options[0]='Changed';assert.throws(()=>s.actor.question(scope,'Other'));await s.actor.confirm(scope);assert.equal(s.transport.calls('sendMessage')[0].input_message_content.question.text,'Lunch?');assert.equal(s.transport.calls('sendMessage')[0].input_message_content.options[0].text.text,'Rice');
});
test('review expiry, rewound clocks and changed group title require another preview',async t=>{
 const s=await fixture(t);let now=100000;const actor=new PollCreation(s.client,s.service.store,()=>true,()=>now);t.after(()=>actor.stop());for(const delta of [60001,-1]){await actor.open(12);const scope=fill(actor);await actor.prepare(scope);now+=delta;await actor.confirm(scope);assert.equal(actor.snapshot().status,'editing')}const scope=await ready(s);s.transport.handlers.set('getChat',()=>({'@type':'chat',id:12,title:'Renamed',type:{'@type':'chatTypeSupergroup',supergroup_id:120,is_channel:false},permissions:{can_send_polls:true}}));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'editing');assert.equal(s.transport.calls('sendMessage').length,0);
});
test('backgrounding during permission recheck prevents dispatch and late preview restoration',async t=>{
 const s=await fixture(t);const scope=await ready(s);let held;s.transport.handlers.set('getSupergroup',q=>{held=q;return null});const work=s.actor.confirm(scope);await until(()=>held);s.service.setVisible(false);s.transport.respond(held,group());await work;assert.equal(s.transport.calls('sendMessage').length,0);assert.equal(s.actor.snapshot().chatId,0);
});
test('duplicate confirmation and new creation while a send is in flight are blocked',async t=>{
 const s=await fixture(t);const scope=await ready(s);let held;s.transport.handlers.set('sendMessage',q=>{held=q;return null});const work=s.actor.confirm(scope);await until(()=>held);await assert.rejects(s.actor.confirm(scope));await assert.rejects(s.actor.open(8));s.transport.respond(held,response(held));await work;assert.equal(s.actor.snapshot().status,'created');assert.equal(s.transport.calls('sendMessage').length,1);
});
test('an unknown send outcome persists across revisits and needs explicit inspection acknowledgement',async t=>{
 const s=await fixture(t);s.transport.handlers.set('sendMessage',()=>({'@type':'ok'}));const scope=await ready(s);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');await assert.rejects(s.actor.confirm(scope));s.actor.close(scope);await s.actor.open(12);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.actor.snapshot().question,'Lunch?');assert.throws(()=>fill(s.actor));s.actor.acknowledge(s.actor.snapshot().scope);assert.equal(s.actor.snapshot().status,'editing');assert.equal(s.actor.snapshot().question,'');assert.deepEqual(s.actor.snapshot().options,['','']);assert.equal(s.transport.calls('sendMessage').length,1);
});
test('background after dispatch suppresses late success and retains an uncertain marker',async t=>{
 const s=await fixture(t);const scope=await ready(s);let held;s.transport.handlers.set('sendMessage',q=>{held=q;return null});const work=s.actor.confirm(scope);await until(()=>held);s.service.setVisible(false);s.transport.respond(held,response(held));await work;assert.equal(s.actor.snapshot().chatId,0);s.service.setVisible(true);await s.actor.open(12);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.transport.calls('sendMessage').length,1);
});
test('pending message acknowledgement does not imply delivered state and failed messages stay unconfirmed',async t=>{
 const s=await fixture(t);s.transport.handlers.set('sendMessage',q=>response(q,{sending_state:{'@type':'messageSendingStatePending',sending_id:1}}));let scope=await ready(s);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'created');assert.equal(s.service.store.listMessages(12).find(m=>m.id===1100000000).state,'pending');s.transport.handlers.set('sendMessage',q=>response(q,{id:1100000001,sending_state:{'@type':'messageSendingStateFailed',error:{'@type':'error',code:500,message:'Failed'}}}));scope=await ready(s);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');
});
test('mismatched message, poll text, privacy or type cannot confirm the new poll',async t=>{
 const s=await fixture(t);for(const change of [q=>response(q,{chat_id:8}),q=>response(q,{is_outgoing:false}),q=>response(q,{topic_id:{'@type':'messageTopicForum',forum_topic_id:7}}),q=>{const r=response(q);r.content.poll.question.text='Different';return r},q=>{const r=response(q);r.content.poll.is_anonymous=false;return r},q=>{const r=response(q);r.content.poll.option_order=[0,0];return r},q=>{const r=response(q);r.content.poll.options[1].id=r.content.poll.options[0].id;return r},q=>{const r=response(q);r.content.poll.type={'@type':'pollTypeQuiz'};return r}]){s.transport.handlers.set('sendMessage',change);const scope=await ready(s);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');s.actor.acknowledge(scope)}assert.equal(s.transport.calls('sendMessage').length,8);
});
test('server errors never automatically resend and explicit refresh remains read-only',async t=>{
 const s=await fixture(t);s.transport.handlers.set('sendMessage',()=>({'@type':'error',code:500,message:'Unknown server outcome'}));const scope=await ready(s);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');await s.actor.open(12);assert.equal(s.transport.calls('sendMessage').length,1);assert.equal(s.actor.snapshot().status,'unconfirmed');
});
test('creation preserves source text, entities, reply and another chat draft without setChatDraftMessage clearing',async t=>{
 const s=await fixture(t);await s.service.openChat(1);s.service.composer.change('Creation_other_draft');await s.service.openChat(12);s.service.composer.change('Creation_group_draft');s.service.composer.reply(s.service.store.listMessages(12)[0]);const before=s.service.composer.snapshot(),scope=await ready(s);await s.actor.confirm(scope);const after=s.service.composer.snapshot();assert.equal(after.text,before.text);assert.equal(after.replyId,before.replyId);assert.deepEqual(after.entities,before.entities);assert.equal(s.transport.calls('sendMessage')[0].reply_to,null);await s.service.openChat(1);assert.equal(s.service.composer.snapshot().text,'Creation_other_draft');
});
