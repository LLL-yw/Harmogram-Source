import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { MessageSearch } from '../entry/src/main/ets/core/MessageSearch.ts';
import { SearchSenders } from '../entry/src/main/ets/core/SearchSenders.ts';
import { emptySearchOptions, searchSender } from '../entry/src/main/ets/core/SearchOptions.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
const message=(id,sender={'@type':'messageSenderUser',user_id:11},chatId=2)=>({'@type':'message',id,chat_id:chatId,sender_id:sender,content:{'@type':'messageText',text:{text:'Sample',entities:[]}}});
const user=id=>({'@type':'user',id,first_name:`User ${id}`,last_name:'',type:{'@type':'userTypeRegular'},usernames:{active_usernames:[`user_${id}`]}});
const chat=(id=2,kind='chatTypeBasicGroup')=>({'@type':'chat',id,title:`Chat ${id}`,type:kind==='chatTypePrivate'?{'@type':kind,user_id:11}:{'@type':kind,basic_group_id:20},positions:[]});
const member=id=>({'@type':'chatMember',member_id:{'@type':'messageSenderUser',user_id:id},status:{'@type':'chatMemberStatusMember'}});
function fixture(t){let callback,allowed=true;const calls=[];const client=new TdClient({start(fn){callback=fn},send(payload){calls.push(JSON.parse(payload))},async stop(){}},2000);client.start();const store=new ChatStore();store.mergeChat(chat());const search=new MessageSearch(client),choices=new SearchSenders(client,store,()=>allowed);t.after(async()=>{search.stop();choices.stop();store.clear();await client.stop()});return {store,search,choices,calls,reply(request,value){callback(JSON.stringify({...value,'@extra':request['@extra']}))},emit(value){callback(JSON.stringify(value))},deny(){allowed=false}}}
test('sender-only local search uses typed user IDs and keeps filter identity on subsequent pages',async t=>{
  const s=fixture(t),options={...emptySearchOptions(),sender:{kind:'user',id:11}};const work=s.search.search('',2,options),r=s.calls.at(-1);assert.deepEqual(r.sender_id,{'@type':'messageSenderUser',user_id:11});options.sender.id=12;s.search.snapshot().options.sender.id=13;s.reply(r,{'@type':'foundChatMessages',messages:[message(10)],next_from_message_id:9});await work;assert.equal(s.search.snapshot().results.length,1);const more=s.search.more();assert.deepEqual(s.calls.at(-1).sender_id,{'@type':'messageSenderUser',user_id:11});s.reply(s.calls.at(-1),{'@type':'foundChatMessages',messages:[],next_from_message_id:0});await more;
});
test('anonymous chat senders are distinct from users with the same numeric ID',async t=>{
  const s=fixture(t),work=s.search.search('',2,{...emptySearchOptions(),sender:{kind:'chat',id:-99}}),r=s.calls.at(-1);assert.deepEqual(r.sender_id,{'@type':'messageSenderChat',chat_id:-99});s.reply(r,{'@type':'foundChatMessages',messages:[message(1,{'@type':'messageSenderChat',chat_id:-99}),message(2),message(3,{'@type':'unexpected',chat_id:-99})],next_from_message_id:0});await work;assert.deepEqual(s.search.snapshot().results.map(m=>m.id),[1]);
});
test('global, malformed, zero and unsafe sender filters cannot dispatch a search',async t=>{
  const s=fixture(t);await assert.rejects(s.search.search('x',0,{...emptySearchOptions(),sender:{kind:'user',id:11}}));for(const sender of [null,{kind:'user',id:0},{kind:'user',id:-1},{kind:'chat',id:0},{kind:'user',id:'11'},{kind:'unknown',id:11},{kind:'user',id:1.5},{kind:'chat',id:9007199254740992}])await assert.rejects(s.search.search('x',2,{...emptySearchOptions(),sender}));assert.equal(s.calls.length,0);assert.equal(searchSender(),null);
});
test('changing the selected sender discards late old results and clearing removes the filter',async t=>{
  const s=fixture(t),old=s.search.search('',2,{...emptySearchOptions(),sender:{kind:'user',id:11}}),oldRequest=s.calls.at(-1),next=s.search.search('',2,{...emptySearchOptions(),sender:{kind:'user',id:12}}),newRequest=s.calls.at(-1);s.reply(newRequest,{'@type':'foundChatMessages',messages:[message(12,{'@type':'messageSenderUser',user_id:12})],next_from_message_id:0});await next;s.reply(oldRequest,{'@type':'foundChatMessages',messages:[message(11)],next_from_message_id:0});await old;assert.deepEqual(s.search.snapshot().results.map(m=>m.id),[12]);s.search.clear();assert.deepEqual(s.search.snapshot().options,emptySearchOptions());
});
test('candidate discovery combines typed current members with cached anonymous sources and isolated snapshots',async t=>{
  const s=fixture(t);s.store.touchWindow(2);s.store.mergeHistory(2,[message(1,{'@type':'messageSenderChat',chat_id:-99})],0);const work=s.choices.open(2);assert.deepEqual(s.calls[0],{...s.calls[0],'@type':'searchChatMembers',chat_id:2,query:'',limit:40,filter:null});s.reply(s.calls[0],{'@type':'chatMembers',members:[member(11),member(11),{'@type':'invalid',member_id:{'@type':'messageSenderUser',user_id:12}}]});await tick();for(const request of s.calls.slice(1)){s.reply(request,request['@type']==='getUser'?user(request.user_id):chat(request.chat_id))}await work;assert.deepEqual(s.choices.snapshot().items.map(i=>`${i.kind}:${i.id}`),['chat:-99','user:11']);s.choices.snapshot().items[0].name='Changed';assert.notEqual(s.choices.snapshot().items[0].name,'Changed');
});
test('member failures retain cached sender choices instead of pretending the list is complete',async t=>{
  const s=fixture(t);s.store.touchWindow(2);s.store.mergeHistory(2,[message(1)],0);s.store.apply({'@type':'updateUser',user:user(11)});const work=s.choices.open(2);s.reply(s.calls[0],{'@type':'error',code:403,message:'Private error'});await work;assert.equal(s.choices.snapshot().items[0].id,11);assert.match(s.choices.snapshot().error,/成员候选暂不可用/);assert.doesNotMatch(s.choices.snapshot().error,/Private/);
});
test('candidate metadata checks exact user IDs and sanitizes display text',async t=>{
  const s=fixture(t),work=s.choices.open(2);s.reply(s.calls[0],{'@type':'chatMembers',members:[member(11),member(12)]});await tick();s.reply(s.calls.find(r=>r.user_id===11),user(999));s.reply(s.calls.find(r=>r.user_id===12),{...user(12),first_name:'Name\u202e\u0001'});await work;assert.deepEqual(s.choices.snapshot().items.map(i=>i.id),[12]);assert.doesNotMatch(s.choices.snapshot().items[0].name,/[\u0001\u202e]/);assert.equal(s.store.getUser(999),undefined);
});
test('authorization loss and closing a picker prevent late metadata from publishing into the store',async t=>{
  const s=fixture(t),work=s.choices.open(2);s.reply(s.calls[0],{'@type':'chatMembers',members:[member(11)]});await tick();s.emit({'@type':'updateAuthorizationState',authorization_state:{'@type':'authorizationStateLoggingOut'}});s.reply(s.calls.at(-1),user(11));await work;assert.equal(s.choices.snapshot().chatId,0);assert.equal(s.store.getUser(11),undefined);s.deny();await assert.rejects(s.choices.open(2));
});
test('candidate hydration never exceeds four requests across overlapping picker queries',async t=>{
  const s=fixture(t),old=s.choices.open(2);s.reply(s.calls[0],{'@type':'chatMembers',members:Array.from({length:10},(_,i)=>member(i+20))});await tick();assert.equal(s.calls.filter(r=>r['@type']==='getUser').length,4);const fresh=s.choices.open(2,'User');s.reply(s.calls.at(-1),{'@type':'chatMembers',members:[member(40)]});await tick();assert.equal(s.calls.filter(r=>r['@type']==='getUser').length,4);for(const r of s.calls.filter(r=>r['@type']==='getUser'))s.reply(r,user(r.user_id));await tick();assert.equal(s.calls.filter(r=>r['@type']==='getUser').length,5);s.reply(s.calls.at(-1),user(40));await Promise.all([old,fresh]);assert.deepEqual(s.choices.snapshot().items.map(i=>i.id),[40]);assert.equal(s.store.getUser(20),undefined);
});
test('bad picker inputs and stopped scopes cannot issue requests or revive a stale member page',async t=>{
  const s=fixture(t);for(const [id,q] of [[0,''],[99,''],[2,'a'.repeat(65)],[2,'\u202e'],[2,'\u0001']])await assert.rejects(s.choices.open(id,q));assert.equal(s.calls.length,0);const work=s.choices.open(2);s.choices.stop();s.reply(s.calls[0],{'@type':'chatMembers',members:[member(11)]});await work;assert.equal(s.calls.length,1);assert.equal(s.choices.snapshot().items.length,0);await assert.rejects(s.choices.open(2));
});
test('private chats list the peer without reading a group member directory',async t=>{
  const s=fixture(t);s.store.mergeChat(chat(1,'chatTypePrivate'));const work=s.choices.open(1);await tick();assert.equal(s.calls[0]['@type'],'getUser');s.reply(s.calls[0],user(11));await work;assert.equal(s.choices.snapshot().items[0].id,11);assert.equal(s.calls.some(r=>r['@type']==='searchChatMembers'),false);
});
test('real synthetic service filters user and anonymous-source messages without modifying the source draft',async t=>{
  const service=new TelegramService(new TdClient(new DemoTransport({})),{apiId:1,apiHash:'0'.repeat(32),databaseEncryptionKey:'A'.repeat(43)+'=',databaseDirectory:'/demo',filesDirectory:'/demo-files'});t.after(()=>service.stop());await service.start();await service.openChat(2);service.composer.change('Sender source draft');await service.senderChoices.open(2);assert.ok(service.senderChoices.snapshot().items.some(i=>i.kind==='chat'&&i.id===-99));assert.ok(service.senderChoices.snapshot().items.some(i=>i.id===1002));await service.search.search('',2,{...emptySearchOptions(),sender:{kind:'chat',id:-99}});assert.equal(service.search.snapshot().results.length,1);assert.equal(service.search.snapshot().results[0].senderKind,'chat');assert.equal(service.composer.snapshot().text,'Sender source draft');
});
