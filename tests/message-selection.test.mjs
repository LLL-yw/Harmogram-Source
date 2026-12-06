import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';

const ids=[100,200,300].map(id=>id*1048576);
class ControlledDemo extends DemoTransport {
  requests=[]; handlers=new Map(); callback;
  start(callback){this.callback=callback;super.start(callback);}
  send(payload){const request=JSON.parse(payload);this.requests.push(request);const handler=this.handlers.get(request['@type']);if(!handler){super.send(payload);return;}const value=handler(request);if(value)this.respond(request,value);}
  emit(value){this.callback?.(JSON.stringify(value));}
  respond(request,value){this.emit({...value,'@extra':request['@extra']});}
  calls(type){return this.requests.filter(request=>request['@type']===type);}
}
const props=fields=>({'@type':'messageProperties',can_be_copied:true,can_be_forwarded:true,can_be_deleted_only_for_self:true,can_be_deleted_for_all_users:true,...fields});
const raw=(id,chatId=1,text=`text ${id}`)=>({'@type':'message',chat_id:chatId,id,date:1,is_outgoing:false,sending_state:null,content:{'@type':'messageText',text:{text,entities:[]}}});
async function fixture(t){
  const transport=new ControlledDemo(),service=new TelegramService(new TdClient(transport,500),{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});
  t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(1);
  return {transport,service,selection:service.selection,store:service.store};
}
function choose(selection){selection.enter(1,ids[2]);selection.toggle(1,ids[0]);selection.toggle(1,ids[1]);}

test('selection is chat-bound, sorted, bounded, copied and excludes pending messages',async t=>{
  const {selection,store}=await fixture(t);choose(selection);const snapshot=selection.snapshot();assert.deepEqual(snapshot.ids,ids);snapshot.ids.pop();assert.equal(selection.snapshot().ids.length,3);
  assert.throws(()=>selection.toggle(2,ids[0]),/会话已切换/);selection.clear();
  for(let i=1;i<=101;i++)store.mergeSent(raw(i));selection.enter(1,1);for(let i=2;i<=100;i++)selection.toggle(1,i);
  assert.throws(()=>selection.toggle(1,101),/100/);assert.equal(selection.snapshot().ids.length,100);
  store.mergeSent({...raw(102),sending_state:{'@type':'messageSendingStatePending'}});assert.throws(()=>selection.enter(1,102),/发送成功/);
  assert.equal(selection.snapshot().ids.length,100);
});
test('preparation intersects permissions and public plan mutation cannot widen the commit',async t=>{
  const {selection,transport}=await fixture(t);choose(selection);
  transport.handlers.set('getMessageProperties',r=>props({can_be_forwarded:r.message_id!==ids[1],can_be_copied:r.message_id!==ids[0]}));
  const plan=await selection.prepare();assert.equal(plan.count,3);assert.equal(plan.canForward,false);assert.equal(plan.canCopy,false);assert.equal(plan.canDeleteAll,true);
  plan.canForward=true;plan.ids.length=0;await assert.rejects(selection.forward(plan.id,2),/不能全部转发/);assert.equal(transport.calls('forwardMessages').length,0);
});
test('bulk copy rechecks fresh content, respects protected text, chronological order and one-use confirmation',async t=>{
  const {selection,transport}=await fixture(t);choose(selection);let plan=await selection.prepare();
  transport.handlers.set('getMessage',r=>raw(r.message_id,1,`fresh ${r.message_id}`));
  assert.equal(await selection.copy(plan.id),ids.map(id=>`fresh ${id}`).join('\n\n'));await assert.rejects(selection.copy(plan.id),/已变化/);
  plan=await selection.prepare();transport.handlers.set('getMessageProperties',()=>props({can_be_copied:false}));await assert.rejects(selection.copy(plan.id),/权限或文字已变化/);
  assert.equal(selection.snapshot().ids.length,3);
});
test('media copy uses captions only and unsupported/empty/over-budget contents disable copy',async t=>{
  const {selection,transport}=await fixture(t);selection.enter(1,ids[0]);
  transport.handlers.set('getMessage',r=>({...raw(r.message_id),content:{'@type':'messageDocument',document:{document:{id:99},file_name:'private.bin'},caption:{text:'caption',entities:[]}}}));
  let plan=await selection.prepare();assert.equal(plan.canCopy,true);assert.equal(await selection.copy(plan.id),'caption');
  transport.handlers.set('getMessage',r=>({...raw(r.message_id),content:{'@type':'messageSticker'}}));assert.equal((await selection.prepare()).canCopy,false);
  transport.handlers.set('getMessage',r=>raw(r.message_id,1,'a'.repeat(65537)));assert.equal((await selection.prepare()).canCopy,false);
});
test('bulk delete rechecks all permissions, sends one fixed batch and waits for store updates',async t=>{
  const {selection,transport,store}=await fixture(t);choose(selection);transport.handlers.set('getMessageProperties',()=>props());
  let plan=await selection.prepare();transport.handlers.set('getMessageProperties',r=>props({can_be_deleted_for_all_users:r.message_id!==ids[1]}));
  await assert.rejects(selection.remove(plan.id,true),/权限已变化/);assert.equal(transport.calls('deleteMessages').length,0);
  transport.handlers.set('getMessageProperties',()=>props());transport.handlers.set('deleteMessages',()=>({'@type':'ok'}));plan=await selection.prepare();await selection.remove(plan.id,false);
  assert.deepEqual(transport.calls('deleteMessages').at(-1).message_ids,ids);assert.equal(transport.calls('deleteMessages').at(-1).revoke,false);
  assert.equal(store.listMessages(1).length,3);assert.equal(selection.snapshot().ids.length,0);
});
test('fresh supergroup/secret deletion semantics prevent silent self-to-all escalation',async t=>{
  const {selection,transport}=await fixture(t);selection.enter(1,ids[0]);const plan=await selection.prepare();
  transport.handlers.set('getChat',()=>({'@type':'chat',id:1,type:{'@type':'chatTypeSupergroup',supergroup_id:8,is_channel:false}}));
  await assert.rejects(selection.remove(plan.id,false),/所有成员生效/);assert.equal(transport.calls('deleteMessages').length,0);
});
test('changing selection or deleting selected messages invalidates confirmation without losing other selected IDs',async t=>{
  const {selection,transport,store}=await fixture(t);choose(selection);let plan=await selection.prepare();selection.toggle(1,ids[2]);
  await assert.rejects(selection.remove(plan.id,false),/已变化/);plan=await selection.prepare();store.apply({'@type':'updateDeleteMessages',chat_id:1,message_ids:[ids[0]],is_permanent:true});
  store.flush();assert.deepEqual(selection.snapshot().ids,[ids[1]]);await assert.rejects(selection.remove(plan.id,false),/已变化/);assert.equal(transport.calls('deleteMessages').length,0);
});
test('preflight has four workers, drains failures before unlocking and freezes toggles',async t=>{
  const {selection,transport,store}=await fixture(t);for(let id=1;id<=12;id++)store.mergeSent(raw(id));selection.enter(1,1);for(let id=2;id<=12;id++)selection.toggle(1,id);
  const waiting=[];transport.handlers.set('getMessage',request=>raw(request.message_id));transport.handlers.set('getMessageProperties',request=>{waiting.push(request);});
  const preparing=selection.prepare();await delay(10);assert.equal(waiting.length,4);assert.throws(()=>selection.toggle(1,1),/正在处理/);
  transport.respond(waiting[0],{'@type':'error',code:403,message:'permission denied'});await delay(10);assert.equal(selection.snapshot().busy,true);
  waiting.slice(1).forEach(request=>transport.respond(request,props()));await assert.rejects(preparing,/permission denied/);
  assert.equal(selection.snapshot().busy,false);assert.equal(waiting.length,4);
});
test('clearing during preflight isolates late replies and never submits a bulk request',async t=>{
  const {selection,transport}=await fixture(t);choose(selection);const waiting=[];transport.handlers.set('getMessageProperties',request=>{waiting.push(request);});
  const preparing=selection.prepare();await delay(10);selection.clear();waiting.forEach(request=>transport.respond(request,props()));await assert.rejects(preparing,/已关闭|切换/);
  assert.deepEqual(selection.snapshot(),{chatId:0,ids:[],busy:false});assert.equal(transport.calls('forwardMessages').length,0);
});
test('offline bulk forward preserves chronological order, original source and both chat drafts',async t=>{
  const {selection,service,store,transport}=await fixture(t);service.composer.change('source draft');choose(selection);const originals=store.listMessages(1).map(message=>message.text);
  const plan=await selection.prepare(),result=await selection.forward(plan.id,2);assert.deepEqual(result,{accepted:3,failed:0,uncertain:0});assert.deepEqual(transport.calls('forwardMessages').at(-1).message_ids,ids);
  assert.equal(selection.snapshot().ids.length,0);assert.equal(service.composer.snapshot().text,'source draft');
  await service.openChat(2);assert.deepEqual(store.listMessages(2).slice(-3).map(message=>message.text),originals);assert.ok(store.listMessages(2).slice(-3).every(message=>message.forwardLabel));
});
test('partial/null/failed/invalid forward results retain only unaccepted source selection and never auto-retry',async t=>{
  const {selection,transport,store}=await fixture(t);choose(selection);transport.handlers.set('forwardMessages',()=>({'@type':'messages',messages:[raw(900,2),null,raw(902,3)]}));
  let plan=await selection.prepare();assert.deepEqual(await selection.forward(plan.id,2),{accepted:1,failed:1,uncertain:1});assert.deepEqual(selection.snapshot().ids,ids.slice(1));assert.equal(store.listMessages(3).length,0);
  await assert.rejects(selection.forward(plan.id,2),/已变化/);assert.equal(transport.calls('forwardMessages').length,1);
  transport.handlers.set('forwardMessages',()=>({'@type':'messages',messages:[{...raw(903,2),sending_state:{'@type':'messageSendingStateFailed'}},raw(904,2)]}));
  plan=await selection.prepare();assert.deepEqual(await selection.forward(plan.id,2),{accepted:1,failed:1,uncertain:0});assert.deepEqual(selection.snapshot().ids,[ids[1]]);
});
test('invalid targets, malformed results, closure and secret destinations cannot become blind retransmissions',async t=>{
  const {selection,transport,service}=await fixture(t);choose(selection);let plan=await selection.prepare();await assert.rejects(selection.forward(plan.id,0),/目标/);
  transport.handlers.set('getChat',request=>({'@type':'chat',id:request.chat_id,type:{'@type':'chatTypeSecret'}}));await assert.rejects(selection.forward(plan.id,2),/加密聊天/);assert.equal(transport.calls('forwardMessages').length,0);
  transport.handlers.delete('getChat');plan=await selection.prepare();transport.handlers.set('forwardMessages',()=>({'@type':'messages',messages:[]}));await assert.rejects(selection.forward(plan.id,2),/重试可能重复/);
  await assert.rejects(selection.forward(plan.id,2),/已变化/);assert.equal(transport.calls('forwardMessages').length,1);await service.stop();await assert.rejects(selection.prepare(),/连接已关闭/);
});
