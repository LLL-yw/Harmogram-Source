import test from 'node:test';
import assert from 'node:assert/strict';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
class Probe {
 synthetic=true;requests=[];demo=new DemoTransport();callback;
 start(callback){this.callback=callback;this.demo.start(callback);}send(payload){this.requests.push(JSON.parse(payload));this.demo.send(payload);}async stop(){await this.demo.stop();}
 event(update){this.callback(JSON.stringify(update));}
}
const notification=()=>({'@type':'notification',id:10,date:1800000000,is_silent:false,type:{'@type':'notificationTypeNewMessage',show_preview:false,message:{'@type':'message',id:10485760,chat_id:2,content:{text:'PRIVATE_BODY'}}}});
const replay=()=>({'@type':'updateActiveNotifications',groups:[{'@type':'notificationGroup',id:1,type:{'@type':'notificationGroupTypeMessages'},chat_id:2,total_count:8,notifications:[notification()]}]});
async function fixture(t){const transport=new Probe(),service=new TelegramService(new TdClient(transport,1500),{apiId:1,apiHash:'0'.repeat(32),databaseEncryptionKey:'A'.repeat(43)+'=',databaseDirectory:'/synthetic/db',filesDirectory:'/synthetic/files'});await service.start();await service.loadChats();t.after(()=>service.stop());return {transport,service};}
test('service consumes explicit synthetic TDLib notification updates without modifying unread, drafts or issuing RPCs',async t=>{
 const s=await fixture(t);await s.service.openChat(4);s.service.composer.change('Keep_draft');await s.service.drafts.flush(4);const before=s.service.store.getChat(2).unreadCount,count=s.transport.requests.length;let events=0;s.service.subscribe(()=>events++);s.transport.event(replay());assert.equal(s.service.notificationGroups.snapshot().groups[0].totalCount,8);assert.equal(s.service.store.getChat(2).unreadCount,before);assert.equal(s.service.drafts.get(4).text,'Keep_draft');assert.equal(s.transport.requests.length,count);assert.ok(events>0);assert.doesNotMatch(JSON.stringify(s.service.notificationGroups.snapshot()),/PRIVATE_BODY/);
});
test('terminal authorization clears notification state and ignores late events from the former connection',async t=>{
 const s=await fixture(t);s.transport.event(replay());s.transport.event({'@type':'updateAuthorizationState',authorization_state:{'@type':'authorizationStateLoggingOut'}});assert.deepEqual(s.service.notificationGroups.snapshot().groups,[]);s.transport.event(replay());assert.deepEqual(s.service.notificationGroups.snapshot().groups,[]);
});
test('service stop clears projection synchronously before shutdown and late notifications cannot revive it',async t=>{
 const s=await fixture(t);s.transport.event(replay());const stop=s.service.stop();assert.deepEqual(s.service.notificationGroups.snapshot().groups,[]);s.transport.event(replay());await stop;assert.deepEqual(s.service.notificationGroups.snapshot().groups,[]);
});
test('ordinary message arrivals are not fabricated into system notifications',async t=>{
 const s=await fixture(t);s.transport.event({'@type':'updateNewMessage',message:{'@type':'message',id:999*1048576,chat_id:2,date:1800000000,is_outgoing:false,content:{'@type':'messageText',text:{'@type':'formattedText',text:'Synthetic ordinary message',entities:[]}}}});assert.deepEqual(s.service.notificationGroups.snapshot().groups,[]);assert.equal(s.transport.requests.some(q=>['removeNotification','removeNotificationGroup','processPushNotification'].includes(q['@type'])),false);
});

test('service retains per-notice settings routing without resolving messages or altering current chat, draft or unread',async t=>{
 const s=await fixture(t);await s.service.openChat(4);s.service.composer.change('Keep_delivery_draft');await s.service.drafts.flush(4);const before=s.transport.requests.length,unread=s.service.store.getChat(2).unreadCount;
 const live=notification();live.type.message.is_outgoing=false;live.type.message.sending_state=null;
 s.transport.event({'@type':'updateConnectionState',state:{'@type':'connectionStateReady'}});
 s.transport.event({'@type':'updateNotificationGroup',notification_group_id:1,type:{'@type':'notificationGroupTypeMessages'},chat_id:2,notification_settings_chat_id:-20,notification_sound_id:'9007199254740993',total_count:8,added_notifications:[live],removed_notification_ids:[]});
 const context=s.service.notificationGroups.deliveryCandidate(1,10);assert.equal(context.settingsChatId,-20);assert.equal(context.chatId,2);assert.equal(context.showPreview,false);assert.equal(s.service.notificationGroups.deliveryCurrent(context),true);
 assert.equal(s.transport.requests.length,before);assert.equal(s.service.store.getChat(2).unreadCount,unread);assert.equal(s.service.drafts.get(4).text,'Keep_delivery_draft');assert.doesNotMatch(JSON.stringify(context),/PRIVATE_BODY/);
 s.transport.event({'@type':'updateChatNotificationSettings',chat_id:-20,notification_settings:{}});assert.equal(s.service.notificationGroups.deliveryCurrent(context),false);assert.equal(s.service.notificationGroups.snapshot().groups.length,1);assert.equal(s.transport.requests.length,before);
});

test('service shutdown revokes live delivery context before transport has finished closing',async t=>{
 const s=await fixture(t),live=notification();live.type.message.is_outgoing=false;live.type.message.sending_state=null;s.transport.event({'@type':'updateConnectionState',state:{'@type':'connectionStateReady'}});
 const event={'@type':'updateNotificationGroup',notification_group_id:1,type:{'@type':'notificationGroupTypeMessages'},chat_id:2,notification_settings_chat_id:2,notification_sound_id:'0',total_count:8,added_notifications:[live],removed_notification_ids:[]};s.transport.event(event);const context=s.service.notificationGroups.deliveryCandidate(1,10);assert.ok(context);const stop=s.service.stop();assert.equal(s.service.notificationGroups.deliveryCurrent(context),false);s.transport.event(event);assert.equal(s.service.notificationGroups.deliveryCandidate(1,10),undefined);await stop;
});
