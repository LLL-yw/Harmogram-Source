import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as turn} from 'node:timers/promises';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {ForumTopicReads} from '../entry/src/main/ets/core/ForumTopicReads.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
const last=(id=20)=>({'@type':'message',chat_id:11,id:id*1048576,topic_id:{'@type':'messageTopicForum',forum_topic_id:7},sending_state:null});
function fixture(t){let cb,allowed=true,clock=1000;const calls=[],mode={chat:{},group:{},info:{},topic:{},last:last(),unread:3,hold:undefined,afterView:undefined,viewResult:{'@type':'ok'}};
 const client=new TdClient({start(fn){cb=fn},send(payload){const r=JSON.parse(payload);calls.push(r);const reply=value=>cb(JSON.stringify({...value,'@extra':r['@extra']}));if(mode.hold?.(r,reply))return;
  if(r['@type']==='getChat')reply({'@type':'chat',id:11,type:{'@type':'chatTypeSupergroup',supergroup_id:110,is_channel:false},...mode.chat});
  else if(r['@type']==='getSupergroup')reply({'@type':'supergroup',id:110,is_channel:false,is_forum:true,...mode.group});
  else if(r['@type']==='getForumTopic')reply({'@type':'forumTopic',info:{'@type':'forumTopicInfo',chat_id:11,forum_topic_id:7,name:'Design',is_hidden:false,...mode.info},unread_count:mode.unread,last_message:mode.last,...mode.topic});
  else if(r['@type']==='viewMessages'){mode.unread=0;mode.afterView?.();reply(mode.viewResult)}
 },async stop(){}});client.start();const actor=new ForumTopicReads(client,()=>allowed,()=>clock);t.after(async()=>{actor.stop();await client.stop()});return{actor,mode,calls,advance(ms){clock+=ms},deny(){allowed=false},allow(){allowed=true},emit(value){cb(JSON.stringify(value))}};
}
test('opening an explicit topic-read confirmation reads fresh authority and range without marking anything',async t=>{
 const s=fixture(t);await s.actor.open(11,7);assert.equal(s.actor.snapshot().ready,true);assert.equal(s.actor.snapshot().unread,3);assert.equal(s.actor.snapshot().throughId,20*1048576);assert.deepEqual(s.calls.map(x=>x['@type']),['getChat','getSupergroup','getForumTopic']);s.actor.snapshot().name='Forged';assert.equal(s.actor.snapshot().name,'Design');
});
test('confirmation uses only the exact topic message with the pinned forum source and clears count after readback',async t=>{
 const s=fixture(t);await s.actor.open(11,7);const scope=s.actor.snapshot().scope;await s.actor.commit(scope);const r=s.calls.find(x=>x['@type']==='viewMessages');assert.equal(r.chat_id,11);assert.deepEqual(r.message_ids,[20*1048576]);assert.deepEqual(r.source,{'@type':'messageSourceForumTopicHistory'});assert.equal(r.force_read,true);assert.equal(s.actor.snapshot().unread,0);assert.equal(s.actor.snapshot().notice,'话题已读，已回读确认');assert.equal(s.calls.at(-1)['@type'],'getForumTopic');await assert.rejects(s.actor.commit(scope));assert.equal(s.calls.filter(x=>x['@type']==='viewMessages').length,1);
});
test('an acknowledgement does not invent zero unread when a fresh readback still has new messages',async t=>{
 const s=fixture(t);await s.actor.open(11,7);s.mode.afterView=()=>{s.mode.unread=2;s.mode.last=last(21)};await s.actor.commit(s.actor.snapshot().scope);assert.equal(s.actor.snapshot().unread,2);assert.match(s.actor.snapshot().notice,/仍有未读/);assert.equal(s.actor.snapshot().ready,false);
});
test('a changed last message or renamed topic requires a fresh confirmation before any write',async t=>{
 for(const change of [s=>{s.mode.last=last(21)},s=>{s.mode.info={name:'New name'}}]){const s=fixture(t);await s.actor.open(11,7);change(s);await s.actor.commit(s.actor.snapshot().scope);assert.equal(s.calls.some(x=>x['@type']==='viewMessages'),false);assert.equal(s.actor.snapshot().uncertain,false);assert.match(s.actor.snapshot().error,/未提交/)}
});
test('cross-topic, wrong-chat, pending and scheduled latest messages never become a read range',async t=>{
 for(const patch of [{chat_id:12},{id:0},{id:1.5},{topic_id:{'@type':'messageTopicForum',forum_topic_id:8}},{topic_id:null},{sending_state:{'@type':'messageSendingStatePending'}},{scheduling_state:{'@type':'messageSchedulingStateSendWhenOnline'}}]){const s=fixture(t);s.mode.last={...last(),...patch};await s.actor.open(11,7);assert.equal(s.actor.snapshot().ready,false);assert.equal(s.actor.snapshot().throughId,0);assert.equal(s.calls.some(x=>x['@type']==='viewMessages'),false)}
});
test('hidden topics, unavailable counts and missing ranges fail closed, while an already read empty topic needs no write',async t=>{
 for(const configure of [s=>s.mode.info={is_hidden:true},s=>s.mode.unread=-1,s=>s.mode.unread=undefined,s=>s.mode.last=null]){const s=fixture(t);configure(s);await s.actor.open(11,7);assert.equal(s.actor.snapshot().ready,false)}
 const s=fixture(t);s.mode.unread=0;s.mode.last=null;await s.actor.open(11,7);assert.equal(s.actor.snapshot().unread,0);assert.equal(s.actor.snapshot().notice,'当前话题已读，无需提交');await assert.rejects(s.actor.commit(s.actor.snapshot().scope));assert.equal(s.calls.some(x=>x['@type']==='viewMessages'),false);
});
test('fresh authority revocation and expiry cannot dispatch a topic read using cached confirmation',async t=>{
 for(const change of [s=>s.mode.group={is_forum:false},s=>s.mode.chat={type:{'@type':'chatTypeSecret'}},s=>s.advance(60001),s=>s.advance(-1)]){const s=fixture(t);await s.actor.open(11,7);change(s);await s.actor.commit(s.actor.snapshot().scope);assert.equal(s.calls.some(x=>x['@type']==='viewMessages'),false);assert.equal(s.actor.snapshot().ready,false)}
});
test('known topic/authority changes invalidate confirmation but other topics and unread counter events do not',async t=>{
 const s=fixture(t);await s.actor.open(11,7);s.emit({'@type':'updateForumTopicInfo',info:{chat_id:11,forum_topic_id:8}});s.emit({'@type':'updateChatReadInbox',chat_id:11});assert.equal(s.actor.snapshot().ready,true);s.emit({'@type':'updateNewMessage',message:last(21)});assert.equal(s.actor.snapshot().ready,false);await assert.rejects(s.actor.commit(s.actor.snapshot().scope));assert.equal(s.calls.some(x=>x['@type']==='viewMessages'),false);
});
test('closing during preflight prevents a late authority result from submitting a read',async t=>{
 const s=fixture(t);await s.actor.open(11,7);let finish;s.mode.hold=(r,reply)=>{if(r['@type']==='getChat'){finish=reply;return true}};const scope=s.actor.snapshot().scope,work=s.actor.commit(scope);await turn();s.actor.close(scope);finish({'@type':'chat',id:11,type:{'@type':'chatTypeSupergroup',supergroup_id:110,is_channel:false}});await work;assert.equal(s.calls.some(x=>x['@type']==='viewMessages'),false);assert.equal(s.actor.snapshot().chatId,0);
});
test('authorization loss during a submitted read drops local data and ignores the late acknowledgement',async t=>{
 const s=fixture(t);await s.actor.open(11,7);let finish;s.mode.hold=(r,reply)=>{if(r['@type']==='viewMessages'){finish=reply;return true}};const work=s.actor.commit(s.actor.snapshot().scope);await turn();s.deny();s.emit({'@type':'updateAuthorizationState',authorization_state:{'@type':'authorizationStateClosed'}});finish({'@type':'ok'});await work;assert.equal(s.actor.snapshot().chatId,0);assert.equal(s.actor.snapshot().unread,-1);assert.equal(s.calls.filter(x=>x['@type']==='viewMessages').length,1);
});
test('a rejected readback after submission stays uncertain without retry or an optimistic count change',async t=>{
 const s=fixture(t);await s.actor.open(11,7);s.mode.afterView=()=>{s.mode.topic={'@type':'error',code:403,message:'/private/readback'}};await s.actor.commit(s.actor.snapshot().scope);assert.equal(s.actor.snapshot().unread,3);assert.equal(s.actor.snapshot().uncertain,true);assert.doesNotMatch(s.actor.snapshot().error,/private/);await assert.rejects(s.actor.commit(s.actor.snapshot().scope));assert.equal(s.calls.filter(x=>x['@type']==='viewMessages').length,1);
});
test('another device reading the same target before confirmation avoids an unnecessary submission',async t=>{
 const s=fixture(t);await s.actor.open(11,7);s.mode.unread=0;await s.actor.commit(s.actor.snapshot().scope);assert.equal(s.actor.snapshot().unread,0);assert.equal(s.actor.snapshot().notice,'当前话题已读，无需提交');assert.equal(s.calls.some(x=>x['@type']==='viewMessages'),false);
});
test('actual synthetic per-topic read persists in the directory without changing another topic, main-chat receipt or draft',async t=>{
 const service=new TelegramService(new TdClient(new DemoTransport()),{apiId:1,apiHash:'0'.repeat(32),databaseEncryptionKey:'A'.repeat(43)+'=',databaseDirectory:'/demo',filesDirectory:'/demo-files'});t.after(()=>service.stop());await service.start();await service.social.chat(11);await service.social.group(11);await service.openChat(1);service.composer.change('Topic_read_source');await service.topics.open(11);const before=service.topics.snapshot(),other=before.rows.find(x=>x.id===8);assert.equal(before.rows.find(x=>x.id===7).unread,3);const main=service.store.getChat(11)?.unreadCount;await service.topicReads.open(11,7);assert.equal(service.topicReads.snapshot().unread,3);await service.topicReads.commit(service.topicReads.snapshot().scope);assert.equal(service.topicReads.snapshot().unread,0);await service.topics.open(11);assert.equal(service.topics.snapshot().rows.find(x=>x.id===7).unread,0);assert.equal(service.topics.snapshot().rows.find(x=>x.id===8).unread,other.unread);assert.equal(service.store.getChat(11)?.unreadCount,main);assert.equal(service.composer.snapshot().chatId,1);assert.equal(service.composer.snapshot().text,'Topic_read_source');
});
test('foreground loss during preflight cannot leave a permanently busy confirmation or submit a read',async t=>{
 const s=fixture(t);await s.actor.open(11,7);let finish;s.mode.hold=(r,reply)=>{if(r['@type']==='getChat'){finish=reply;return true}};const work=s.actor.commit(s.actor.snapshot().scope);await turn();s.deny();finish({'@type':'chat',id:11,type:{'@type':'chatTypeSupergroup',supergroup_id:110,is_channel:false}});await work;assert.equal(s.actor.snapshot().busy,false);assert.equal(s.actor.snapshot().ready,false);assert.equal(s.calls.some(x=>x['@type']==='viewMessages'),false);s.allow();s.mode.hold=undefined;await s.actor.open(11,7);assert.equal(s.actor.snapshot().ready,true);
});
test('foreground loss after dispatch retains uncertainty and can recover by a fresh read without replay',async t=>{
 const s=fixture(t);await s.actor.open(11,7);let finish;s.mode.hold=(r,reply)=>{if(r['@type']==='viewMessages'){finish=reply;return true}};const work=s.actor.commit(s.actor.snapshot().scope);await turn();s.deny();finish({'@type':'ok'});await work;assert.equal(s.actor.snapshot().busy,false);assert.equal(s.actor.snapshot().uncertain,true);assert.equal(s.actor.snapshot().unread,3);s.allow();s.mode.hold=undefined;s.mode.unread=0;await s.actor.open(11,7);assert.equal(s.actor.snapshot().notice,'当前话题已读，无需提交');assert.equal(s.calls.filter(x=>x['@type']==='viewMessages').length,1);
});
