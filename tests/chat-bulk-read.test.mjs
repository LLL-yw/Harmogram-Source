import test from 'node:test';
import assert from 'node:assert/strict';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {ChatStore} from '../entry/src/main/ets/core/ChatStore.ts';
import {ChatBulkRead} from '../entry/src/main/ets/core/ChatBulkRead.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
class Transport{requests=[];callback;start(cb){this.callback=cb;}send(payload){this.requests.push(JSON.parse(payload));}async stop(){this.callback=undefined;}reply(r,v){this.callback?.(JSON.stringify({...v,'@extra':r['@extra']}));}}
const chat=(id,unread=1,manual=false,list='chatListMain',last=100)=>({id,title:`Chat_${id}`,unread_count:unread,is_marked_as_unread:manual,last_message:last?{id:last}:null,positions:[{list:{'@type':list},order:`${1000+id}`} ]});
function setup(t){const transport=new Transport(),client=new TdClient(transport,2000),store=new ChatStore(),bulk=new ChatBulkRead(client,store);client.start();t.after(async()=>{bulk.stop();store.clear();await client.stop();});return {transport,store,bulk};}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('preview is read-only, scoped to loaded list/name and skips missing or pending last messages',t=>{
  const {transport,store,bulk}=setup(t);store.mergeChat(chat(1));store.mergeChat(chat(2,0,true));store.mergeChat(chat(3,2,false,'chatListArchive'));store.mergeChat(chat(4,2,false,'chatListMain',0));
  store.mergeChat({...chat(5),last_message:{id:10,sending_state:{'@type':'messageSendingStatePending'}}});
  const preview=bulk.prepare();assert.deepEqual([preview.count,preview.total,preview.skipped],[2,4,2]);assert.equal(transport.requests.length,0);
  assert.equal(bulk.prepare('archive').count,1);assert.equal(bulk.prepare('main','Chat_2').count,1);assert.throws(()=>bulk.prepare('unknown'));
});
test('confirm uses the captured message anchor and waits for updates instead of clearing newer counts locally',async t=>{
  const {transport,store,bulk}=setup(t);store.mergeChat(chat(1,3,false,'chatListMain',10485760));const preview=bulk.prepare();
  store.apply({'@type':'updateChatLastMessage',chat_id:1,last_message:{id:20971520},positions:[{list:{'@type':'chatListMain'},order:'99'}]});
  const job=bulk.confirm(preview.id),request=transport.requests[0];assert.equal(request['@type'],'viewMessages');assert.deepEqual(request.message_ids,[10485760]);assert.equal(request.force_read,true);assert.deepEqual(request.source,{'@type':'messageSourceChatList'});
  transport.reply(request,{'@type':'ok'});assert.deepEqual(await job,{total:1,submitted:1,failed:0,skipped:0});assert.equal(store.getChat(1).unreadCount,3);
  store.apply({'@type':'updateChatReadInbox',chat_id:1,unread_count:1,last_read_inbox_message_id:10485760});assert.equal(store.getChat(1).unreadCount,1);
});
test('manual-only target clears only the manual mark, preserving counts and outbound receipts',async t=>{
  const {transport,store,bulk}=setup(t);store.mergeChat({...chat(1,0,true),last_read_outbox_message_id:200});const preview=bulk.prepare(),job=bulk.confirm(preview.id),r=transport.requests[0];
  assert.equal(r['@type'],'toggleChatIsMarkedAsUnread');assert.equal(r.is_marked_as_unread,false);transport.reply(r,{'@type':'ok'});await job;
  assert.equal(store.getChat(1).isMarkedAsUnread,true);assert.equal(store.getChat(1).lastReadOutboxId,200);assert.equal(transport.requests.length,1);
});
test('a manual mark added after preview survives an older confirmation',async t=>{
  const {transport,store,bulk}=setup(t);store.mergeChat(chat(1,0,true));const preview=bulk.prepare();store.apply({'@type':'updateChatIsMarkedAsUnread',chat_id:1,is_marked_as_unread:false});store.apply({'@type':'updateChatIsMarkedAsUnread',chat_id:1,is_marked_as_unread:true});
  assert.deepEqual(await bulk.confirm(preview.id),{total:1,submitted:0,failed:0,skipped:1});assert.equal(transport.requests.length,0);assert.equal(store.getChat(1).isMarkedAsUnread,true);
});
test('a new manual mark during read RPC survives and target failure does not stop other chats',async t=>{
  const {transport,store,bulk}=setup(t);store.mergeChat(chat(1,1,true));store.mergeChat(chat(2));const preview=bulk.prepare(),job=bulk.confirm(preview.id);
  store.apply({'@type':'updateChatIsMarkedAsUnread',chat_id:1,is_marked_as_unread:true});
  for(const r of [...transport.requests])transport.reply(r,r.chat_id===2?{'@type':'error',code:500,message:'private'}:{'@type':'ok'});
  const result=await job;assert.equal(result.submitted,1);assert.equal(result.failed,1);assert.equal(transport.requests.filter(r=>r['@type']==='toggleChatIsMarkedAsUnread').length,0);
});
test('preview replacement, cancellation and consumed IDs cannot authorize later batches',async t=>{
  const {transport,store,bulk}=setup(t);store.mergeChat(chat(1));const old=bulk.prepare(),fresh=bulk.prepare();await assert.rejects(bulk.confirm(old.id));bulk.cancel(old.id);
  const job=bulk.confirm(fresh.id);assert.equal(bulk.confirm(fresh.id),job);assert.throws(()=>bulk.prepare());await assert.rejects(bulk.confirm(old.id));transport.reply(transport.requests[0],{'@type':'ok'});await job;
  await assert.rejects(bulk.confirm(fresh.id));const canceled=bulk.prepare();bulk.cancel(canceled.id);await assert.rejects(bulk.confirm(canceled.id));
});
test('batch capacity is 80 and RPC concurrency is bounded at four',async t=>{
  const {transport,store,bulk}=setup(t);for(let id=1;id<=85;id++)store.mergeChat(chat(id));const preview=bulk.prepare();assert.equal(preview.count,80);assert.equal(preview.total,85);assert.equal(preview.limited,true);
  const job=bulk.confirm(preview.id);assert.equal(transport.requests.length,4);let replied=0;
  while(replied<80){const page=transport.requests.slice(replied);assert.ok(page.length<=4&&page.length>0);for(const r of page)transport.reply(r,{'@type':'ok'});replied+=page.length;await tick();}
  assert.equal((await job).submitted,80);assert.equal(transport.requests.length,80);
});
test('chat moved out of the confirmed list is skipped without sending a read request',async t=>{
  const {transport,store,bulk}=setup(t);store.mergeChat(chat(1));const p=bulk.prepare();store.apply({'@type':'updateChatPosition',chat_id:1,position:{list:{'@type':'chatListMain'},order:'0'}});
  assert.equal((await bulk.confirm(p.id)).skipped,1);assert.equal(transport.requests.length,0);
});
test('stopping a batch prevents queued reads and later manual-flag changes',async t=>{
  const {transport,store,bulk}=setup(t);for(let id=1;id<=6;id++)store.mergeChat(chat(id,1,true));const p=bulk.prepare(),job=bulk.confirm(p.id);bulk.stop();for(const r of [...transport.requests])transport.reply(r,{'@type':'ok'});
  await assert.rejects(job,/连接已关闭/);assert.equal(transport.requests.length,4);assert.throws(()=>bulk.prepare());await assert.rejects(bulk.confirm(p.id));
});
test('offline read updates clear only the chosen list while manual flags and real unread counts stay distinct',async t=>{
  const service=new TelegramService(new TdClient(new DemoTransport()),{apiId:1,apiHash:'a'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();
  await service.unread.set(4,true);await service.archive.set(2,true);const main=service.bulkRead.prepare('main');assert.equal(main.count,1);await service.bulkRead.confirm(main.id);
  assert.equal(service.store.getChat(4).isMarkedAsUnread,false);assert.equal(service.store.getChat(2).unreadCount,3);
  const archived=service.bulkRead.prepare('archive');assert.equal(archived.count,1);await service.bulkRead.confirm(archived.id);assert.equal(service.store.getChat(2).unreadCount,0);
});
