import test from 'node:test';
import assert from 'node:assert/strict';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
class Probe {
 synthetic=true;requests=[];demo=new DemoTransport();hold=false;held;
 start(callback){this.demo.start(callback);}send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.hold&&q['@type']==='getOption'){this.held=payload;return;}this.demo.send(payload);}async stop(){await this.demo.stop();}
}
async function fixture(t){const transport=new Probe(),client=new TdClient(transport,1500),service=new TelegramService(client,{apiId:1,apiHash:'0'.repeat(32),databaseEncryptionKey:'A'.repeat(43)+'=',databaseDirectory:'/synthetic/db',filesDirectory:'/synthetic/files'});await service.start();await service.loadChats();t.after(()=>service.stop());return {transport,client,service};}
test('ordinary service startup never silently enables notification group reading',async t=>{
 const s=await fixture(t);assert.equal(s.service.notificationGroupSettings.snapshot().loaded,false);assert.deepEqual(s.service.notificationGroups.snapshot().groups,[]);assert.equal(s.transport.requests.some(q=>q['@type']==='setOption'),false);
});
test('explicit enable produces only synthetic group state, preserving original unread count and unrelated draft',async t=>{
 const s=await fixture(t);await s.service.openChat(4);s.service.composer.change('Keep_notification_draft');await s.service.drafts.flush(4);const unread=s.service.store.getChat(2).unreadCount;await s.service.notificationGroupSettings.refresh();assert.equal(s.service.notificationGroupSettings.snapshot().groupLimit,0);await s.service.notificationGroupSettings.enable();const groups=s.service.notificationGroups.snapshot().groups;assert.equal(groups.length,1);assert.equal(groups[0].chatId,2);assert.ok(groups[0].totalCount>0);assert.equal(s.service.store.getChat(2).unreadCount,unread);assert.equal(s.service.drafts.get(4).text,'Keep_notification_draft');await s.service.notificationGroupSettings.enable();assert.equal(s.transport.requests.filter(q=>q['@type']==='setOption').length,1);assert.equal(s.transport.requests.some(q=>['sendMessage','removeNotification','removeNotificationGroup','processPushNotification'].includes(q['@type'])),false);
});
test('explicitly viewing the original chat supplies a group removal rather than guessing from generic unread updates',async t=>{
 const s=await fixture(t);await s.service.notificationGroupSettings.enable();const group=s.service.notificationGroups.snapshot().groups[0],id=group.notifications[0].messageId;assert.ok(id);await s.client.request('viewMessages',{chat_id:2,message_ids:[id],source:{'@type':'messageSourceChatHistory'},force_read:true});assert.deepEqual(s.service.notificationGroups.snapshot().groups,[]);assert.equal(s.service.store.getChat(2).unreadCount,0);assert.equal(s.transport.requests.some(q=>['removeNotification','removeNotificationGroup'].includes(q['@type'])),false);
});
test('background cancels pre-write configuration and a fresh foreground read can proceed',async t=>{
 const s=await fixture(t);s.transport.hold=true;const work=s.service.notificationGroupSettings.enable();s.service.setVisible(false);s.transport.hold=false;s.transport.demo.send(s.transport.held);await assert.rejects(work);assert.equal(s.transport.requests.some(q=>q['@type']==='setOption'),false);s.service.setVisible(true);await s.service.notificationGroupSettings.refresh();assert.equal(s.service.notificationGroupSettings.snapshot().groupLimit,0);
});
test('service stop synchronously clears configured state and refuses later enables',async t=>{
 const s=await fixture(t);await s.service.notificationGroupSettings.enable();const stopping=s.service.stop();assert.equal(s.service.notificationGroupSettings.snapshot().loaded,false);assert.deepEqual(s.service.notificationGroups.snapshot().groups,[]);await stopping;await assert.rejects(s.service.notificationGroupSettings.enable());
});
