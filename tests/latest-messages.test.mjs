import test from 'node:test';
import assert from 'node:assert/strict';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
const config={apiId:1,apiHash:'a'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='};
const msg=(id,text=`Message_${id}`,chat=1)=>({'@type':'message',id,chat_id:chat,date:1,is_outgoing:false,content:{'@type':'messageText',text:{'@type':'formattedText',text,entities:[]}}});
class Transport {
  callback; requests=[]; hold=false;
  start(callback){this.callback=callback;}
  send(payload){const request=JSON.parse(payload);this.requests.push(request);
    let response={'@type':'ok'};
    if(request['@type']==='getAuthorizationState') response={'@type':'authorizationStateReady'};
    if(request['@type']==='getMe') response={'@type':'user',id:1000,first_name:'Me'};
    if(request['@type']==='getChat') response={'@type':'chat',id:request.chat_id,draft_message:null};
    if(request['@type']==='getChatHistory'){if(this.hold)return;response={'@type':'messages',messages:[msg(20),msg(19)]};}
    this.reply(request,response);
  }
  reply(request,value){this.callback?.(JSON.stringify({...value,'@extra':request['@extra']}));}
  async stop(){this.callback=undefined;}
  histories(){return this.requests.filter(r=>r['@type']==='getChatHistory');}
}
async function setup(t,max=300){const transport=new Transport(),service=new TelegramService(new TdClient(transport,2000),config,new ChatStore(max));
  t.after(()=>service.stop());await service.start();service.store.mergeChat({id:1,title:'Chat',type:{'@type':'chatTypePrivate',user_id:1000},positions:[{list:{'@type':'chatListMain'},order:'99'}]});
  await service.openChat(1);transport.hold=true;return {transport,service};}
test('return latest uses zero-anchor RPC, shares flight and keeps composer state without reopening chat',async t=>{
  const {transport,service}=await setup(t);service.composer.change('Draft_keep');const before=transport.requests.length,job=service.returnToLatest();
  assert.equal(service.returnToLatest(),job);assert.equal(service.loadHistory(),job);
  const request=transport.histories().at(-1);assert.equal(request.from_message_id,0);assert.equal(request.offset,0);assert.equal(request.limit,40);assert.equal(request.only_local,false);
  assert.equal(service.history.loading,true);transport.reply(request,{'@type':'messages',messages:[msg(40),msg(39)]});await job;
  assert.deepEqual(service.store.listMessages(1).map(m=>m.id),[39,40]);assert.equal(service.composer.snapshot().text,'Draft_keep');
  assert.ok(transport.requests.slice(before).every(r=>!['openChat','closeChat'].includes(r['@type'])));
});
test('a late older page cannot rewind latest window or its next actual anchor',async t=>{
  const {transport,service}=await setup(t),older=service.loadHistory(),oldRequest=transport.histories().at(-1),latest=service.returnToLatest(),newRequest=transport.histories().at(-1);
  transport.reply(newRequest,{'@type':'messages',messages:[msg(60),msg(50)]});await latest;
  transport.reply(oldRequest,{'@type':'messages',messages:[msg(10)]});await older;
  assert.deepEqual(service.store.listMessages(1).map(m=>m.id),[50,60]);
  const next=service.loadHistory(),request=transport.histories().at(-1);assert.equal(request.from_message_id,50);transport.reply(request,{'@type':'messages',messages:[]});await next;
});
test('latest snapshot preserves newer live messages, edits and deletions received while loading',async t=>{
  const {transport,service}=await setup(t),job=service.returnToLatest(),request=transport.histories().at(-1);
  service.store.apply({'@type':'updateNewMessage',message:msg(100,'Live')});
  service.store.apply({'@type':'updateMessageContent',chat_id:1,message_id:20,new_content:{'@type':'messageText',text:{text:'Edited'}}});
  service.store.apply({'@type':'updateDeleteMessages',chat_id:1,message_ids:[21],is_permanent:true});
  transport.reply(request,{'@type':'messages',messages:[msg(21),msg(20,'Stale'),msg(22)]});await job;
  assert.deepEqual(service.store.listMessages(1).map(m=>[m.id,m.text]),[[20,'Edited'],[22,'Message_22'],[100,'Live']]);
});
test('switching chat cancels late latest completion without repopulating the old window',async t=>{
  const {transport,service}=await setup(t),job=service.returnToLatest(),request=transport.histories().at(-1);
  const opening=service.openChat(2),second=transport.histories().at(-1);transport.reply(second,{'@type':'messages',messages:[msg(200,'Chat2',2)]});await opening;
  transport.reply(request,{'@type':'messages',messages:[msg(99)]});await assert.rejects(job,/跳转已取消/);
  assert.equal(service.store.listMessages(1).some(m=>m.id===99),false);assert.equal(service.store.listMessages(2)[0].id,200);
});
test('malformed/error latest response keeps the old window and draft and remains retryable',async t=>{
  const {transport,service}=await setup(t);service.composer.change('Keep_on_error');
  for(const response of [{'@type':'messages',messages:null},{'@type':'error',code:500,message:'private-error'}]){
    const job=service.returnToLatest();transport.reply(transport.histories().at(-1),response);await assert.rejects(job,e=>!e.message.includes('private'));
    assert.equal(service.history.loading,false);assert.deepEqual(service.store.listMessages(1).map(m=>m.id),[19,20]);assert.equal(service.composer.snapshot().text,'Keep_on_error');
  }
  const retry=service.returnToLatest();transport.reply(transport.histories().at(-1),{'@type':'messages',messages:[]});await retry;assert.equal(service.history.exhausted,true);
  service.closeChat();await assert.rejects(service.returnToLatest(),/先打开/);
});
test('return latest can leave a full old window and recover older pagination capacity',async t=>{
  const {transport,service}=await setup(t,3);service.store.mergeHistory(1,[msg(10)],service.store.currentRevision());service.history.limited=true;
  const job=service.returnToLatest();transport.reply(transport.histories().at(-1),{'@type':'messages',messages:[msg(100),msg(99)]});await job;
  assert.equal(service.history.limited,false);assert.equal(service.history.exhausted,false);assert.equal(service.store.messageCount(1),2);
});
test('offline old search result returns to the real latest server window and keeps draft/reply state',async t=>{
  const service=new TelegramService(new TdClient(new DemoTransport()),config);t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(3);
  const latestIds=service.store.listMessages(3).map(m=>m.id);await service.openSearchResult(3,10*1048576);
  service.composer.change('Search_draft');service.composer.reply({id:10*1048576,chatId:3,text:'Old',outgoing:false,state:'sent',date:1});
  await service.returnToLatest();assert.deepEqual(service.store.listMessages(3).map(m=>m.id),latestIds);
  assert.equal(service.composer.snapshot().text,'Search_draft');assert.equal(service.composer.snapshot().replyId,10*1048576);
});
