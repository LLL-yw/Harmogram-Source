import test from 'node:test';
import assert from 'node:assert/strict';
import {ContentExports} from '../entry/src/main/ets/core/ContentExports.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {ChatStore} from '../entry/src/main/ets/core/ChatStore.ts';
import {decodeMessage,messageRenderFingerprint} from '../entry/src/main/ets/core/Models.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
class Transport {
  callback; requests=[]; handlers=new Map();
  start(callback){this.callback=callback;}
  send(payload){const request=JSON.parse(payload);this.requests.push(request);const response=this.handlers.get(request['@type'])?.(request);if(response)this.respond(request,response);}
  respond(request,response){this.callback?.(JSON.stringify({...response,'@extra':request['@extra']}));}
  async stop(){this.callback=undefined;}
}
const raw=fields=>({'@type':'message',id:123,chat_id:1,date:1,is_outgoing:false,sending_state:null,can_be_saved:true,
  content:{'@type':'messageDocument',document:{document:{id:99},file_name:'test.txt'},caption:{text:'caption',entities:[]}},...fields});
function fixture(t){const transport=new Transport(),client=new TdClient(transport,500);client.start();transport.handlers.set('getMessage',()=>raw());transport.handlers.set('getMessageProperties',()=>({'@type':'messageProperties',can_be_saved:true}));transport.handlers.set('getChat',()=>({'@type':'chat',id:1,has_protected_content:false}));const exports=new ContentExports(client);t.after(async()=>{exports.stop();await client.stop();});return {transport,exports};}
test('save guard checks exact original message, properties and chat without starting any file export',async t=>{
  const {transport,exports}=fixture(t);await exports.requireSave(1,123,99);assert.deepEqual(transport.requests.map(r=>r['@type']),['getMessage','getMessageProperties','getChat']);
  await exports.requireSave(1,123,99);assert.equal(transport.requests.length,6);
});
test('chat protection, either participant protection and unknown permission fail closed',async t=>{
  const {transport,exports}=fixture(t);for(const field of ['has_protected_content_by_current_user','has_protected_content_by_other_user']){transport.handlers.set('getMessageProperties',()=>({'@type':'messageProperties',can_be_saved:true,[field]:true}));await assert.rejects(exports.requireSave(1,123,99),/受保护/);}
  transport.handlers.set('getMessageProperties',()=>({'@type':'messageProperties',can_be_saved:true}));transport.handlers.set('getChat',()=>({'@type':'chat',id:1,has_protected_content:true}));await assert.rejects(exports.requireSave(1,123,99),/受保护/);
  transport.handlers.set('getChat',()=>({'@type':'chat',id:1}));await assert.rejects(exports.requireSave(1,123,99),/不可确认/);
});
test('permission changes between picker precheck and final check revoke export without reusing approval',async t=>{
  const {transport,exports}=fixture(t);await exports.requireSave(1,123,99);transport.handlers.set('getMessageProperties',()=>({'@type':'messageProperties',can_be_saved:false}));await assert.rejects(exports.requireSave(1,123,99),/不允许保存/);
  transport.handlers.set('getMessageProperties',()=>({'@type':'messageProperties',can_be_saved:true}));transport.handlers.set('getMessage',()=>raw({can_be_saved:false}));await assert.rejects(exports.requireSave(1,123,99),/不允许保存/);
});
test('stale message/file identity, self destruct, ephemeral and unsettled media never pass',async t=>{
  const {transport,exports}=fixture(t);for(const fields of [{id:124},{chat_id:2},{self_destruct_type:{'@type':'messageSelfDestructTypeImmediately'}},{ephemeral_content:{'@type':'ephemeralMessage'}},{sending_state:{'@type':'messageSendingStatePending'}}]){transport.handlers.set('getMessage',()=>raw(fields));await assert.rejects(exports.requireSave(1,123,99),/已变化/);}
  transport.handlers.set('getMessage',()=>raw());await assert.rejects(exports.requireSave(1,123,100),/已变化/);
});
test('missing context and stopped or late permission responses cannot authorize saving',async t=>{
  const {transport,exports}=fixture(t);await assert.rejects(exports.requireSave(0,123,99),/缺少/);assert.equal(transport.requests.length,0);let pending;transport.handlers.set('getChat',request=>{pending=request;});const checking=exports.requireSave(1,123,99);exports.stop();transport.respond(pending,{'@type':'chat',id:1,has_protected_content:false});await assert.rejects(checking,/已关闭/);await assert.rejects(exports.requireSave(1,123,99),/已关闭/);
});
test('media sources stay bound to the message and live/history edits preserve permission while public copies cannot mutate it',()=>{
  const message=decodeMessage(raw());assert.deepEqual([message.media.sourceChatId,message.media.sourceMessageId,message.media.canSave],[1,123,true]);assert.equal(decodeMessage(raw({can_be_saved:undefined})).media.canSave,false);
  assert.notEqual(messageRenderFingerprint(message),messageRenderFingerprint({...message,canSave:false}));const store=new ChatStore();store.touchWindow(1);store.mergeSent(raw());
  store.apply({'@type':'updateMessageContent',chat_id:1,message_id:123,new_content:raw().content});store.mergeHistory(1,[raw()],store.currentRevision());const copy=store.listMessages(1)[0];assert.deepEqual([copy.media.sourceChatId,copy.media.sourceMessageId,copy.media.canSave],[1,123,true]);copy.media.sourceMessageId=999;assert.equal(store.listMessages(1)[0].media.sourceMessageId,123);store.flush();
});
test('chat protection updates restrict loaded media and removing chat protection restores only original message permission',()=>{
  const store=new ChatStore();store.mergeChat({'@type':'chat',id:1,title:'test',type:{'@type':'chatTypePrivate',user_id:2},has_protected_content:false});store.touchWindow(1);store.mergeSent(raw());
  store.apply({'@type':'updateChatHasProtectedContent',chat_id:1,has_protected_content:true});assert.equal(store.getChat(1).hasProtectedContent,true);assert.equal(store.listMessages(1)[0].media.canSave,false);
  store.apply({'@type':'updateChatHasProtectedContent',chat_id:1,has_protected_content:false});assert.equal(store.listMessages(1)[0].media.canSave,true);store.mergeSent(raw({id:124,can_be_saved:false}));assert.equal(store.listMessages(1).find(m=>m.id===124).media.canSave,false);store.flush();
});
class RecordingDemo extends DemoTransport {
  requests=[];
  send(payload){this.requests.push(JSON.parse(payload));super.send(payload);}
}
test('offline protected photo stays viewable but cannot copy/forward/export; ordinary library media has independent source permission',async t=>{
  const transport=new RecordingDemo({download:async()=>'/demo'}),service=new TelegramService(new TdClient(transport,1000),{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(2);
  const photo=service.store.listMessages(2).find(m=>m.id===400*1048576);assert.equal(photo.media.file.id,101);assert.equal(photo.media.canSave,false);const actions=await service.actions.inspect(2,photo.id);assert.equal(actions.canCopy,false);assert.equal(actions.canForward,false);await assert.rejects(service.actions.forward(2,photo.id,4),/不允许转发/);await assert.rejects(service.exports.requireSave(2,photo.id,101),/受保护/);
  service.selection.enter(2,photo.id);const plan=await service.selection.prepare();assert.equal(plan.canCopy,false);assert.equal(plan.canForward,false);await assert.rejects(service.selection.copy(plan.id),/不能全部复制/);
  await service.exports.requireSave(2,707*1048576,107);await service.library.open(2,'photo');const state=service.library.snapshot();assert.ok(state.items.every(m=>m.media.sourceChatId===2&&m.media.sourceMessageId===m.id));assert.ok(state.items.some(m=>m.media.canSave===true));assert.equal(transport.requests.filter(r=>r['@type']==='forwardMessages').length,0);
});
