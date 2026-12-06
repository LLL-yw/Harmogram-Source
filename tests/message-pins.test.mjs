import test from 'node:test';
import assert from 'node:assert/strict';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {ChatStore} from '../entry/src/main/ets/core/ChatStore.ts';
import {MessageActions} from '../entry/src/main/ets/core/MessageActions.ts';
import {MessagePins} from '../entry/src/main/ets/core/MessagePins.ts';
import {MessageSearch} from '../entry/src/main/ets/core/MessageSearch.ts';
import {messageRenderFingerprint} from '../entry/src/main/ets/core/Models.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
const msg=(id=10,pinned=false,chatId=1)=>({'@type':'message',chat_id:chatId,id,date:1,is_pinned:pinned,is_outgoing:false,content:{'@type':'messageText',text:{text:`M${id}`,entities:[]}}});
class Transport{
  requests=[];callback;allowed=true;pending=false;autoRead=true;
  start(cb){this.callback=cb;}send(payload){const r=JSON.parse(payload);this.requests.push(r);if(this.autoRead&&r['@type']==='getMessage')this.reply(r,{...msg(r.message_id,false,r.chat_id),sending_state:this.pending?{'@type':'messageSendingStatePending'}:null});if(this.autoRead&&r['@type']==='getMessageProperties')this.reply(r,{'@type':'messageProperties',can_be_pinned:this.allowed});}
  reply(r,v){this.callback?.(JSON.stringify({...v,'@extra':r['@extra']}));}emit(v){this.callback?.(JSON.stringify(v));}async stop(){this.callback=undefined;}
  calls(type){return this.requests.filter(r=>r['@type']===type);}
}
function setup(t,kind='group'){
  const transport=new Transport(),client=new TdClient(transport,2000),store=new ChatStore(),actions=new MessageActions(client,store),pins=new MessagePins(client,store,actions);
  client.start();client.subscribe(u=>store.apply(u));store.mergeChat({id:1,title:'Chat',type:kind==='private'?{'@type':'chatTypePrivate',user_id:2}:{'@type':'chatTypeBasicGroup',basic_group_id:2},positions:[{list:{'@type':'chatListMain'},order:'99'}]});store.touchWindow(1);store.mergeHistory(1,[msg()],store.currentRevision());
  t.after(async()=>{pins.stop();actions.stop();store.clear();await client.stop();});return {transport,client,store,pins};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('group pin defaults to silent, preserves exact scope and changes no local state before updates',async t=>{
  const {transport,store,pins}=setup(t),job=pins.set(1,10,true);await tick();const r=transport.calls('pinChatMessage')[0];assert.equal(r.disable_notification,true);assert.equal(r.only_for_self,false);assert.equal(r.message_id,10);
  transport.reply(r,{'@type':'ok'});await job;assert.equal(store.listMessages(1)[0].isPinned,false);transport.emit({'@type':'updateMessageIsPinned',chat_id:1,message_id:10,is_pinned:true});assert.equal(store.listMessages(1)[0].isPinned,true);
});
test('member notifications and private self-only scope are explicit and invalid combinations send no mutation',async t=>{
  const group=setup(t);const job=group.pins.set(1,10,true,true);await tick();const r=group.transport.calls('pinChatMessage')[0];assert.equal(r.disable_notification,false);group.transport.reply(r,{'@type':'ok'});await job;
  const priv=setup(t,'private'),self=priv.pins.set(1,10,true,false,true);await tick();const p=priv.transport.calls('pinChatMessage')[0];assert.equal(p.only_for_self,true);assert.equal(p.disable_notification,true);priv.transport.reply(p,{'@type':'ok'});await self;
  await assert.rejects(priv.pins.set(1,11,true,true));await assert.rejects(group.pins.set(1,11,true,false,true));assert.equal(priv.transport.calls('pinChatMessage').length,1);
});
test('fresh message capabilities and settled send state gate pin and unpin',async t=>{
  const {transport,pins}=setup(t);transport.allowed=false;await assert.rejects(pins.set(1,10,true));await assert.rejects(pins.set(1,10,false));transport.allowed=true;transport.pending=true;await assert.rejects(pins.set(1,10,true));assert.equal(transport.calls('pinChatMessage').length,0);assert.equal(transport.calls('unpinChatMessage').length,0);
  for(const id of [0,NaN,1.5])await assert.rejects(pins.set(1,id,true));
});
test('matching mutation shares flight, opposite intent cannot race and unpin is its own RPC',async t=>{
  const {transport,pins}=setup(t),job=pins.set(1,10,true);assert.equal(pins.set(1,10,true),job);await assert.rejects(pins.set(1,10,false),/正在更新/);await tick();transport.reply(transport.calls('pinChatMessage')[0],{'@type':'ok'});await job;
  const unpin=pins.set(1,10,false);await tick();const r=transport.calls('unpinChatMessage')[0];assert.equal(r.chat_id,1);assert.equal(r.message_id,10);transport.reply(r,{'@type':'ok'});await unpin;
});
test('a late pinned-bar snapshot cannot restore a message unpinned while loading',async t=>{
  const {transport,pins}=setup(t),watch=pins.watch(1),first=transport.calls('getChatPinnedMessage')[0];transport.emit({'@type':'updateMessageIsPinned',chat_id:1,message_id:10,is_pinned:false});transport.reply(first,msg(10,true));await watch;await tick();assert.equal(pins.snapshot().latest,undefined);
  const retry=transport.calls('getChatPinnedMessage')[1];assert.ok(retry);transport.reply(retry,{'@type':'error',code:404,message:'none'});await pins.refresh();assert.equal(pins.snapshot().error,'');
});
test('bar watch isolates other chats and returns snapshot copies',async t=>{
  const {transport,pins}=setup(t),one=pins.watch(1),first=transport.calls('getChatPinnedMessage')[0],two=pins.watch(2),second=transport.calls('getChatPinnedMessage')[1];
  transport.reply(second,msg(20,true,2));await two;transport.reply(first,msg(10,true));await one;assert.equal(pins.snapshot().latest.id,20);pins.snapshot().latest.text='mutated';assert.equal(pins.snapshot().latest.text,'M20');
});
test('404 means no pinned message, transient bar errors are retryable and raw server text stays private',async t=>{
  const {transport,pins}=setup(t),job=pins.watch(1);transport.reply(transport.calls('getChatPinnedMessage')[0],{'@type':'error',code:404,message:'none'});await job;assert.equal(pins.snapshot().latest,undefined);assert.equal(pins.snapshot().error,'');
  const retry=pins.refresh();transport.reply(transport.calls('getChatPinnedMessage')[1],{'@type':'error',code:500,message:'private'});await retry;assert.ok(!pins.snapshot().error.includes('private'));assert.ok(pins.snapshot().error);
});
test('message pin updates survive an older history snapshot and participate in row fingerprints',t=>{
  const {store}=setup(t),revision=store.currentRevision();store.apply({'@type':'updateMessageIsPinned',chat_id:1,message_id:20,is_pinned:false});store.mergeHistory(1,[msg(20,true)],revision);assert.equal(store.listMessages(1).find(m=>m.id===20).isPinned,false);
  const before=messageRenderFingerprint(store.listMessages(1)[0]);store.apply({'@type':'updateMessageIsPinned',chat_id:1,message_id:10,is_pinned:true});assert.notEqual(messageRenderFingerprint(store.listMessages(1)[0]),before);
});
test('pinned search uses chat scope, exact server cursor, edit/delete isolation and late-unpin protection',async t=>{
  const {transport,client,pins}=setup(t),job=pins.openList(1),r=transport.calls('searchChatMessages')[0];assert.deepEqual(r.filter,{'@type':'searchMessagesFilterPinned'});assert.equal(r.query,'');
  transport.emit({'@type':'updateMessageIsPinned',chat_id:1,message_id:10,is_pinned:false});transport.reply(r,{'@type':'foundChatMessages',messages:[msg(10,true),msg(20,true)],total_count:3,next_from_message_id:5});await job;assert.deepEqual(pins.listSnapshot().results.map(m=>m.id),[20]);
  const more=pins.more(),next=transport.calls('searchChatMessages')[1];assert.equal(next.from_message_id,5);transport.emit({'@type':'updateDeleteMessages',chat_id:1,message_ids:[30],is_permanent:true});transport.reply(next,{'@type':'foundChatMessages',messages:[msg(30,true),msg(40,true)],total_count:3,next_from_message_id:0});await more;assert.deepEqual(pins.listSnapshot().results.map(m=>m.id),[20,40]);
  const search=new MessageSearch(client);t.after(()=>search.stop());await assert.rejects(search.search('',0,{kind:'pinned',chatType:'all',minDate:0,maxDate:0}));
});
test('stop after fresh properties but before pin completion blocks late state and later requests',async t=>{
  const {transport,pins}=setup(t),job=pins.set(1,10,true);await tick();const r=transport.calls('pinChatMessage')[0];pins.stop();transport.reply(r,{'@type':'ok'});await assert.rejects(job,/连接已关闭/);await assert.rejects(pins.set(1,10,true));await assert.rejects(pins.watch(1));
});
test('offline pinned list paginates and unpin updates bar, history badge and list without touching drafts',async t=>{
  const service=new TelegramService(new TdClient(new DemoTransport()),{apiId:1,apiHash:'a'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(2);await service.messagePins.refresh();service.composer.change('Pin_draft');assert.equal(service.messagePins.snapshot().latest.id,300*1048576);
  await service.messagePins.openList(2);assert.equal(service.messagePins.listSnapshot().results.length,2);await service.messagePins.more();assert.equal(service.messagePins.listSnapshot().results.length,3);
  await service.messagePins.set(2,300*1048576,false);await service.messagePins.refresh();assert.equal(service.messagePins.snapshot().latest.id,200*1048576);assert.equal(service.messagePins.listSnapshot().results.length,2);assert.equal(service.store.listMessages(2).find(m=>m.id===300*1048576).isPinned,false);assert.equal(service.composer.snapshot().text,'Pin_draft');
});
test('readonly group can browse and locate pinned history outside the initial window without gaining pin permission',async t=>{
  const service=new TelegramService(new TdClient(new DemoTransport()),{apiId:1,apiHash:'a'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(3);await service.messagePins.refresh();assert.ok(!service.store.listMessages(3).some(m=>m.id===10*1048576));
  await service.messagePins.openList(3);await service.messagePins.more();assert.equal(service.messagePins.listSnapshot().results.length,3);await service.openSearchResult(3,10*1048576);assert.ok(service.store.listMessages(3).some(m=>m.id===10*1048576));await assert.rejects(service.messagePins.set(3,10*1048576,true));
});
