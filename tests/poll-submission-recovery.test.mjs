import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {ChatStore} from '../entry/src/main/ets/core/ChatStore.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {PollCreation} from '../entry/src/main/ets/core/PollCreation.ts';
import {PollSubmissionJournal} from '../entry/src/main/ets/core/PollSubmissionJournal.ts';
class Storage {
 rows=new Map();writes=[];reads=[];sequence=0;writeHook;readHook;
 async read(k){this.reads.push(k);return this.readHook?this.readHook(k):this.rows.get(k)}
 async write(k,v){this.writes.push({k,v});if(this.writeHook)return this.writeHook(k,v);this.rows.set(k,v)}
 async token(){return (++this.sequence).toString(16).padStart(32,'0')}
}
class Controlled extends DemoTransport {
 requests=[];handlers=new Map();callback;
 start(fn){this.callback=fn;super.start(fn)}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.handlers.has(q['@type'])){const value=this.handlers.get(q['@type'])(q);if(value===null)return;if(value!==undefined){this.respond(q,value);return}}super.send(payload)}
 respond(q,value){this.callback(JSON.stringify({...value,'@extra':q['@extra']}))}
 calls(type){return this.requests.filter(q=>q['@type']===type)}
}
async function fixture(t,storage=new Storage(),transport=new Controlled()){
 const client=new TdClient(transport,1500),journal=new PollSubmissionJournal(storage),service=new TelegramService(client,{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='},new ChatStore(),undefined,journal);
 t.after(()=>service.stop());await service.start();await service.loadChats();return {storage,transport,client,journal,service,actor:service.pollCreation};
}
async function ready(s,chat=8,actor=s.actor){await actor.open(chat);const scope=actor.snapshot().scope;actor.question(scope,'Private_recovery_question');actor.option(scope,0,'Private_answer_A');actor.option(scope,1,'Private_answer_B');await actor.prepare(scope);assert.equal(actor.snapshot().status,'review');return scope}
const records=s=>Array.from(s.storage.rows.values()).flatMap(v=>JSON.parse(v).markers);
async function until(check){for(let i=0;i<200;i++){if(check())return;await delay(1)}assert.fail('Expected asynchronous operation not reached')}
function recreated(t,s,now=Date.now){const actor=new PollCreation(s.client,s.service.store,()=>true,now,new PollSubmissionJournal(s.storage));t.after(()=>actor.stop());return actor}

test('production journal reserves before dispatch and clears only after a matching generated message',async t=>{
 const s=await fixture(t),scope=await ready(s);s.transport.handlers.set('sendMessage',()=>{assert.equal(records(s).length,1);return undefined});await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'created');assert.equal(s.transport.calls('sendMessage').length,1);assert.equal(s.storage.writes.length,2);assert.deepEqual(records(s),[]);
});
test('unknown synthetic outcome survives service recreation with no private question or automatic resend',async t=>{
 const s=await fixture(t),scope=await ready(s,14);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(records(s).length,1);const raw=Array.from(s.storage.rows.values()).join('');assert.doesNotMatch(raw,/Private_recovery_question|Private_answer/);
 const next=await fixture(t,s.storage);await next.actor.open(14);assert.equal(next.actor.snapshot().status,'unconfirmed');assert.equal(next.actor.snapshot().question,'');assert.deepEqual(next.actor.snapshot().options,['','']);assert.equal(next.transport.calls('sendMessage').length,0);await next.actor.acknowledge(next.actor.snapshot().scope);assert.equal(next.actor.snapshot().status,'editing');assert.deepEqual(records(next),[]);assert.equal(next.transport.calls('sendMessage').length,0);
});
test('read failures deny editing instead of substituting an empty journal',async t=>{
 const s=await fixture(t);s.storage.readHook=()=>{throw Error('locked storage')};await s.actor.open(8);assert.equal(s.actor.snapshot().permitted,false);assert.match(s.actor.snapshot().error,/locked storage/);assert.throws(()=>s.actor.question(s.actor.snapshot().scope,'Unsafe'));assert.equal(s.transport.calls('sendMessage').length,0);
});
test('failed write never dispatches and explicit acknowledgement still requires readable storage',async t=>{
 const s=await fixture(t),scope=await ready(s);s.storage.writeHook=()=>{throw Error('write failed')};await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.match(s.actor.snapshot().error,/尚未派发/);assert.equal(s.transport.calls('sendMessage').length,0);s.storage.readHook=()=>{throw Error('read failed')};await s.actor.acknowledge(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');s.storage.readHook=undefined;await s.actor.acknowledge(scope);assert.equal(s.actor.snapshot().status,'editing');assert.equal(s.actor.snapshot().question,'');
});
test('a write committed with lost acknowledgement remains fenced and needs a fresh explicit inspection',async t=>{
 const s=await fixture(t),scope=await ready(s);s.storage.writeHook=(k,v)=>{s.storage.rows.set(k,v);throw Error('reply lost')};await s.actor.confirm(scope);assert.equal(s.transport.calls('sendMessage').length,0);assert.equal(records(s).length,1);s.storage.writeHook=undefined;const writes=s.storage.writes.length;await s.actor.acknowledge(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.storage.writes.length,writes);assert.match(s.actor.snapshot().error,/重新读取/);await s.actor.acknowledge(scope);assert.equal(s.actor.snapshot().status,'editing');assert.deepEqual(records(s),[]);
});
test('background during durable reservation suppresses dispatch and preserves the committed marker',async t=>{
 const s=await fixture(t),scope=await ready(s);let release;s.storage.writeHook=(k,v)=>{s.storage.rows.set(k,v);return new Promise(resolve=>release=resolve)};const work=s.actor.confirm(scope);await until(()=>release);s.service.setVisible(false);release();await work;assert.equal(s.actor.snapshot().chatId,0);assert.equal(s.transport.calls('sendMessage').length,0);assert.equal(records(s).length,1);s.storage.writeHook=undefined;s.service.setVisible(true);await s.actor.open(8);assert.equal(s.actor.snapshot().status,'unconfirmed');
});
test('fresh permissions after durable write can stop dispatch without deleting the local fence',async t=>{
 const s=await fixture(t),scope=await ready(s);s.storage.writeHook=(k,v)=>{s.storage.rows.set(k,v);s.transport.handlers.set('getBasicGroup',()=>({'@type':'basicGroup',id:80,is_active:true,status:{'@type':'chatMemberStatusLeft'}}))};await s.actor.confirm(scope);assert.equal(s.transport.calls('sendMessage').length,0);assert.equal(records(s).length,1);assert.match(s.actor.snapshot().error,/尚未派发/);
});
test('confirmation TTL is rechecked after a slow durable write',async t=>{
 const s=await fixture(t);let now=100000;const actor=recreated(t,s,()=>now),scope=await ready(s,8,actor);s.storage.writeHook=(k,v)=>{s.storage.rows.set(k,v);now+=60001};await actor.confirm(scope);assert.equal(s.transport.calls('sendMessage').length,0);assert.equal(actor.snapshot().status,'unconfirmed');assert.equal(records(s).length,1);
});
test('a fresh account change before reservation closes the old scope and never uses cached meId',async t=>{
 const s=await fixture(t),scope=await ready(s);assert.equal(s.service.social.meId,1000);s.transport.handlers.set('getMe',()=>({'@type':'user',id:1001}));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().chatId,0);assert.equal(s.storage.writes.length,0);assert.equal(s.transport.calls('sendMessage').length,0);await s.actor.open(8);assert.equal(s.actor.snapshot().question,'');assert.equal(s.actor.snapshot().status,'editing');
});
test('account changes during reservation retain only the old owner fence and suppress late dispatch',async t=>{
 const s=await fixture(t),scope=await ready(s);s.storage.writeHook=(k,v)=>{s.storage.rows.set(k,v);s.transport.handlers.set('getMe',()=>({'@type':'user',id:1001}))};await s.actor.confirm(scope);assert.equal(s.actor.snapshot().chatId,0);assert.equal(s.transport.calls('sendMessage').length,0);assert.ok(Array.from(s.storage.rows.keys()).every(k=>k.endsWith('.demo.1000')));await s.actor.open(8);assert.equal(s.actor.snapshot().status,'editing');assert.equal(s.actor.snapshot().question,'');
});
test('invalid account readback never falls back to a cached or caller supplied account',async t=>{
 const s=await fixture(t);for(const user of [{'@type':'ok',id:1000},{'@type':'user',id:'1000'},{'@type':'user',id:0},{'@type':'user',id:Number.MAX_SAFE_INTEGER+1}]){s.transport.handlers.set('getMe',()=>user);await s.actor.open(8);assert.equal(s.actor.snapshot().permitted,false)}assert.equal(s.storage.reads.length,0);assert.equal(s.storage.writes.length,0);
});
test('a matching message whose fence clear fails stays unconfirmed and cannot be dispatched again',async t=>{
 const s=await fixture(t);await s.service.openChat(8);const scope=await ready(s);s.storage.writeHook=(k,v)=>{if(JSON.parse(v).markers.length===0)throw Error('clear failed');s.storage.rows.set(k,v)};await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.transport.calls('sendMessage').length,1);assert.equal(records(s).length,1);assert.ok(s.service.store.listMessages(8).some(m=>m.outgoing&&m.poll));await s.actor.acknowledge(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.transport.calls('sendMessage').length,1);s.storage.writeHook=undefined;await s.actor.acknowledge(scope);assert.equal(s.actor.snapshot().status,'editing');
});
test('asynchronous clear is exclusive and never restores a closed page from its late result',async t=>{
 const s=await fixture(t),scope=await ready(s,14);await s.actor.confirm(scope);let release;s.storage.writeHook=(k,v)=>{s.storage.rows.set(k,v);return new Promise(resolve=>release=resolve)};const clear=s.actor.acknowledge(scope);await until(()=>release);assert.equal(s.actor.snapshot().busy,true);assert.throws(()=>s.actor.acknowledge(scope));await assert.rejects(s.actor.open(8));s.actor.close(scope);release();await clear;assert.equal(s.actor.snapshot().chatId,0);assert.equal(s.actor.snapshot().busy,false);assert.equal(s.transport.calls('sendMessage').length,1);
});
test('a changed record is displayed for another explicit acknowledgement rather than clearing a new token',async t=>{
 const s=await fixture(t),scope=await ready(s,14);await s.actor.confirm(scope);const [k,raw]=Array.from(s.storage.rows.entries())[0],doc=JSON.parse(raw);doc.markers[0].token='f'.repeat(32);s.storage.rows.set(k,JSON.stringify(doc));const before=s.storage.writes.length;await s.actor.acknowledge(scope);assert.equal(s.storage.writes.length,before);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(records(s)[0].token,'f'.repeat(32));await s.actor.acknowledge(scope);assert.deepEqual(records(s),[]);
});
test('stopping after dispatch retains the fence even if a matching response arrives later',async t=>{
 const s=await fixture(t),scope=await ready(s);let held;s.transport.handlers.set('sendMessage',q=>{held=q;return null});const work=s.actor.confirm(scope);await until(()=>held);s.actor.stop();s.transport.respond(held,{'@type':'ok'});await work;assert.equal(records(s).length,1);const next=recreated(t,s);await next.open(8);assert.equal(next.snapshot().status,'unconfirmed');assert.equal(next.snapshot().question,'');assert.equal(s.transport.calls('sendMessage').length,1);
});
test('acknowledgement refuses account changes without clearing or displaying the old account draft',async t=>{
 const s=await fixture(t),scope=await ready(s,14);await s.actor.confirm(scope);s.transport.handlers.set('getMe',()=>({'@type':'user',id:1001}));await s.actor.acknowledge(scope);assert.equal(s.actor.snapshot().chatId,0);assert.equal(records(s).length,1);await s.actor.open(14);assert.equal(s.actor.snapshot().status,'editing');assert.equal(s.actor.snapshot().question,'');
});
test('ordinary text, reply, entities and another chat draft survive the uncertain/acknowledge flow',async t=>{
 const s=await fixture(t);await s.service.openChat(1);s.service.composer.change('Other_recovery_draft');await s.service.openChat(14);s.service.composer.change('Source_recovery_draft');s.service.composer.reply(s.service.store.listMessages(14)[0]);const before=s.service.composer.snapshot(),scope=await ready(s,14);await s.actor.confirm(scope);await s.actor.acknowledge(scope);const after=s.service.composer.snapshot();assert.equal(after.text,before.text);assert.equal(after.replyId,before.replyId);assert.deepEqual(after.entities,before.entities);await s.service.openChat(1);assert.equal(s.service.composer.snapshot().text,'Other_recovery_draft');assert.equal(s.transport.calls('sendMessage').length,1);
});
test('two competing durable actors can grant only one dispatch for the same account/chat',async t=>{
 const s=await fixture(t),other=recreated(t,s),firstScope=await ready(s,14),secondScope=await ready(s,14,other);await Promise.all([s.actor.confirm(firstScope),other.confirm(secondScope)]);assert.equal(s.transport.calls('sendMessage').length,1);assert.equal(records(s).length,1);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(other.snapshot().status,'unconfirmed');
});
test('namespace mode comes from the actual transport rather than a panel or cached account flag',async t=>{
 class LocalLiveFixture extends Controlled {synthetic=false}
 const storage=new Storage(),s=await fixture(t,storage,new LocalLiveFixture()),scope=await ready(s,14);await s.actor.confirm(scope);assert.equal(records(s).length,1);assert.ok(Array.from(storage.rows.keys()).every(k=>k.endsWith('.live.1000')));const demo=await fixture(t,storage);await demo.actor.open(14);assert.equal(demo.actor.snapshot().status,'editing');assert.equal(demo.actor.snapshot().question,'');
});
test('account changes after matching response cannot clear the previous account fence',async t=>{
 const s=await fixture(t),scope=await ready(s);s.transport.handlers.set('sendMessage',()=>{s.transport.handlers.set('getMe',()=>({'@type':'user',id:1001}));return undefined});await s.actor.confirm(scope);assert.equal(s.actor.snapshot().chatId,0);assert.equal(records(s).length,1);assert.equal(s.storage.writes.length,1);assert.equal(s.transport.calls('sendMessage').length,1);
});
test('a late persisted read from a replaced page cannot reopen its old chat or marker',async t=>{
 const s=await fixture(t),owner={mode:'demo',userId:1000};await s.journal.reserve(owner,8,1);let release,held=false;s.storage.readHook=k=>{if(!held){held=true;return new Promise(resolve=>release=()=>resolve(s.storage.rows.get(k)))}return s.storage.rows.get(k)};const old=s.actor.open(8);await until(()=>release);const next=s.actor.open(14);release();await Promise.all([old,next]);assert.equal(s.actor.snapshot().chatId,14);assert.equal(s.actor.snapshot().status,'editing');assert.equal(s.actor.snapshot().question,'');assert.equal(s.transport.calls('sendMessage').length,0);
});
test('local protection never adds journal, account or token fields to the outgoing TDLib request',async t=>{
 const s=await fixture(t),scope=await ready(s);await s.actor.confirm(scope);const request=s.transport.calls('sendMessage')[0];assert.deepEqual(Object.keys(request).sort(),['@extra','@type','chat_id','input_message_content','reply_to','topic_id']);assert.doesNotMatch(JSON.stringify(request),/harmogram\.poll-submission|createdAt|00000000000000000000000000000001/);assert.deepEqual(records(s),[]);
});
