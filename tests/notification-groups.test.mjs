import test from 'node:test';
import assert from 'node:assert/strict';
import { NotificationGroups } from '../entry/src/main/ets/core/NotificationGroups.ts';

const notice=(id=10,chat=2)=>({'@type':'notification',id,date:1800000000,is_silent:false,type:{'@type':'notificationTypeNewMessage',show_preview:true,message:{'@type':'message',id:id*1048576,chat_id:chat,content:{'@type':'messageText',text:{text:'PRIVATE_BODY'}},sender_id:{user_id:111},file:{path:'/PRIVATE_PATH'}}}});
const group=(id=1,chat=2,notifications=[notice()])=>({'@type':'notificationGroup',id,type:{'@type':'notificationGroupTypeMessages'},chat_id:chat,total_count:9,notifications});
const replay=groups=>({'@type':'updateActiveNotifications',groups});
const delta=(id=1,added=[],removed=[],total=9)=>({'@type':'updateNotificationGroup',notification_group_id:id,type:{'@type':'notificationGroupTypeMessages'},chat_id:2,notification_settings_chat_id:2,notification_sound_id:'9007199254740993',total_count:total,added_notifications:added,removed_notification_ids:removed});
const ready=()=>{const value=new NotificationGroups();value.setAuthorized(true);return value;};

test('startup replay keeps exact IDs and server totals while discarding all preview content',()=>{
 const value=ready();value.apply(replay([group()]));const snapshot=value.snapshot();assert.equal(snapshot.restored,true);assert.equal(snapshot.groups[0].totalCount,9);assert.deepEqual(snapshot.groups[0].notifications,[{id:10,date:1800000000,silent:false,kind:'message',messageId:10485760}]);
 for(const privateText of ['PRIVATE_BODY','PRIVATE_PATH','show_preview','sender_id','notification_sound_id'])assert.equal(JSON.stringify(snapshot).includes(privateText),false);
});
test('pre-ready replay stays hidden until authorization and unrelated updates do not notify',()=>{
 const value=new NotificationGroups();let events=0;value.subscribe(()=>events++);value.apply(replay([group()]));assert.deepEqual(value.snapshot().groups,[]);value.setAuthorized(true);assert.equal(value.snapshot().groups.length,1);const before=events;value.apply({'@type':'updateUnreadMessageCount',unread_count:900});assert.equal(events,before);assert.equal(value.snapshot().groups[0].totalCount,9);
});
test('initial replay replaces only the initial connection state, never newer incremental changes',()=>{
 const value=ready();value.apply(delta(1,[notice(11)]));value.apply(replay([group()]));assert.deepEqual(value.snapshot().groups[0].notifications.map(n=>n.id),[11]);assert.equal(value.snapshot().restored,false);
 const second=ready();second.apply(replay([group()]));second.apply(replay([]));assert.equal(second.snapshot().groups.length,1);
});
test('incremental removals precede additions, replace matching IDs and preserve exact total counts',()=>{
 const value=ready();value.apply(replay([group(1,2,[notice(10),notice(11)])]));const changed=notice(11);changed.is_silent=true;value.apply(delta(1,[changed,notice(12)],[10,11],99));const snapshot=value.snapshot();assert.equal(snapshot.groups[0].totalCount,99);assert.deepEqual(snapshot.groups[0].notifications.map(n=>[n.id,n.silent]),[[11,true],[12,false]]);
});
test('zero server total removes a whole group even with retained cached entries',()=>{
 const value=ready();value.apply(replay([group()]));value.apply(delta(1,[],[],0));assert.deepEqual(value.snapshot().groups,[]);value.apply(delta(1,[],[],4));assert.equal(value.snapshot().groups[0].totalCount,4);assert.deepEqual(value.snapshot().groups[0].notifications,[]);
});
test('editing an existing notification replaces its sanitized metadata without adding unknown entries',()=>{
 const value=ready();value.apply(replay([group()]));const edited=notice();edited.is_silent=true;value.apply({'@type':'updateNotification',notification_group_id:1,notification:edited});assert.equal(value.snapshot().groups[0].notifications[0].silent,true);value.apply({'@type':'updateNotification',notification_group_id:1,notification:notice(99)});assert.equal(value.snapshot().groups[0].notifications.length,1);value.apply({'@type':'updateNotification',notification_group_id:2,notification:notice(99)});assert.equal(value.snapshot().groups.length,1);
});
test('message and mention group type changes retain compatible entries without changing chat ownership',()=>{
 const value=ready();value.apply(replay([group()]));value.apply({...delta(),type:{'@type':'notificationGroupTypeMentions'}});assert.equal(value.snapshot().groups[0].kind,'mentions');assert.equal(value.snapshot().groups[0].notifications[0].kind,'message');value.apply({...delta(),chat_id:3});assert.equal(value.snapshot().unavailable,true);assert.deepEqual(value.snapshot().groups,[]);
});
test('other group type changes never retain an ordinary history deep link',()=>{
 const value=ready();value.apply(replay([group()]));value.apply({...delta(),type:{'@type':'notificationGroupTypeCalls'}});assert.equal(value.snapshot().groups[0].notifications[0].kind,'unsupported');assert.equal(value.snapshot().groups[0].notifications[0].messageId,0);
});
test('push notifications never expose sender, payload or an ordinary message history position',()=>{
 const value=ready(),push=notice();push.type={'@type':'notificationTypeNewPushMessage',message_id:9007199254740991,sender_name:'PRIVATE_SENDER',sender_id:{user_id:4},is_outgoing:false,content:{text:'PRIVATE_PUSH'}};value.apply(replay([group(1,2,[push])]));assert.equal(value.snapshot().groups[0].notifications[0].kind,'push');assert.equal(value.snapshot().groups[0].notifications[0].messageId,0);assert.doesNotMatch(JSON.stringify(value.snapshot()),/PRIVATE|9007199254740991/);
});
test('secret and call events remain generic without retaining call identifiers',()=>{
 const value=ready(),secret=notice(),call=notice(11,3);secret.type={'@type':'notificationTypeNewSecretChat'};call.type={'@type':'notificationTypeNewCall',call_id:123456};value.apply(replay([{...group(1,2,[secret]),type:{'@type':'notificationGroupTypeSecretChat'}},{...group(2,3,[call]),type:{'@type':'notificationGroupTypeCalls'}}]));assert.deepEqual(value.snapshot().groups.map(g=>g.notifications[0].kind),['call','secret']);assert.equal(JSON.stringify(value.snapshot()).includes('123456'),false);
});
test('unknown future notification variants remain generic, with no copied data or invented navigation',()=>{
 const value=ready(),future=notice();future.type={'@type':'notificationTypeFuture',private:'PRIVATE_FUTURE'};value.apply(replay([group(1,2,[future])]));assert.equal(value.snapshot().groups[0].notifications[0].kind,'unsupported');assert.equal(value.snapshot().groups[0].notifications[0].messageId,0);assert.doesNotMatch(JSON.stringify(value.snapshot()),/PRIVATE/);
});
test('pending flags are server-owned and independent of group and unread counts',()=>{
 const value=ready();value.apply(replay([group()]));for(const [delayed,unreceived] of [[true,false],[false,true],[false,false]]){value.apply({'@type':'updateHavePendingNotifications',have_delayed_notifications:delayed,have_unreceived_notifications:unreceived});assert.equal(value.snapshot().pending,delayed||unreceived);assert.equal(value.snapshot().groups[0].totalCount,9);}
});
test('snapshots and input mutations cannot modify retained projection state',()=>{
 const value=ready(),raw=group();value.apply(replay([raw]));raw.notifications[0].date=1;raw.total_count=1;const first=value.snapshot();first.groups[0].notifications[0].date=2;first.groups[0].totalCount=2;first.groups.length=0;const second=value.snapshot();assert.equal(second.groups[0].totalCount,9);assert.equal(second.groups[0].notifications[0].date,1800000000);
});
test('malformed replay is atomic and latches unavailable rather than showing a partial snapshot',()=>{
 for(const edit of [g=>g.id=0,g=>g.id=1.5,g=>g.chat_id=0,g=>g.chat_id=Number.MAX_SAFE_INTEGER+1,g=>g.total_count=-1,g=>g.type={'@type':'toString'},g=>g.notifications[0].type.message.chat_id=3,g=>g.notifications[0].type.show_preview='true',g=>g.notifications.push(notice())]){
  const value=ready(),bad=group(2);edit(bad);value.apply(replay([group(),bad]));assert.equal(value.snapshot().unavailable,true);assert.deepEqual(value.snapshot().groups,[]);value.apply(replay([group()]));assert.deepEqual(value.snapshot().groups,[]);
 }
});
test('duplicate group IDs and notification lists beyond the bounded cache fail closed',()=>{
 for(const groups of [[group(),group()],[group(1,2,Array.from({length:101},(_,i)=>notice(i+1)))],Array.from({length:101},(_,i)=>group(i+1))]){
  const value=ready();value.apply(replay(groups));assert.equal(value.snapshot().unavailable,true);assert.deepEqual(value.snapshot().groups,[]);
 }
});
test('malformed deltas remove stale state and cannot silently continue publishing',()=>{
 for(const edit of [v=>v.total_count='9',v=>v.removed_notification_ids=[0],v=>v.removed_notification_ids=[10,10],v=>v.added_notifications=[notice(11),notice(11)]]){
  const value=ready();value.apply(replay([group()]));const update=delta();edit(update);value.apply(update);assert.equal(value.snapshot().unavailable,true);value.apply(delta(2,[notice(11)]));assert.deepEqual(value.snapshot().groups,[]);
 }
});
test('incremental cache growth is bounded as strictly as startup replay',()=>{
 const value=ready();value.apply(replay([group(1,2,Array.from({length:100},(_,i)=>notice(i+1)))]));value.apply(delta(1,[notice(101)]));assert.equal(value.snapshot().unavailable,true);
 const second=ready();for(let id=1;id<=100;id++)second.apply(delta(id,[]));assert.equal(second.snapshot().groups.length,100);second.apply(delta(101,[]));assert.equal(second.snapshot().unavailable,true);assert.deepEqual(second.snapshot().groups,[]);
});
test('authorization loss clears old data and resets the startup replay epoch',()=>{
 const value=ready();value.apply(replay([group()]));value.setAuthorized(false);assert.deepEqual(value.snapshot().groups,[]);value.apply(replay([group(2,3,[notice(20,3)])]));assert.deepEqual(value.snapshot().groups,[]);value.setAuthorized(true);assert.deepEqual(value.snapshot().groups.map(g=>g.chatId),[3]);
});
test('stop is permanent, clears sensitive metadata and releases listener ownership',()=>{
 const value=ready();let events=0;const unsubscribe=value.subscribe(()=>events++);value.apply(replay([group()]));value.stop();const before=events;value.setAuthorized(true);value.apply(replay([group()]));value.stop();unsubscribe();assert.deepEqual(value.snapshot().groups,[]);assert.equal(events,before);
});
