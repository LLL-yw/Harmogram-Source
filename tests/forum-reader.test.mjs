import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as turn, setTimeout as delay } from 'node:timers/promises';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { ForumReader } from '../entry/src/main/ets/core/ForumReader.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
const row=(id,topic=7)=>({'@type':'message',chat_id:11,id:id*1048576,topic_id:{'@type':'messageTopicForum',forum_topic_id:topic},content:{'@type':'messageText',text:{'@type':'formattedText',text:`Synthetic ${id}`,entities:[]}}});
function setup(t){let cb,allowed=true;const sent=[],held=[];
  const transport={rows:Array.from({length:45},(_,i)=>row(i+1)),topic:7,hold:false,
    start(value){cb=value},send(payload){const r=JSON.parse(payload);sent.push(r);const reply=value=>cb(JSON.stringify({...value,'@extra':r['@extra']}));
      if(r['@type']==='getForumTopic')reply({'@type':'forumTopic',info:{'@type':'forumTopicInfo',chat_id:11,forum_topic_id:this.topic,name:'Synthetic topic',is_closed:false,is_hidden:false}});
      else if(r['@type']==='getForumTopicHistory'){
        if(this.hold){held.push({r,reply});return}
        const from=r.from_message_id,anchor=this.rows.findIndex(m=>m.id===from);let page;
        if(from&&r.offset<0&&anchor>=0){const start=Math.max(0,anchor-14);page=this.rows.slice(start,start+30)}else page=this.rows.filter(m=>!from||m.id<from).slice(-30);
        reply({'@type':'messages',messages:page.reverse()});
      }
    },async stop(){cb=undefined}};
  const client=new TdClient(transport,1000),store=new ChatStore();client.start();const reader=new ForumReader(client,store,()=>allowed);t.after(async()=>{reader.stop();store.flush();await client.stop()});
  return {reader,transport,sent,held,set allowed(v){allowed=v},emit(value){cb(JSON.stringify(value))}};
}
test('forum history focuses the requested message and only makes explicit read requests',async t=>{
  const s=setup(t);await s.reader.open(11,7,20*1048576);assert.equal(s.reader.snapshot().loaded,true);assert.equal(s.reader.snapshot().focusId,20*1048576);assert.ok(s.reader.snapshot().messages.some(m=>m.id===20*1048576));assert.deepEqual(s.sent.map(r=>r['@type']),['getForumTopic','getForumTopicHistory']);
});
test('mismatching topic metadata or a cross-topic history page never becomes visible',async t=>{
  const s=setup(t);s.transport.topic=8;await s.reader.open(11,7);assert.equal(s.reader.snapshot().loaded,false);s.transport.topic=7;s.transport.rows=[row(1,8)];await s.reader.open(11,7);assert.equal(s.reader.snapshot().loaded,false);assert.equal(s.reader.snapshot().messages.length,0);
});
test('short pages do not invent exhaustion and older pagination deduplicates before an empty page',async t=>{
  const s=setup(t);await s.reader.open(11,7);assert.equal(s.reader.snapshot().messages.length,30);assert.equal(s.reader.snapshot().exhausted,false);await s.reader.more(s.reader.snapshot().scope);assert.equal(s.reader.snapshot().messages.length,45);assert.equal(s.reader.snapshot().exhausted,false);await s.reader.more(s.reader.snapshot().scope);assert.equal(s.reader.snapshot().exhausted,true);
});
test('live edits and deletion update only the displayed topic and snapshots are isolated',async t=>{
  const s=setup(t);await s.reader.open(11,7,20*1048576);s.reader.snapshot().messages[0].text='Mutation';assert.notEqual(s.reader.snapshot().messages[0].text,'Mutation');
  s.emit({'@type':'updateMessageContent',chat_id:11,message_id:20*1048576,new_content:{'@type':'messageText',text:{'@type':'formattedText',text:'Edited topic text',entities:[]}}});assert.equal(s.reader.snapshot().messages.find(m=>m.id===20*1048576).text,'Edited topic text');
  s.emit({'@type':'updateDeleteMessages',chat_id:11,message_ids:[20*1048576],is_permanent:true});assert.equal(s.reader.snapshot().focusId,0);assert.equal(s.reader.snapshot().messages.some(m=>m.id===20*1048576),false);
});
test('a live deletion invalidates an older pending history response',async t=>{
  const s=setup(t);s.transport.hold=true;const work=s.reader.open(11,7);await turn();s.emit({'@type':'updateDeleteMessages',chat_id:11,message_ids:[1*1048576],is_permanent:true});s.held.shift().reply({'@type':'messages',messages:[row(1)]});await work;assert.equal(s.reader.snapshot().loaded,false);assert.equal(s.reader.snapshot().messages.length,0);
});
test('another topic does not alter the reader; own new messages and metadata changes are explicit',async t=>{
  const s=setup(t);await s.reader.open(11,7);s.emit({'@type':'updateNewMessage',message:row(99,8)});assert.equal(s.reader.snapshot().stale,false);s.emit({'@type':'updateNewMessage',message:row(100,7)});assert.equal(s.reader.snapshot().stale,true);
  s.emit({'@type':'updateForumTopicInfo',info:{'@type':'forumTopicInfo',chat_id:11,forum_topic_id:7,name:'Renamed',is_closed:true,is_hidden:false}});assert.equal(s.reader.snapshot().name,'Renamed');assert.equal(s.reader.snapshot().closed,true);
});
test('old page cleanup cannot cancel a new reader and authorization loss drops all topic data',async t=>{
  const s=setup(t);await s.reader.open(11,7);const old=s.reader.snapshot().scope;await s.reader.open(11,7);s.reader.close(old);assert.equal(s.reader.snapshot().loaded,true);s.allowed=false;s.emit({'@type':'updateAuthorizationState',authorization_state:{'@type':'authorizationStateClosing'}});assert.equal(s.reader.snapshot().messages.length,0);assert.equal(s.reader.snapshot().name,'');await assert.rejects(s.reader.open(11,7));
});
test('synthetic forum link revalidation opens a separate topic without touching the source draft or leaking another topic',async t=>{
  const service=new TelegramService(new TdClient(new DemoTransport()),{apiId:1,apiHash:'0'.repeat(32),databaseEncryptionKey:'A'.repeat(43)+'=',databaseDirectory:'/demo',filesDirectory:'/demo-files'});t.after(()=>service.stop());await service.start();await delay(70);await service.openChat(1);service.composer.change('Forum_source_draft');
  await service.links.prepare('https://t.me/forum_demo/7/20');assert.equal(service.links.snapshot().canOpen,false);assert.equal(service.links.snapshot().canReadTopic,true);const target=await service.links.topicTarget(service.links.snapshot().scope);await service.forum.open(target.chatId,target.topicId,target.messageId);assert.equal(service.forum.snapshot().name,'界面设计');assert.ok(service.forum.snapshot().messages.some(m=>m.id===20*1048576));assert.equal(service.forum.snapshot().messages.some(m=>m.text.includes('另一个话题')),false);assert.equal(service.drafts.get(1).text,'Forum_source_draft');
  await service.links.prepare('https://t.me/forum_demo/7');assert.equal(service.links.snapshot().messageId,0);assert.equal(service.links.snapshot().canReadTopic,true);
  await service.links.prepare('https://t.me/forum_demo/7/20?t=5');assert.equal(service.links.snapshot().canReadTopic,false);
});

test('forum file progress survives a stale upload acknowledgement and replaces only the old message ID',async t=>{const s=setup(t);const raw={...row(20),sending_state:{'@type':'messageSendingStatePending'},content:{'@type':'messageDocument',document:{'@type':'document',file_name:'topic.txt',document:{'@type':'file',id:501,size:129,local:{path:'/outgoing/topic.txt',is_downloading_completed:true},remote:{is_uploading_active:true,uploaded_size:0}}},caption:{text:'caption',entities:[]}}};s.transport.rows=[raw];await s.reader.open(11,7,raw.id);s.emit({'@type':'updateFile',file:{'@type':'file',id:501,size:129,local:{path:'/outgoing/topic.txt',is_downloading_completed:true},remote:{is_uploading_completed:true,uploaded_size:129}}});s.emit({'@type':'updateMessageSendSucceeded',old_message_id:raw.id,message:{...raw,id:21*1048576,sending_state:null}});const state=s.reader.snapshot();assert.equal(state.messages.length,1);assert.equal(state.messages[0].id,21*1048576);assert.equal(state.messages[0].state,'sent');assert.equal(state.messages[0].media.file.uploadCompleted,true);assert.equal(state.focusId,21*1048576)});
test('failed sends update one topic but wrong-topic acknowledgements and unrelated files cannot replace it',async t=>{const s=setup(t);s.transport.rows=[{...row(20),sending_state:{'@type':'messageSendingStatePending'}}];await s.reader.open(11,7);s.emit({'@type':'updateMessageSendSucceeded',old_message_id:20*1048576,message:row(21,8)});assert.equal(s.reader.snapshot().messages[0].id,20*1048576);s.emit({'@type':'updateMessageSendFailed',old_message_id:20*1048576,message:{...row(20),sending_state:{'@type':'messageSendingStateFailed',error:{code:400,message:'Failed'},can_retry:true}}});assert.equal(s.reader.snapshot().messages[0].state,'failed');s.emit({'@type':'updateFile',file:{'@type':'file',id:999,remote:{uploaded_size:999}}});assert.equal(s.reader.snapshot().messages.length,1)});
