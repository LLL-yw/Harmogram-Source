import test from 'node:test';
import assert from 'node:assert/strict';
import {ChatActivity} from '../entry/src/main/ets/core/ChatActivity.ts';
import {ChatStore} from '../entry/src/main/ets/core/ChatStore.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {setTimeout as delay} from 'node:timers/promises';

class ManualClock {
  time=10000; sequence=0; tasks=new Map();
  now=()=>this.time;
  later=(task,delay)=>{const id=++this.sequence;this.tasks.set(id,{task,at:this.time+delay});return id;};
  cancel=id=>this.tasks.delete(id);
  advance(ms){const end=this.time+ms;for(let turns=0;turns<1000;turns++){const next=[...this.tasks].filter(([,value])=>value.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next){this.time=end;return;}this.time=next[1].at;this.tasks.delete(next[0]);next[1].task();}throw new Error('timer spin');}
}
class Transport {
  requests=[]; callback; automatic=true;
  start(callback){this.callback=callback;}
  send(payload){const request=JSON.parse(payload);this.requests.push(request);if(this.automatic)this.respond(request,{'@type':'ok'});}
  respond(request,value){this.callback?.(JSON.stringify({...value,'@extra':request['@extra']}));}
  async stop(){this.callback=undefined;}
}
const settle=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
const update=(id=1001,action='chatActionTyping',fields={})=>({'@type':'updateChatAction',chat_id:2,topic_id:null,sender_id:{'@type':'messageSenderUser',user_id:id},action:{'@type':action},...fields});
async function fixture(t){
  const transport=new Transport(),client=new TdClient(transport,500),store=new ChatStore(),clock=new ManualClock();client.start();
  [[1,'chatTypePrivate',1000],[2,'chatTypeBasicGroup',2],[3,'chatTypeSupergroup',3],[4,'chatTypePrivate',1002],[5,'chatTypeSupergroup',5],[6,'chatTypeSecret',6]].forEach(([id,type,peer])=>store.mergeChat({'@type':'chat',id,title:`chat ${id}`,type:{'@type':type,user_id:peer,basic_group_id:peer,supergroup_id:peer,is_channel:id===5}}));
  store.apply({'@type':'updateUser',user:{'@type':'user',id:1001,first_name:'小雨',last_name:'林'}});
  store.apply({'@type':'updateUser',user:{'@type':'user',id:1002,first_name:'阿明'}});
  const allowed={value:true},activity=new ChatActivity(client,store,()=>allowed.value,()=>1000,clock);
  t.after(async()=>{activity.stop();await client.stop();store.flush();});activity.select(2);
  return {activity,clock,store,client,transport,allowed};
}
test('current-chat incoming typing, recording and uploads show hydrated names and copied sender state',async t=>{
  const {activity}=await fixture(t);activity.apply(update());activity.apply(update(1002,'chatActionRecordingVoiceNote'));
  const state=activity.snapshot();assert.match(state.label,/小雨 林正在输入/);assert.match(state.label,/阿明正在录音/);assert.equal(state.senders.length,2);
  state.senders[0].action='changed';assert.equal(activity.snapshot().senders[0].action,'chatActionTyping');
  activity.apply(update(1001,'chatActionUploadingPhoto',{action:{'@type':'chatActionUploadingPhoto',progress:300}}));assert.equal(activity.snapshot().senders.at(-1).progress,100);
});
test('incoming cancel and exact 5.5 second expiry remove stale activity without timer spin',async t=>{
  const {activity,clock}=await fixture(t);activity.apply(update());clock.advance(5499);assert.equal(activity.snapshot().senders.length,1);clock.advance(1);assert.equal(activity.snapshot().label,'');assert.equal(clock.tasks.size,0);
  activity.apply(update());activity.apply(update(1001,'chatActionCancel'));assert.equal(activity.snapshot().senders.length,0);
});
test('other chats/topics/self/unknown/unsafe senders are excluded; supported chat senders remain distinct',async t=>{
  const {activity}=await fixture(t);activity.apply(update(1000));activity.apply(update(1001,'chatActionTyping',{chat_id:4}));activity.apply(update(1001,'chatActionTyping',{topic_id:{'@type':'messageTopicForum',forum_topic_id:8}}));activity.apply(update(-1));activity.apply(update(Number.MAX_SAFE_INTEGER+1));assert.equal(activity.snapshot().senders.length,0);
  activity.apply(update(1001,'chatActionWatchingAnimations'));assert.equal(activity.snapshot().label,'');
  activity.apply(update(1,'chatActionTyping',{sender_id:{'@type':'messageSenderChat',chat_id:-99}}));assert.equal(activity.snapshot().senders[0].key,'chat:-99');
});
test('incoming budget is 32 senders, replacement is recent, and navigation/background clear visible identity',async t=>{
  const {activity}=await fixture(t);for(let id=1100;id<1140;id++)activity.apply(update(id));assert.equal(activity.snapshot().senders.length,32);assert.match(activity.snapshot().label,/32 人/);assert.equal(activity.snapshot().senders[0].id,1108);
  activity.setVisible(false);assert.equal(activity.snapshot().label,'');activity.apply(update());assert.equal(activity.snapshot().label,'');activity.setVisible(true);activity.apply(update());assert.ok(activity.snapshot().label);activity.select(4);assert.equal(activity.snapshot().label,'');
});
test('only focused foreground user edits announce typing; requests contain no draft text and use nullable topic/cancel',async t=>{
  const {activity,transport}=await fixture(t);activity.typing(2,true);assert.equal(transport.requests.length,0);activity.focus(2,true);activity.typing(2,true);await settle();
  assert.equal(transport.requests.length,1);assert.deepEqual(transport.requests[0].action,{'@type':'chatActionTyping'});assert.equal(transport.requests[0].topic_id,null);assert.equal(transport.requests[0].business_connection_id,'');assert.equal('text' in transport.requests[0],false);
  activity.typing(2,false);await settle();assert.equal(transport.requests[1].action,null);
});
test('typing throttles 4 seconds, refreshes only after new edits and cancels 5.5 seconds after the last edit',async t=>{
  const {activity,transport,clock}=await fixture(t);activity.focus(2,true);activity.typing(2,true);await settle();clock.advance(1000);activity.typing(2,true);await settle();assert.equal(transport.requests.length,1);
  clock.advance(2999);await settle();assert.equal(transport.requests.length,1);clock.advance(1);await settle();assert.equal(transport.requests.length,2);clock.advance(2499);await settle();assert.equal(transport.requests.length,2);clock.advance(1);await settle();assert.equal(transport.requests.length,3);assert.equal(transport.requests[2].action,null);assert.equal(clock.tasks.size,0);
});
test('cancel is serialized behind pending typing; late completion cannot revive a blurred composer',async t=>{
  const {activity,transport}=await fixture(t);transport.automatic=false;activity.focus(2,true);activity.typing(2,true);activity.focus(2,false);assert.equal(transport.requests.length,1);
  transport.respond(transport.requests[0],{'@type':'ok'});await settle();assert.equal(transport.requests.length,2);assert.equal(transport.requests[1].action,null);transport.respond(transport.requests[1],{'@type':'ok'});await settle();assert.equal(transport.requests.length,2);
});
test('background, switched chat, lost permission, channel, secret and saved messages do not leak typing',async t=>{
  const {activity,transport,allowed}=await fixture(t);activity.focus(2,true);activity.typing(2,true);await settle();activity.setVisible(false);await settle();assert.equal(transport.requests.at(-1).action,null);
  activity.setVisible(true);activity.typing(2,true);assert.equal(transport.requests.length,2);activity.focus(2,true);allowed.value=false;activity.typing(2,true);assert.equal(transport.requests.length,2);
  allowed.value=true;for(const chat of [1,5,6]){activity.select(chat);activity.focus(chat,true);activity.typing(chat,true);}await settle();assert.equal(transport.requests.length,2);
  activity.select(4);activity.focus(4,true);activity.typing(4,true);await settle();assert.equal(transport.requests.at(-1).chat_id,4);activity.select(2);await settle();assert.equal(transport.requests.at(-1).action,null);assert.equal(transport.requests.at(-1).chat_id,4);
});
test('typing failures remain ephemeral, do not retry without edits, and stop removes all local timers',async t=>{
  const {activity,transport,clock}=await fixture(t);transport.automatic=false;activity.focus(2,true);activity.typing(2,true);transport.respond(transport.requests[0],{'@type':'error',code:429,message:'limit'});await settle();clock.advance(4000);await settle();assert.equal(transport.requests.length,1);
  activity.apply(update());activity.stop();await settle();assert.equal(clock.tasks.size,0);assert.equal(activity.snapshot().label,'');activity.typing(2,true);assert.equal(transport.requests.length,2);transport.respond(transport.requests[1],{'@type':'ok'});await settle();assert.equal(transport.requests.length,2);
});
test('permission updates cancel acknowledged outgoing activity without waiting for another keystroke',async t=>{
  const {activity,transport,allowed}=await fixture(t);activity.focus(2,true);activity.typing(2,true);await settle();allowed.value=false;activity.refreshAccess();await settle();assert.equal(transport.requests.length,2);assert.equal(transport.requests[1].action,null);
});
class RecordingDemo extends DemoTransport {
  requests=[];
  send(payload){this.requests.push(JSON.parse(payload));super.send(payload);}
  calls(type){return this.requests.filter(request=>request['@type']===type);}
}
async function serviceFixture(t){const transport=new RecordingDemo(),service=new TelegramService(new TdClient(transport,1000),{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(2);await delay(30);return {service,transport};}
test('service routes demo activity and cancels typing for selection and navigation while drafts remain',async t=>{
  const {service,transport}=await serviceFixture(t);assert.match(service.activity.snapshot().label,/正在输入/);service.composer.change('activity draft');service.activity.focus(2,true);service.activity.typing(2,true);await delay(30);
  service.selection.enter(2,300*1048576);await delay(30);assert.equal(transport.calls('sendChatAction').at(-1).action,null);assert.equal(service.composer.snapshot().text,'activity draft');
  await service.openChat(4);assert.equal(service.selection.snapshot().chatId,0);assert.equal(service.activity.snapshot().chatId,4);assert.equal(service.activity.snapshot().label,'');assert.equal(service.drafts.get(2).text,'activity draft');
});
test('service visibility and message submit cancel typing without changing message content',async t=>{
  const {service,transport}=await serviceFixture(t);service.activity.focus(2,true);service.activity.typing(2,true);await delay(30);service.setVisible(false);await delay(30);assert.equal(transport.calls('sendChatAction').at(-1).action,null);assert.equal(service.activity.snapshot().label,'');
  service.setVisible(true);service.activity.focus(2,true);service.composer.change('only this message is sent');service.activity.typing(2,true);await delay(30);await service.composer.submit();await delay(30);
  assert.equal(transport.calls('sendChatAction').at(-1).action,null);assert.equal(transport.calls('sendMessage').at(-1).input_message_content.text.text,'only this message is sent');
});
