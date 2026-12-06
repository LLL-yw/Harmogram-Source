import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as turn } from 'node:timers/promises';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { ForumTopics, isForumChat } from '../entry/src/main/ets/core/ForumTopics.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { ForumReader } from '../entry/src/main/ets/core/ForumReader.ts';
const topic=(id,order='9007199254740993000',chatId=11)=>({'@type':'forumTopic',info:{'@type':'forumTopicInfo',chat_id:chatId,forum_topic_id:id,name:`Topic ${id}`,is_closed:false,is_hidden:false},order,is_pinned:false,unread_count:0,last_message:null});
const page=(topics,next=[0,0,0])=>({'@type':'forumTopics',topics,next_offset_date:next[0],next_offset_message_id:next[1],next_offset_forum_topic_id:next[2]});
function forum(store){store.mergeChat({'@type':'chat',id:11,title:'Synthetic forum',type:{'@type':'chatTypeSupergroup',supergroup_id:110,is_channel:false},has_protected_content:false,positions:[]});store.apply({'@type':'updateSupergroup',supergroup:{'@type':'supergroup',id:110,is_forum:true,is_channel:false}});}
function setup(t,provider=()=>page([topic(7)])){
  let callback,allowed=true;const sent=[],held=[];const transport={start(fn){callback=fn},send(json){const request=JSON.parse(json);sent.push(request);const reply=value=>callback(JSON.stringify({...value,'@extra':request['@extra']}));const result=provider(request,sent.length);if(result===null)held.push({request,reply});else reply(result)},stop(){}};
  const client=new TdClient(transport),store=new ChatStore();forum(store);client.start();const topics=new ForumTopics(client,store,()=>allowed);t.after(async()=>{topics.stop();store.clear();await client.stop()});
  return {topics,store,sent,held,emit:value=>callback(JSON.stringify(value)),disable:()=>{allowed=false}};
}
test('only a typed matching forum supergroup may open its directory',async t=>{
  const {topics,store,sent}=setup(t);assert.equal(isForumChat(store,11),true);store.apply({'@type':'updateSupergroup',supergroup:{'@type':'supergroup',id:110,is_forum:false,is_channel:false}});assert.equal(isForumChat(store,11),false);await assert.rejects(topics.open(11));assert.equal(sent.length,0);await assert.rejects(topics.open(1.5));
});
test('directory uses only the readonly endpoint with exact three-field initial cursor',async t=>{
  const {topics,sent}=setup(t);await topics.open(11,'  Topic  ');assert.equal(topics.snapshot().query,'Topic');assert.equal(sent.length,1);const {['@extra']:extra,...request}=sent[0];assert.deepEqual(request,{'@type':'getForumTopics',chat_id:11,query:'Topic',offset_date:0,offset_message_id:0,offset_forum_topic_id:0,limit:30});
});
test('topic ordering preserves adjacent int64 values without relying on rounded numbers or pinned labels',async t=>{
  const a=topic(7,'9007199254740993000'),b=topic(8,'9007199254740993001');a.is_pinned=true;const {topics}=setup(t,()=>page([a,b]));await topics.open(11);assert.deepEqual(topics.snapshot().rows.map(r=>r.id),[8,7]);
});
test('short pages follow server offsets and the zero cursor ends pagination',async t=>{
  const {topics,sent}=setup(t,(request,n)=>n===1?page([topic(7)],[1700000000,9007199254740991,7]):page([topic(8)]));await topics.open(11);assert.equal(topics.snapshot().exhausted,false);await topics.more(topics.snapshot().scope);assert.equal(sent[1].offset_message_id,9007199254740991);assert.equal(sent[1].offset_forum_topic_id,7);assert.equal(sent[1].offset_date,1700000000);assert.equal(topics.snapshot().rows.length,2);assert.equal(topics.snapshot().exhausted,true);await topics.more(topics.snapshot().scope);assert.equal(sent.length,2);
});
test('duplicate rows merge once and repeated cursor prevents a paging loop',async t=>{
  const {topics}=setup(t,(request,n)=>page([topic(7),topic(n===1?8:9)],[1700000000,7,7]));await topics.open(11);await topics.more(topics.snapshot().scope);assert.equal(topics.snapshot().rows.length,3);assert.equal(topics.snapshot().exhausted,true);
});
test('directory remains bounded to 200 entries and will not send more requests at the cap',async t=>{
  const {topics,sent}=setup(t,(request,n)=>page(Array.from({length:30},(_,i)=>topic(n*30+i)),[1700000000,n,n]));await topics.open(11);for(let i=0;i<10;i++)await topics.more(topics.snapshot().scope);assert.equal(topics.snapshot().rows.length,200);assert.equal(topics.snapshot().limited,true);assert.equal(sent.length,7);
});
test('wrong chat, crossed preview topic, rounded order and invalid cursor reject the entire page',async t=>{
  const {topics}=setup(t,request=>{
    if(request.query==='chat')return page([topic(7,undefined,12)]);
    if(request.query==='order')return page([{...topic(7),order:9007199254740992}]);
    if(request.query==='cursor')return page([topic(7)],[-1,0,0]);
    return page([{...topic(7),last_message:{'@type':'message',id:1,chat_id:11,topic_id:{'@type':'messageTopicForum',forum_topic_id:8}}}]);
  });
  for(const query of ['chat','order','cursor','preview']){await topics.open(11,query);assert.equal(topics.snapshot().loaded,false);assert.equal(topics.snapshot().rows.length,0);assert.ok(topics.snapshot().error)}
});
test('snapshots are isolated and closing an old scope cannot clear a new query',async t=>{
  const {topics}=setup(t);await topics.open(11);const old=topics.snapshot().scope;topics.snapshot().rows[0].name='mutated';assert.equal(topics.snapshot().rows[0].name,'Topic 7');await topics.open(11,'new');topics.close(old);assert.equal(topics.snapshot().loaded,true);assert.equal(topics.snapshot().query,'new');
});
test('late responses from a previous query cannot replace the current directory',async t=>{
  const {topics,held}=setup(t,request=>request.query==='old'?null:page([topic(8)]));const old=topics.open(11,'old');await topics.open(11,'new');held[0].reply(page([topic(7)]));await old;assert.equal(topics.snapshot().query,'new');assert.deepEqual(topics.snapshot().rows.map(r=>r.id),[8]);
});
test('authorization loss empties results and rejects held directory responses',async t=>{
  const {topics,held,emit,disable}=setup(t,()=>null);const work=topics.open(11);disable();emit({'@type':'updateAuthorizationState',authorization_state:{'@type':'authorizationStateClosed'}});held[0].reply(page([topic(7)]));await work;assert.equal(topics.snapshot().chatId,0);assert.equal(topics.snapshot().rows.length,0);await assert.rejects(topics.open(11));
});
test('live deletion redacts the last preview and a held page cannot restore deleted text',async t=>{
  const row={...topic(7),last_message:{'@type':'message',id:123,chat_id:11,topic_id:{'@type':'messageTopicForum',forum_topic_id:7},content:{'@type':'messageText',text:{text:'Private original'}}}};
  const {topics,held,emit}=setup(t,(request,n)=>n===1?page([row],[1700000000,123,7]):null);await topics.open(11);const work=topics.more(topics.snapshot().scope);emit({'@type':'updateDeleteMessages',chat_id:11,message_ids:[123]});held[0].reply(page([row]));await work;assert.equal(topics.snapshot().rows[0].preview,'原消息已删除');assert.equal(topics.snapshot().stale,true);assert.ok(topics.snapshot().error);
});
test('forum metadata changes invalidate in-flight reads without silently reopening the main chat',async t=>{
  const {topics,held,emit,sent}=setup(t,()=>null);const work=topics.open(11);emit({'@type':'updateForumTopicInfo',info:{'@type':'forumTopicInfo',chat_id:11,forum_topic_id:7,name:'Changed'}});held[0].reply(page([topic(7)]));await work;assert.equal(topics.snapshot().loaded,false);assert.equal(topics.snapshot().stale,true);assert.ok(sent.every(r=>r['@type']==='getForumTopics'));
});
test('actual offline transport pages and searches the directory and opens a synthetic empty topic',async t=>{
  const client=new TdClient(new DemoTransport()),store=new ChatStore();forum(store);client.start();const topics=new ForumTopics(client,store,()=>true),reader=new ForumReader(client,store,()=>true);
  t.after(async()=>{topics.stop();reader.stop();store.clear();await client.stop()});
  await topics.open(11);assert.equal(topics.snapshot().rows.length,20);assert.equal(topics.snapshot().rows[0].id,7);assert.equal(topics.snapshot().exhausted,false);
  await topics.more(topics.snapshot().scope);assert.equal(topics.snapshot().rows.length,35);assert.equal(topics.snapshot().exhausted,true);
  await topics.open(11,'Topic_demo_03');assert.deepEqual(topics.snapshot().rows.map(row=>row.id),[102]);
  await reader.open(11,102);assert.equal(reader.snapshot().name,'Topic_demo_03');assert.equal(reader.snapshot().loaded,true);assert.equal(reader.snapshot().messages.length,0);
});
