import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {decodeReadDate,readDateLabel} from '../entry/src/main/ets/core/MessageReadDate.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
const id=314572800;
class Controlled extends DemoTransport {
 requests=[];handlers=new Map();callback;
 start(fn){this.callback=fn;super.start(fn)}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(!this.handlers.has(q['@type']))return super.send(payload);const r=this.handlers.get(q['@type'])(q);if(r)this.respond(q,r)}
 respond(q,r){this.callback(JSON.stringify({...r,'@extra':q['@extra']}))}
 calls(type){return this.requests.filter(q=>q['@type']===type)}
}
async function fixture(t){const transport=new Controlled(),service=new TelegramService(new TdClient(transport,1000),{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(4);return{transport,service,actions:service.actions};}
test('read-date variants distinguish unread, old and both privacy directions without a guessed date',()=>{
 for(const [type,kind]of [['Unread','unread'],['TooOld','old'],['UserPrivacyRestricted','peer-private'],['MyPrivacyRestricted','self-private']])assert.deepEqual(decodeReadDate({'@type':`messageReadDate${type}`},100),{kind,timestamp:0});assert.deepEqual(decodeReadDate({'@type':'messageReadDateRead',read_date:105},100),{kind:'read',timestamp:105});
});
test('read date refuses unknown constructors, missing/noninteger/negative/out-of-int32 and pre-send timestamps',()=>{
 for(const value of [undefined,0,-1,99,100.5,'105',2147483648,NaN,Infinity])assert.throws(()=>decodeReadDate({'@type':'messageReadDateRead',read_date:value},100),/时间无效/);assert.throws(()=>decodeReadDate({'@type':'futureReadDate',read_date:105},100),/未知/);
});
test('read-date labels use local seconds and never turn privacy or age restrictions into unread',()=>{
 assert.match(readDateLabel({kind:'read',timestamp:1791000000}),/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} · 本地时间$/);assert.equal(readDateLabel({kind:'unread',timestamp:0}),'对方尚未读取');for(const kind of ['old','peer-private','self-private'])assert.doesNotMatch(readDateLabel({kind,timestamp:0}),/尚未读取|1970/);
});
test('only settled outgoing messages in private chats with true capability expose read date',async t=>{
 const s=await fixture(t);assert.equal((await s.actions.inspect(4,id)).canGetReadDate,true);for(const[chat,message]of [[4,104857600],[1,id],[2,id]]){assert.equal((await s.actions.inspect(chat,message)).canGetReadDate,false);await assert.rejects(s.actions.readDate(chat,message),/暂不允许/);}assert.equal(s.transport.calls('getMessageReadDate').length,0);
});
test('successful read date binds exact message and freshly checks capability before and after the query',async t=>{
 const s=await fixture(t),before=s.transport.calls('getMessageProperties').length,result=await s.actions.readDate(4,id);assert.equal(result.kind,'read');assert.ok(result.timestamp>=s.service.store.listMessages(4).find(m=>m.id===id).date);const q=s.transport.calls('getMessageReadDate').at(-1);assert.equal(q.chat_id,4);assert.equal(q.message_id,id);assert.equal(s.transport.calls('getMessageProperties').length-before,2);
});
test('synthetic unread result stays unread and does not fabricate a timestamp',async t=>{
 const s=await fixture(t);s.transport.handlers.set('getMessageReadDate',()=>({'@type':'messageReadDateUnread'}));assert.deepEqual(await s.actions.readDate(4,id),{kind:'unread',timestamp:0});
});
test('all server privacy and age outcomes survive the fresh capability readback',async t=>{
 const s=await fixture(t);for(const [type,kind]of [['TooOld','old'],['UserPrivacyRestricted','peer-private'],['MyPrivacyRestricted','self-private']]){s.transport.handlers.set('getMessageReadDate',()=>({'@type':`messageReadDate${type}`}));assert.equal((await s.actions.readDate(4,id)).kind,kind);}
});
test('permission revocation during the date request rejects its successful-looking date',async t=>{
 const s=await fixture(t);let calls=0;s.transport.handlers.set('getMessageProperties',()=>({'@type':'messageProperties',can_get_read_date:++calls===1}));await assert.rejects(s.actions.readDate(4,id),/权限已变化/);assert.equal(s.transport.calls('getMessageReadDate').length,1);
});
test('a stale cached private kind cannot authorize a different fresh chat type or chat ID',async t=>{
 const s=await fixture(t);for(const chat of [{'@type':'chat',id:4,type:{'@type':'chatTypeSecret'}},{'@type':'chat',id:5,type:{'@type':'chatTypePrivate'}}]){s.transport.handlers.set('getChat',()=>chat);await assert.rejects(s.actions.readDate(4,id),/仅支持私聊/);}assert.equal(s.transport.calls('getMessageReadDate').length,0);
});
test('invalid target IDs are refused before any date query',async t=>{
 const s=await fixture(t);for(const [chat,message]of [[0,id],[4,-1],[4,NaN],[4,1.5]])await assert.rejects(s.actions.readDate(chat,message),/不可操作/);assert.equal(s.transport.calls('getMessageReadDate').length,0);
});
test('background gate refuses before dispatch and does not mutate the draft',async t=>{
 const s=await fixture(t);s.service.composer.change('read-date draft');s.service.setVisible(false);await assert.rejects(s.actions.readDate(4,id),/当前不能/);assert.equal(s.transport.calls('getMessageReadDate').length,0);assert.equal(s.service.composer.snapshot().text,'read-date draft');
});
test('going background during a request discards its result and does not retry',async t=>{
 const s=await fixture(t);let pending;s.transport.handlers.set('getMessageReadDate',q=>{pending=q;return null});const promise=s.actions.readDate(4,id),failure=assert.rejects(promise,/当前不能/);while(!pending)await delay(1);s.service.setVisible(false);s.transport.respond(pending,{'@type':'messageReadDateUnread'});await failure;s.service.setVisible(true);assert.equal(s.transport.calls('getMessageReadDate').length,1);
});
test('stopping actions during the request refuses the late result',async t=>{
 const s=await fixture(t);let pending;s.transport.handlers.set('getMessageReadDate',q=>{pending=q;return null});const promise=s.actions.readDate(4,id),failure=assert.rejects(promise,/连接已关闭/);while(!pending)await delay(1);s.actions.stop();s.transport.respond(pending,{'@type':'messageReadDateUnread'});await failure;
});
test('a background-and-resume roundtrip invalidates the old query but allows a fresh retry',async t=>{
 const s=await fixture(t);let pending;s.transport.handlers.set('getMessageReadDate',q=>{pending=q;return null});const failure=assert.rejects(s.actions.readDate(4,id),/当前不能/);while(!pending)await delay(1);s.service.setVisible(false);s.service.setVisible(true);s.transport.respond(pending,{'@type':'messageReadDateUnread'});await failure;s.transport.handlers.delete('getMessageReadDate');assert.equal((await s.actions.readDate(4,id)).kind,'read');assert.equal(s.transport.calls('getMessageReadDate').length,2);
});
test('deletion during the query is detected by the final exact-message readback',async t=>{
 const s=await fixture(t);s.transport.handlers.set('getMessageReadDate',()=>{s.transport.handlers.set('getMessage',()=>({'@type':'error',code:404,message:'deleted'}));return{'@type':'messageReadDateUnread'}});await assert.rejects(s.actions.readDate(4,id),/deleted/);
});
test('unknown date results are errors and cannot be displayed as unread',async t=>{
 const s=await fixture(t);s.transport.handlers.set('getMessageReadDate',()=>({'@type':'ok'}));await assert.rejects(s.actions.readDate(4,id),/未知/);
});
test('a detail query leaves message receipts, content, draft and read cursors unchanged',async t=>{
 const s=await fixture(t);s.service.composer.change('Detail_draft');await delay(30);const before=structuredClone(s.service.store.listMessages(4)),views=s.transport.calls('viewMessages').length;await s.actions.readDate(4,id);assert.deepEqual(s.service.store.listMessages(4),before);assert.equal(s.service.composer.snapshot().text,'Detail_draft');assert.equal(s.transport.calls('viewMessages').length,views);
});
