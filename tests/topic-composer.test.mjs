import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as turn, setTimeout as delay } from 'node:timers/promises';
import { TopicComposer } from '../entry/src/main/ets/core/TopicComposer.ts';
import { MessageSender } from '../entry/src/main/ets/core/MessageSender.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { TdClient, TdError } from '../entry/src/main/ets/core/TdClient.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { TopicReplyUnavailable } from '../entry/src/main/ets/core/TopicReply.ts';
function addForum(store,id=11,peer=110){store.mergeChat({'@type':'chat',id,title:'Synthetic forum',type:{'@type':'chatTypeSupergroup',supergroup_id:peer,is_channel:false},has_protected_content:false,positions:[]});store.apply({'@type':'updateSupergroup',supergroup:{'@type':'supergroup',id:peer,is_forum:true,is_channel:false}})}
const info=(chat=11,topic=7,fields={})=>({'@type':'forumTopic',info:{'@type':'forumTopicInfo',chat_id:chat,forum_topic_id:topic,is_closed:false,is_hidden:false,...fields}});
function fixture(t){let callback,allowed=true,permission=true;const calls=[],requests=[],held=[],mode={hold:false,raw:undefined,error:undefined,sendGate:undefined};
  const transport={start(fn){callback=fn},send(json){const r=JSON.parse(json);requests.push(r);const reply=value=>callback(JSON.stringify({...value,'@extra':r['@extra']}));if(mode.hold)held.push(reply);else if(r['@type']==='getMessage')reply({'@type':'message',id:r.message_id,chat_id:r.chat_id,topic_id:{'@type':'messageTopicForum',forum_topic_id:mode.replyTopic??7},can_be_saved:true,content:{'@type':'messageText',text:{text:'Chosen reply',entities:[]}}});else if(r['@type']==='getMessageProperties')reply({'@type':'messageProperties',can_be_replied:mode.canReply!==false});else reply(mode.raw??info(r.chat_id,r.forum_topic_id))},stop(){}};
  const client=new TdClient(transport),store=new ChatStore();addForum(store);addForum(store,12,120);client.start();
  const sender={async sendTopicText(chat,topic,text,current,replyId){calls.push({chat,topic,text,current:current(),...(replyId?{replyId}:{})});if(mode.error)throw mode.error;if(mode.sendGate)await mode.sendGate;return {chatId:chat,id:123,text,state:'sent',outgoing:true,date:1}}};
  const compose=new TopicComposer(client,store,sender,()=>permission,()=>allowed);t.after(async()=>{compose.stop();store.clear();await client.stop()});
  return {compose,store,calls,requests,held,mode,emit:value=>callback(JSON.stringify(value)),deny:()=>{permission=false},deauthorize:()=>{allowed=false}};
}
test('topic drafts stay separate by chat and topic and snapshots cannot mutate them',t=>{
  const {compose}=fixture(t);let s=compose.open(11,7);compose.setText(s,'first');s=compose.open(11,8);compose.setText(s,'second');s=compose.open(12,7);compose.setText(s,'other chat');compose.open(11,7);assert.equal(compose.snapshot().text,'first');compose.snapshot().text='corrupted';assert.equal(compose.snapshot().text,'first');
});
test('fresh topic metadata is checked before a correctly scoped text submission',async t=>{
  const {compose,calls,requests}=fixture(t);const s=compose.open(11,7);compose.setText(s,'hello');await compose.send(s);assert.equal(requests.length,1);assert.equal(requests[0]['@type'],'getForumTopic');assert.deepEqual(calls,[{chat:11,topic:7,text:'hello',current:true}]);assert.equal(compose.snapshot().text,'');assert.equal(compose.snapshot().notice,'发送请求已提交');
});
test('closed, hidden, unknown or mismatched topic metadata never reaches the sender',async t=>{
  const {compose,calls,mode}=fixture(t);for(const raw of [info(11,7,{is_closed:true}),info(11,7,{is_hidden:true}),info(11,7,{is_closed:undefined}),info(11,8),info(12,7)]){mode.raw=raw;const s=compose.open(11,7);compose.setText(s,'keep');await compose.send(s);assert.equal(compose.snapshot().text,'keep');assert.equal(compose.snapshot().uncertain,false);assert.ok(compose.snapshot().error)}assert.equal(calls.length,0);
});
test('permission loss while metadata is in flight aborts without sending or clearing text',async t=>{
  const {compose,calls,mode,held,deny}=fixture(t);mode.hold=true;const s=compose.open(11,7);compose.setText(s,'keep');const work=compose.send(s);deny();held.shift()(info());await work;assert.equal(calls.length,0);assert.equal(compose.snapshot().text,'keep');
});
test('switching topic before metadata returns cannot accidentally send to the new topic',async t=>{
  const {compose,calls,mode,held}=fixture(t);mode.hold=true;const old=compose.open(11,7);compose.setText(old,'old');const work=compose.send(old);const next=compose.open(11,8);compose.setText(next,'new');held.shift()(info());await work;assert.equal(calls.length,0);assert.equal(compose.snapshot().text,'new');compose.open(11,7);assert.equal(compose.snapshot().text,'old');
});
test('a live topic or permission update invalidates preflight metadata',async t=>{
  const {compose,calls,mode,held,emit}=fixture(t);mode.hold=true;const s=compose.open(11,7);compose.setText(s,'keep');const work=compose.send(s);emit({'@type':'updateForumTopicInfo',info:{'@type':'forumTopicInfo',chat_id:11,forum_topic_id:7,is_closed:true}});held.shift()(info());await work;assert.equal(calls.length,0);assert.ok(compose.snapshot().error);
});
test('same-chat read and activity updates do not cancel an already checked topic send',async t=>{
  const s=fixture(t);s.mode.hold=true;const scope=s.compose.open(11,7);s.compose.setText(scope,'send once');const work=s.compose.send(scope);
  for(const update of [
    {'@type':'updateChatReadInbox',chat_id:11,last_read_inbox_message_id:20,unread_count:0},
    {'@type':'updateChatReadOutbox',chat_id:11,last_read_outbox_message_id:20},
    {'@type':'updateChatAction',chat_id:11,action:{'@type':'chatActionTyping'}},
    {'@type':'updateNewMessage',message:{'@type':'message',chat_id:11,id:21}},
    {'@type':'updateForumTopic',chat_id:11,forum_topic_id:7,unread_count:0},
    {'@type':'updateChatUnreadMentionCount',chat_id:11,unread_mention_count:0}
  ])s.emit(update);
  s.held.shift()(info());await work;assert.deepEqual(s.calls,[{chat:11,topic:7,text:'send once',current:true}]);assert.equal(s.compose.snapshot().notice,'发送请求已提交');assert.equal(s.compose.snapshot().text,'');
});
test('another group or topic changing does not invalidate the selected topic preflight',async t=>{
  const s=fixture(t);s.mode.hold=true;const scope=s.compose.open(11,7);s.compose.setText(scope,'selected topic');const work=s.compose.send(scope);
  for(const update of [
    {'@type':'updateSupergroup',supergroup:{'@type':'supergroup',id:120,is_forum:false}},
    {'@type':'updateSupergroupFullInfo',supergroup_id:120,supergroup_full_info:{}},
    {'@type':'updateChatPermissions',chat_id:12,permissions:{}},
    {'@type':'updateForumTopicInfo',info:{'@type':'forumTopicInfo',chat_id:11,forum_topic_id:8,is_closed:true}},
    {'@type':'updateForumTopicInfo',info:{'@type':'forumTopicInfo',chat_id:12,forum_topic_id:7,is_closed:true}}
  ])s.emit(update);
  s.held.shift()(info());await work;assert.equal(s.calls.length,1);assert.equal(s.calls[0].current,true);assert.equal(s.compose.snapshot().notice,'发送请求已提交');
});
for(const [name,update] of [
  ['permissions',{'@type':'updateChatPermissions',chat_id:11,permissions:{}}],
  ['membership',{'@type':'updateSupergroup',supergroup:{'@type':'supergroup',id:110,status:{'@type':'chatMemberStatusLeft'}}}],
  ['full group metadata',{'@type':'updateSupergroupFullInfo',supergroup_id:110,supergroup_full_info:{}}],
  ['protection',{'@type':'updateChatHasProtectedContent',chat_id:11,has_protected_content:true}],
  ['sender identity',{'@type':'updateChatMessageSender',chat_id:11,message_sender_id:{'@type':'messageSenderChat',chat_id:12}}],
  ['auto deletion',{'@type':'updateChatMessageAutoDeleteTime',chat_id:11,message_auto_delete_time:60}],
  ['replacement chat',{'@type':'updateNewChat',chat:{'@type':'chat',id:11}}]
])test(`current ${name} update still rejects stale topic metadata without dispatch`,async t=>{
  const s=fixture(t);s.mode.hold=true;const scope=s.compose.open(11,7);s.compose.setText(scope,'keep draft');const work=s.compose.send(scope);s.emit(update);s.held.shift()(info());await work;
  assert.equal(s.calls.length,0);assert.equal(s.compose.snapshot().text,'keep draft');assert.equal(s.compose.snapshot().uncertain,false);assert.ok(s.compose.snapshot().error);
});
test('duplicate submit and editing are blocked while a send is pending',async t=>{
  const {compose,calls,mode}=fixture(t);let done;mode.sendGate=new Promise(resolve=>done=resolve);const s=compose.open(11,7);compose.setText(s,'once');const work=compose.send(s);await turn();await assert.rejects(compose.send(s));compose.setText(s,'replacement');assert.equal(compose.snapshot().text,'once');done();await work;assert.equal(calls.length,1);assert.equal(compose.snapshot().text,'');
});
test('an ambiguous result freezes retries until the user explicitly checks history',async t=>{
  const {compose,calls,mode}=fixture(t);mode.error=new Error('private transport details');const s=compose.open(11,7);compose.setText(s,'keep');await compose.send(s);assert.equal(compose.snapshot().uncertain,true);assert.doesNotMatch(compose.snapshot().error,/private/);await assert.rejects(compose.send(s));compose.setText(s,'edited');assert.equal(compose.snapshot().text,'keep');compose.acknowledge(s);mode.error=undefined;await compose.send(s);assert.equal(calls.length,2);assert.equal(compose.snapshot().text,'');
});
test('a definite server rejection preserves the draft and permits an explicit retry',async t=>{
  const {compose,mode}=fixture(t);mode.error=new TdError(403,'internal');const s=compose.open(11,7);compose.setText(s,'keep');await compose.send(s);assert.equal(compose.snapshot().uncertain,false);assert.equal(compose.snapshot().text,'keep');mode.error=undefined;await compose.send(s);assert.equal(compose.snapshot().notice,'发送请求已提交');
});
test('same-value input echoes retain accepted topic notice while real edits clear it',async t=>{
 const {compose}=fixture(t);const scope=compose.open(11,7);compose.setText(scope,'hello');await compose.send(scope);assert.equal(compose.snapshot().text,'');compose.setText(scope,'');assert.equal(compose.snapshot().notice,'发送请求已提交');compose.setText(scope,'next');assert.equal(compose.snapshot().notice,'');assert.equal(compose.snapshot().text,'next');
});
test('old cleanup cannot close a newer component and a late acknowledgement only clears its own draft',async t=>{
  const {compose,mode}=fixture(t);let done;mode.sendGate=new Promise(resolve=>done=resolve);const old=compose.open(11,7);compose.setText(old,'old');const work=compose.send(old);await turn();const next=compose.open(11,8);compose.setText(next,'new');compose.close(old);done();await work;assert.equal(compose.snapshot().scope,next);assert.equal(compose.snapshot().text,'new');compose.open(11,7);assert.equal(compose.snapshot().text,'');
});
test('authorization loss clears all draft text and ignores late send acknowledgement',async t=>{
  const {compose,mode,emit,deauthorize}=fixture(t);let done;mode.sendGate=new Promise(resolve=>done=resolve);const s=compose.open(11,7);compose.setText(s,'private');const work=compose.send(s);await turn();deauthorize();emit({'@type':'updateAuthorizationState',authorization_state:{'@type':'authorizationStateClosed'}});done();await work;assert.equal(compose.snapshot().text,'');assert.equal(compose.snapshot().chatId,0);await assert.rejects(compose.send(s));
});
test('invalid text and targets do not make metadata or mutation requests',async t=>{
  const {compose,requests}=fixture(t);assert.throws(()=>compose.open(11,0));assert.throws(()=>compose.open(11,2147483648));const s=compose.open(11,7);compose.setText(s,'  ');await assert.rejects(compose.send(s));compose.setText(s,'x'.repeat(4097));assert.equal(compose.snapshot().text,'  ');assert.equal(requests.length,0);
});
test('the draft cap preserves all fifty unsent drafts instead of evicting user input',t=>{
  const {compose}=fixture(t);for(let id=1;id<=50;id++){const s=compose.open(11,id);compose.setText(s,`draft ${id}`)}assert.throws(()=>compose.open(11,51));compose.open(11,1);assert.equal(compose.snapshot().text,'draft 1');
});
test('MessageSender includes the typed topic and rejects a wrong-topic response before store merge',async t=>{
  let callback;const sent=[],store=new ChatStore();const client=new TdClient({start(fn){callback=fn},send(json){const r=JSON.parse(json);sent.push(r);callback(JSON.stringify({'@type':'message',id:123,chat_id:11,topic_id:{'@type':'messageTopicForum',forum_topic_id:8},content:{'@type':'messageText',text:{text:'bad'}},'@extra':r['@extra']}))},stop(){}});client.start();const sender=new MessageSender(client,store,{}, {access(){return {canSend:true}}});t.after(async()=>{sender.stop();await client.stop();store.clear()});await assert.rejects(sender.sendTopicText(11,7,'hello',()=>true));assert.deepEqual(sent[0].topic_id,{'@type':'messageTopicForum',forum_topic_id:7});assert.equal(sent[0].reply_to,null);assert.equal(store.listMessages(11).length,0);
});
test('the actual offline service sends once into the chosen topic and preserves the main draft',async t=>{
  const service=new TelegramService(new TdClient(new DemoTransport()),{apiId:1,apiHash:'0'.repeat(32),databaseEncryptionKey:'A'.repeat(43)+'=',databaseDirectory:'/demo',filesDirectory:'/demo-files'});t.after(()=>service.stop());await service.start();await delay(70);await service.social.chat(11);await service.social.group(11);await service.openChat(11);service.composer.change('Main forum draft');const s=service.topicComposer.open(11,102);service.topicComposer.setText(s,'Topic text');await service.topicComposer.send(s);assert.equal(service.topicComposer.snapshot().notice,'发送请求已提交');assert.equal(service.topicComposer.snapshot().text,'');assert.equal(service.composer.snapshot().text,'Main forum draft');await service.forum.open(11,102);assert.equal(service.forum.snapshot().messages.length,1);assert.equal(service.forum.snapshot().messages[0].text,'Topic text');await service.forum.open(11,7);assert.equal(service.forum.snapshot().messages.some(m=>m.text==='Topic text'),false);await service.topics.open(11,'Topic_demo_03');assert.equal(service.topics.snapshot().rows[0].preview,'Topic text');
});

test('reply targets and reply-only drafts stay isolated and snapshots are copied',async t=>{const s=fixture(t);let scope=s.compose.open(11,7);await s.compose.selectReply(scope,20);s.compose.snapshot().reply.preview='forged';assert.equal(s.compose.snapshot().reply.preview,'Chosen reply');s.compose.open(11,8);assert.equal(s.compose.snapshot().reply,undefined);scope=s.compose.open(11,7);assert.equal(s.compose.snapshot().reply.messageId,20);s.compose.clearReply(scope);assert.equal(s.compose.snapshot().reply,undefined)});
test('a reply selection finishing after navigation cannot target the next topic',async t=>{const s=fixture(t),scope=s.compose.open(11,7);s.mode.hold=true;const work=s.compose.selectReply(scope,20);s.compose.open(11,8);for(const reply of s.held)reply({'@type':'ok'});await work;assert.equal(s.compose.snapshot().reply,undefined);s.compose.open(11,7);assert.equal(s.compose.snapshot().reply,undefined);assert.equal(s.compose.snapshot().busy,false)});
test('deletion invalidates a parked reply and blocks sending instead of silently dropping it',async t=>{const s=fixture(t),scope=s.compose.open(11,7);await s.compose.selectReply(scope,20);s.compose.setText(scope,'Keep text');s.compose.open(11,8);s.emit({'@type':'updateDeleteMessages',chat_id:11,message_ids:[20]});const restored=s.compose.open(11,7);assert.equal(s.compose.snapshot().replyInvalid,true);assert.equal(s.compose.snapshot().reply.requiresPrivacy,true);await assert.rejects(s.compose.send(restored));assert.equal(s.calls.length,0);assert.equal(s.compose.snapshot().text,'Keep text');s.compose.clearReply(restored);await s.compose.send(restored);assert.equal(s.calls.length,1)});
test('accepted reply sends clear only their own target and preserve another topic draft',async t=>{const s=fixture(t),scope=s.compose.open(11,7);await s.compose.selectReply(scope,20);s.compose.setText(scope,'Reply body');let done;s.mode.sendGate=new Promise(resolve=>done=resolve);const work=s.compose.send(scope);await turn();const other=s.compose.open(11,8);s.compose.setText(other,'Other');done();await work;assert.equal(s.compose.snapshot().text,'Other');s.compose.open(11,7);assert.equal(s.compose.snapshot().reply,undefined);assert.equal(s.compose.snapshot().text,'');assert.equal(s.calls[0].replyId,20)});
test('unknown reply submissions preserve target and text until explicit acknowledgement',async t=>{const s=fixture(t),scope=s.compose.open(11,7);await s.compose.selectReply(scope,20);s.compose.setText(scope,'Preserve');s.mode.error=new Error('timeout');await s.compose.send(scope);assert.equal(s.compose.snapshot().uncertain,true);s.compose.clearReply(scope);assert.equal(s.compose.snapshot().reply.messageId,20);s.compose.acknowledge(scope);s.compose.clearReply(scope);assert.equal(s.compose.snapshot().reply,undefined);assert.equal(s.compose.snapshot().text,'Preserve')});
test('failed reply revalidation is a known preflight failure and requires reselection',async t=>{const s=fixture(t),scope=s.compose.open(11,7);await s.compose.selectReply(scope,20);s.compose.setText(scope,'Preserve');s.mode.error=new TopicReplyUnavailable();await s.compose.send(scope);assert.equal(s.compose.snapshot().uncertain,false);assert.equal(s.compose.snapshot().replyInvalid,true);assert.equal(s.compose.snapshot().text,'Preserve')});
test('fifty reply-only drafts are not evicted as empty text drafts',async t=>{const s=fixture(t);for(let topic=1;topic<=50;topic++){s.mode.replyTopic=topic;const scope=s.compose.open(11,topic);await s.compose.selectReply(scope,20)}assert.throws(()=>s.compose.open(11,51));s.compose.open(11,1);assert.equal(s.compose.snapshot().reply.messageId,20)});
test('actual offline reply passes exact topic and reply ID, remains in history and leaves the main draft intact',async t=>{const client=new TdClient(new DemoTransport()),service=new TelegramService(client,{apiId:1,apiHash:'0'.repeat(32),databaseEncryptionKey:'A'.repeat(43)+'=',databaseDirectory:'/demo',filesDirectory:'/demo-files'});t.after(()=>service.stop());await service.start();await service.social.chat(11);await service.social.group(11);await service.openChat(11);service.composer.change('Main reply source');const scope=service.topicComposer.open(11,7);await service.topicComposer.selectReply(scope,20*1048576);service.topicComposer.setText(scope,'New topic reply');await service.topicComposer.send(scope);assert.equal(service.topicComposer.snapshot().notice,'发送请求已提交');assert.equal(service.topicComposer.snapshot().reply,undefined);await service.forum.open(11,7);const row=service.forum.snapshot().messages.find(x=>x.text==='New topic reply');assert.equal(row.replyToMessageId,20*1048576);assert.match(row.replyPreview,/话题设计样例/);assert.equal(service.composer.snapshot().text,'Main reply source')});
