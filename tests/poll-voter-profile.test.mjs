import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {demoPolls} from '../entry/src/main/ets/core/DemoPolls.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
const multi=209715200;
const message=(poll=demoPolls()[1])=>({'@type':'message',chat_id:12,id:multi,date:1700000000,is_outgoing:false,sending_state:null,scheduling_state:null,content:{'@type':'messagePoll',poll}});
class Controlled extends DemoTransport {
 requests=[];handlers=new Map();callback;
 start(fn){this.callback=fn;super.start(fn)}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.handlers.has(q['@type'])){const result=this.handlers.get(q['@type'])(q);if(result===null)return;if(result!==undefined){this.respond(q,result);return;}}super.send(payload)}
 respond(q,value){this.callback(JSON.stringify({...value,'@extra':q['@extra']}))}
 event(value){this.callback(JSON.stringify(value))}
 release(q){super.send(JSON.stringify(q))}
 calls(type){return this.requests.filter(q=>q['@type']===type)}
}
async function fixture(t){const transport=new Controlled(),client=new TdClient(transport,1000),service=new TelegramService(client,{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(12);await service.pollVoters.open(12,multi);const actor=service.pollVoters,scope=actor.snapshot().scope;await actor.select(scope,2);return{transport,service,actor,scope}}
async function until(check){for(let i=0;i<100;i++){if(check())return;await delay(1)}assert.fail('Pending request missing')}
test('profile preparation returns the loaded immutable user ID only after a fresh source permission check',async t=>{
 const s=await fixture(t),before=s.transport.calls('getMessage').length,voters=s.transport.calls('getPollVoters').length,users=s.transport.calls('getUser').length;assert.equal(await s.actor.user(s.scope,'user:1001'),1001);assert.equal(s.transport.calls('getMessage').length,before+1);assert.equal(s.transport.calls('getPollVoters').length,voters);assert.equal(s.transport.calls('getUser').length,users);assert.equal(s.actor.snapshot().busy,false);
});
test('unloaded, forged or chat identity keys cannot be reinterpreted as a user profile',async t=>{
 const s=await fixture(t);await s.actor.more(s.scope);const before=s.transport.calls('getMessage').length;for(const key of ['user:1004','user:2','chat:2','user:999999','1001'])await assert.rejects(s.actor.user(s.scope,key),/重新选择/);assert.equal(s.transport.calls('getMessage').length,before);
});
test('fresh permission revocation rejects profile navigation and clears the stale membership names',async t=>{
 const s=await fixture(t);s.transport.handlers.set('getMessage',()=>message({...demoPolls()[1],can_get_voters:false}));await assert.rejects(s.actor.user(s.scope,'user:1001'));assert.equal(s.actor.snapshot().voters.length,0);assert.equal(s.actor.snapshot().stale,true);assert.equal(s.actor.snapshot().permitted,false);
});
test('changed poll option identity cannot authorize navigation from an older displayed voter list',async t=>{
 const s=await fixture(t),poll=demoPolls()[1];poll.options[2].id='replacement';s.transport.handlers.set('getMessage',()=>message(poll));await assert.rejects(s.actor.user(s.scope,'user:1001'),/来源已变化/);assert.equal(s.actor.snapshot().voters.length,0);
});
test('a live update during profile preparation suppresses a late fresh-looking user ID result',async t=>{
 const s=await fixture(t);let pending;s.transport.handlers.set('getMessage',q=>{pending=q;return null});const work=s.actor.user(s.scope,'user:1001');const rejected=assert.rejects(work);await until(()=>pending);s.transport.event({'@type':'updatePoll',poll:{...demoPolls()[1],can_get_voters:false}});s.transport.respond(pending,message());await rejected;assert.equal(s.actor.snapshot().voters.length,0);assert.equal(s.actor.snapshot().stale,true);
});
test('closing the source scope before a profile read returns cannot navigate or repopulate it',async t=>{
 const s=await fixture(t);let pending;s.transport.handlers.set('getMessage',q=>{pending=q;return null});const work=s.actor.user(s.scope,'user:1001'),rejected=assert.rejects(work);await until(()=>pending);s.actor.close(s.scope);s.transport.respond(pending,message());await rejected;assert.equal(s.actor.snapshot().chatId,0);assert.equal(s.actor.snapshot().voters.length,0);
});
test('backgrounding during profile preparation invalidates its authority even after immediate resume',async t=>{
 const s=await fixture(t);let pending;s.transport.handlers.set('getMessage',q=>{pending=q;return null});const work=s.actor.user(s.scope,'user:1001'),rejected=assert.rejects(work);await until(()=>pending);s.service.setVisible(false);s.service.setVisible(true);s.transport.respond(pending,message());await rejected;assert.equal(s.actor.snapshot().chatId,0);
});
test('profile preparation is exclusive with another profile selection and voter pagination',async t=>{
 const s=await fixture(t);let pending;s.transport.handlers.set('getMessage',q=>{pending=q;return null});const work=s.actor.user(s.scope,'user:1001');await until(()=>pending);await assert.rejects(s.actor.user(s.scope,'user:1002'));await assert.rejects(s.actor.more(s.scope),/等待/);s.transport.respond(pending,message());assert.equal(await work,1001);assert.equal(s.actor.snapshot().busy,false);
});
test('a caller-mutated snapshot cannot substitute another ID for the selected voter key',async t=>{
 const s=await fixture(t),snapshot=s.actor.snapshot();snapshot.voters[0].id=999999;snapshot.voters[0].key='user:999999';assert.equal(await s.actor.user(s.scope,'user:1001'),1001);await assert.rejects(s.actor.user(s.scope,'user:999999'));
});
test('profile preparation never adds contacts, starts chats or mutates votes/messages and stops with the actor',async t=>{
 const s=await fixture(t);assert.equal(await s.actor.user(s.scope,'user:1002'),1002);for(const type of ['addContact','createPrivateChat','setPollAnswer','sendMessage','stopPoll'])assert.equal(s.transport.calls(type).length,0);s.actor.stop();await assert.rejects(s.actor.user(s.scope,'user:1001'));
});
