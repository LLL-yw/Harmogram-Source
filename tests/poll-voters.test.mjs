import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {demoPolls} from '../entry/src/main/ets/core/DemoPolls.ts';
import {decodePoll,pollCanViewVoters} from '../entry/src/main/ets/core/PollModels.ts';
import {pollVoterPage} from '../entry/src/main/ets/core/PollVoters.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
const multi=209715200,first=104857600;
const message=(poll=demoPolls()[1],fields={})=>({'@type':'message',chat_id:12,id:multi,date:1700000000,is_outgoing:false,sending_state:null,scheduling_state:null,content:{'@type':'messagePoll',poll},...fields});
const row=(id=1001,date=1700000000,chat=false)=>({'@type':'pollVoter',voter_id:chat?{'@type':'messageSenderChat',chat_id:id}:{'@type':'messageSenderUser',user_id:id},date});
const page=(voters,total=99)=>({'@type':'pollVoters',total_count:total,voters});
class Controlled extends DemoTransport {
 requests=[];handlers=new Map();callback;
 start(fn){this.callback=fn;super.start(fn)}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.handlers.has(q['@type'])){const result=this.handlers.get(q['@type'])(q);if(result===null)return;if(result!==undefined){this.respond(q,result);return;}}super.send(payload)}
 respond(q,value){this.callback(JSON.stringify({...value,'@extra':q['@extra']}))}
 event(value){this.callback(JSON.stringify(value))}
 release(q){super.send(JSON.stringify(q))}
 calls(type){return this.requests.filter(q=>q['@type']===type)}
}
async function fixture(t){const transport=new Controlled(),client=new TdClient(transport,1000),service=new TelegramService(client,{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(12);return{transport,client,service,actor:service.pollVoters}}
async function until(test){for(let i=0;i<100;i++){if(test())return;await delay(1)}assert.fail('Pending request missing')}
test('voter capability requires an explicitly public visible permitted and well-formed poll',()=>{
 assert.equal(pollCanViewVoters(decodePoll(demoPolls()[1])),true);
 for(const patch of [{can_get_voters:false},{can_get_voters:undefined},{can_get_voters:'true'},{is_anonymous:true},{is_anonymous:undefined},{can_see_results:false},{option_order:[2,2,0]},{type:{'@type':'unknown'}}])assert.equal(pollCanViewVoters(decodePoll({...demoPolls()[1],...patch})),false);
 const p=demoPolls()[1];p.options[0].id=p.options[1].id;assert.equal(pollCanViewVoters(decodePoll(p)),false);
});
test('voter decoder preserves user/chat identities and dates without trusting approximate counts as bounds',()=>{
 const value=pollVoterPage(page([row(1001),row(-9007199254740991,0,true)],0));assert.equal(value.total,0);assert.deepEqual(value.voters.map(v=>[v.key,v.date]),[['user:1001',1700000000],['chat:-9007199254740991',0]]);
 for(const raw of [page([row(0)]),page([row(-1)]),page([row(1,-1)]),page([row(1,2147483648)]),page([row(Number.MAX_SAFE_INTEGER+1)]),page(Array(21).fill(row())),page([{'@type':'pollVoter',voter_id:{'@type':'unknown',chat_id:1},date:0}]),page([row()],-1)])assert.throws(()=>pollVoterPage(raw),/无效/);
});
test('opening checks permission without requesting voter identities until an option is selected',async t=>{
 const s=await fixture(t);await s.actor.open(12,multi);assert.equal(s.actor.snapshot().permitted,true);assert.deepEqual(s.actor.snapshot().poll.order,[2,0,1]);assert.equal(s.actor.snapshot().selected,-1);assert.equal(s.transport.calls('getPollVoters').length,0);
});
test('display order never replaces the original zero-based option index in the voter RPC',async t=>{
 const s=await fixture(t);await s.actor.open(12,multi);await s.actor.select(s.actor.snapshot().scope,2);assert.deepEqual(s.transport.calls('getPollVoters').map(q=>[q.chat_id,q.message_id,q.option_id,q.offset,q.limit]),[[12,multi,2,0,20]]);assert.deepEqual(s.actor.snapshot().voters.map(v=>v.key),['user:1001','user:1002']);assert.equal(s.actor.snapshot().total,3);
});
test('short pages continue until an empty page and include chat identities with their resolved title',async t=>{
 const s=await fixture(t);await s.actor.open(12,multi);const scope=s.actor.snapshot().scope;await s.actor.select(scope,2);assert.equal(s.actor.snapshot().exhausted,false);await s.actor.more(scope);assert.equal(s.actor.snapshot().voters.length,3);assert.equal(s.actor.snapshot().voters[2].kind,'chat');assert.ok(s.actor.snapshot().voters[2].name);assert.equal(s.actor.snapshot().exhausted,false);await s.actor.more(scope);assert.equal(s.actor.snapshot().exhausted,true);assert.deepEqual(s.transport.calls('getPollVoters').map(q=>q.offset),[0,2,3]);
});
test('switching options discards prior names and restarts the new raw offset at zero',async t=>{
 const s=await fixture(t);await s.actor.open(12,multi);const scope=s.actor.snapshot().scope;await s.actor.select(scope,2);await s.actor.more(scope);await s.actor.select(scope,1);assert.equal(s.actor.snapshot().offset,2);assert.equal(s.actor.snapshot().voters.some(v=>v.kind==='chat'),false);assert.deepEqual(s.transport.calls('getPollVoters').at(-1).option_id,1);assert.equal(s.transport.calls('getPollVoters').at(-1).offset,0);
});
test('anonymous and hidden results never issue voter RPCs even with a contradictory capability flag',async t=>{
 const s=await fixture(t);for(const patch of [{is_anonymous:true,can_get_voters:true},{can_see_results:false,can_get_voters:true},{can_get_voters:undefined}]){s.transport.handlers.set('getMessage',()=>message({...demoPolls()[1],...patch}));await s.actor.open(12,multi);assert.equal(s.actor.snapshot().permitted,false);await assert.rejects(s.actor.select(s.actor.snapshot().scope,0),/刷新/)}assert.equal(s.transport.calls('getPollVoters').length,0);
});
test('every next page rechecks fresh permission and clears names when access is revoked',async t=>{
 const s=await fixture(t);await s.actor.open(12,multi);const scope=s.actor.snapshot().scope;await s.actor.select(scope,2);s.transport.handlers.set('getMessage',()=>message({...demoPolls()[1],can_get_voters:false}));await s.actor.more(scope);assert.equal(s.actor.snapshot().voters.length,0);assert.equal(s.actor.snapshot().permitted,false);assert.equal(s.transport.calls('getPollVoters').length,1);
});
test('live poll updates clear already visible identities and suppress a pending late page',async t=>{
 const s=await fixture(t);await s.actor.open(12,multi);const scope=s.actor.snapshot().scope;await s.actor.select(scope,2);let pending;s.transport.handlers.set('getPollVoters',q=>{pending=q;return null});const work=s.actor.more(scope);await until(()=>pending);s.transport.event({'@type':'updatePoll',poll:{...demoPolls()[1],can_get_voters:false}});assert.equal(s.actor.snapshot().voters.length,0);s.transport.respond(pending,page([row(1003)]));await work;assert.equal(s.actor.snapshot().voters.length,0);assert.equal(s.actor.snapshot().stale,true);
});
test('a stale getMessage cannot override a newer live capability revocation',async t=>{
 const s=await fixture(t);s.transport.event({'@type':'updatePoll',poll:{...demoPolls()[1],can_get_voters:false}});s.transport.handlers.set('getMessage',()=>message());await s.actor.open(12,multi);assert.equal(s.actor.snapshot().permitted,false);assert.equal(s.transport.calls('getPollVoters').length,0);
});
test('fresh changed option identity refuses pagination before any new voter query',async t=>{
 const s=await fixture(t);await s.actor.open(12,multi);const p=demoPolls()[1];p.options[2].text.text='Changed';s.transport.handlers.set('getMessage',()=>message(p));await s.actor.select(s.actor.snapshot().scope,2);assert.equal(s.actor.snapshot().stale,true);assert.equal(s.transport.calls('getPollVoters').length,0);
});
test('wrong target, topic, pending and ephemeral messages have no voter access',async t=>{
 const s=await fixture(t);for(const patch of [{id:first},{chat_id:4},{topic_id:{'@type':'messageTopicForum',forum_topic_id:1}},{sending_state:{'@type':'messageSendingStatePending'}},{scheduling_state:{}},{self_destruct_in:5},{self_destruct_type:{}},{ephemeral_content:{}}]){s.transport.handlers.set('getMessage',()=>message(demoPolls()[1],patch));await s.actor.open(12,multi);assert.equal(s.actor.snapshot().permitted,false)}assert.equal(s.transport.calls('getPollVoters').length,0);
});
test('secret, channel and unknown chat types refuse even a public permitted poll',async t=>{
 const s=await fixture(t);for(const type of [{'@type':'chatTypeSecret'},{'@type':'chatTypeSupergroup',is_channel:true},{'@type':'unknown'}]){s.transport.handlers.set('getChat',()=>({'@type':'chat',id:12,type}));await s.actor.open(12,multi);assert.equal(s.actor.snapshot().permitted,false)}assert.equal(s.transport.calls('getPollVoters').length,0);
});
test('duplicate voters are deduplicated while the raw offset advances by returned rows',async t=>{
 const s=await fixture(t);s.transport.handlers.set('getPollVoters',q=>q.offset===0?page([row(),row()],0):page([row(),row(1002)],1));await s.actor.open(12,multi);const scope=s.actor.snapshot().scope;await s.actor.select(scope,0);assert.equal(s.actor.snapshot().voters.length,1);assert.equal(s.actor.snapshot().offset,2);assert.equal(s.actor.snapshot().exhausted,false);await s.actor.more(scope);assert.equal(s.actor.snapshot().voters.length,2);assert.equal(s.actor.snapshot().offset,4);
});
test('a query holds at most 200 identities and never requests another page after that bound',async t=>{
 const s=await fixture(t);s.transport.handlers.set('getPollVoters',q=>page(Array.from({length:20},(_,i)=>row(10000+q.offset+i)),9999));s.transport.handlers.set('getUser',()=>({'@type':'error',code:404,message:'unavailable'}));await s.actor.open(12,multi);const scope=s.actor.snapshot().scope;await s.actor.select(scope,0);for(let i=0;i<9;i++)await s.actor.more(scope);assert.equal(s.actor.snapshot().voters.length,200);assert.equal(s.actor.snapshot().limited,true);await s.actor.more(scope);assert.equal(s.transport.calls('getPollVoters').length,10);
});
test('concurrent more requests share one flight and cannot duplicate a page',async t=>{
 const s=await fixture(t);await s.actor.open(12,multi);const scope=s.actor.snapshot().scope;await s.actor.select(scope,2);let pending;s.transport.handlers.set('getPollVoters',q=>{pending=q;return null});const a=s.actor.more(scope),b=s.actor.more(scope);assert.equal(a,b);await until(()=>pending);s.transport.release(pending);await Promise.all([a,b]);assert.equal(s.actor.snapshot().voters.length,3);assert.equal(s.transport.calls('getPollVoters').length,2);
});
test('closing a read cancels late results without blocking a different source scope',async t=>{
 const s=await fixture(t);await s.actor.open(12,multi);const scope=s.actor.snapshot().scope;let pending;s.transport.handlers.set('getPollVoters',q=>{pending=q;return null});const work=s.actor.select(scope,0);await until(()=>pending);s.actor.close(scope);await s.actor.open(12,first);s.transport.respond(pending,page([row()]));await work;assert.equal(s.actor.snapshot().messageId,first);assert.equal(s.actor.snapshot().voters.length,0);assert.equal(s.actor.snapshot().permitted,false);
});
test('background or authorization loss immediately clears all voter identities',async t=>{
 const s=await fixture(t);await s.actor.open(12,multi);await s.actor.select(s.actor.snapshot().scope,0);s.service.setVisible(false);assert.equal(s.actor.snapshot().chatId,0);assert.equal(s.actor.snapshot().voters.length,0);s.service.setVisible(true);await s.actor.open(12,multi);await s.actor.select(s.actor.snapshot().scope,0);s.transport.event({'@type':'updateAuthorizationState',authorization_state:{'@type':'authorizationStateWaitPhoneNumber'}});assert.equal(s.actor.snapshot().chatId,0);assert.equal(s.actor.snapshot().voters.length,0);
});
test('source deletion and replacement clear the current names and prevent further pagination',async t=>{
 for(const type of ['updateDeleteMessages','updateMessageContent']){const s=await fixture(t);await s.actor.open(12,multi);await s.actor.select(s.actor.snapshot().scope,0);s.transport.event(type==='updateDeleteMessages'?{'@type':type,chat_id:12,message_ids:[multi],is_permanent:true}:{'@type':type,chat_id:12,message_id:multi,new_content:{'@type':'messageText',text:{text:'changed',entities:[]}}});assert.equal(s.actor.snapshot().voters.length,0);assert.equal(s.actor.snapshot().stale,true);}
});
test('malformed or failed page clears partial identities and requires an explicit refresh without retries',async t=>{
 const s=await fixture(t);await s.actor.open(12,multi);const scope=s.actor.snapshot().scope;await s.actor.select(scope,0);s.transport.handlers.set('getPollVoters',()=>page([row(),row(0)]));await s.actor.more(scope);assert.equal(s.actor.snapshot().voters.length,0);assert.equal(s.actor.snapshot().stale,true);await s.actor.more(scope);assert.equal(s.transport.calls('getPollVoters').length,2);s.transport.handlers.delete('getPollVoters');await s.actor.open(12,multi);await s.actor.select(s.actor.snapshot().scope,0);assert.equal(s.actor.snapshot().voters.length,2);
});
test('snapshots isolate voter arrays and poll options from callers',async t=>{
 const s=await fixture(t);await s.actor.open(12,multi);await s.actor.select(s.actor.snapshot().scope,0);const copy=s.actor.snapshot();copy.voters[0].name='Changed';copy.voters.push({key:'fake'});copy.poll.options[0].text='Changed';assert.equal(s.actor.snapshot().voters.length,2);assert.notEqual(s.actor.snapshot().voters[0].name,'Changed');assert.equal(s.actor.snapshot().poll.options[0].text,'手机');
});
test('viewing voter lists preserves two composer drafts and dispatches no message or voting mutation',async t=>{
 const s=await fixture(t);s.service.composer.change('Poll_voter_draft');await s.service.openChat(4);s.service.composer.change('Other_voter_draft');await s.service.openChat(12);await s.actor.open(12,multi);await s.actor.select(s.actor.snapshot().scope,2);s.actor.close(s.actor.snapshot().scope);assert.equal(s.service.composer.snapshot().text,'Poll_voter_draft');await s.service.openChat(4);assert.equal(s.service.composer.snapshot().text,'Other_voter_draft');for(const type of ['sendMessage','setPollAnswer','stopPoll'])assert.equal(s.transport.calls(type).length,0);
});
