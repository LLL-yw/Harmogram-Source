import test from 'node:test';
import assert from 'node:assert/strict';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { ChatNotifications, chatMuteLabel, remainingMute, decodeNotificationSettings } from '../entry/src/main/ets/core/ChatNotifications.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
const settings = () => ({ '@type': 'chatNotificationSettings', use_default_mute_for: true, mute_for: 0, use_default_sound: false, sound_id: '9007199254740993',
  use_default_show_preview: false, show_preview: true, use_default_mute_stories: false, mute_stories: true, use_default_story_sound: false, story_sound_id: '-1',
  use_default_show_story_poster: false, show_story_poster: false, use_default_disable_pinned_message_notifications: false, disable_pinned_message_notifications: true,
  use_default_disable_mention_notifications: false, disable_mention_notifications: true });
test('notification sound IDs require exact canonical int64 range while preserving zero and signed boundaries',()=>{
 for(const id of ['9223372036854775808','-9223372036854775809','00','-0','+1','1e3',9007199254740992,null])assert.equal(decodeNotificationSettings({...settings(),sound_id:id}),undefined);
 for(const id of ['0',0,'-1','9223372036854775807','-9223372036854775808']){assert.equal(decodeNotificationSettings({...settings(),sound_id:id}).sound_id,id);assert.equal(decodeNotificationSettings({...settings(),story_sound_id:id}).story_sound_id,id);}
});
class Transport {
  requests = []; callback; start(callback) { this.callback = callback; } send(payload) { this.requests.push(JSON.parse(payload)); }
  async stop() { this.callback = undefined; } reply(request, value) { this.callback?.(JSON.stringify({ ...value, '@extra': request['@extra'] })); }
}
function setup(t) {
  const transport = new Transport(), client = new TdClient(transport, 2000), store = new ChatStore(), notifications = new ChatNotifications(client, store);
  client.start(); store.mergeChat({ id: 1, title: 'Chat', unread_count: 3, notification_settings: settings(), positions: [{ list: { '@type': 'chatListMain' }, order: '99' }] });
  t.after(async () => { notifications.stop(); store.clear(); await client.stop(); }); return { transport, store, notifications };
}
test('mute RPC preserves exact sound IDs and all unrelated server notification fields without optimistic state', async t => {
  const { transport, store, notifications } = setup(t), job = notifications.set(1, 'hour'), request = transport.requests[0];
  assert.equal(request['@type'], 'setChatNotificationSettings'); assert.equal(request.chat_id, 1);
  assert.deepEqual(request.notification_settings, { ...settings(), use_default_mute_for: false, mute_for: 3600 });
  transport.reply(request, { '@type': 'ok' }); await job;
  assert.equal(store.getChat(1).notificationSettings.use_default_mute_for, true);
  store.apply({ '@type': 'updateChatNotificationSettings', chat_id: 1, notification_settings: request.notification_settings });
  assert.equal(store.getChat(1).notificationSettings.mute_for, 3600); assert.equal(store.getChat(1).unreadCount, 3);
});
test('all duration, explicit unmute and inherited mute choices have exact TDLib intent', async t => {
  const { transport, notifications } = setup(t);
  for (const [intent, seconds, inherit] of [['eightHours',28800,false],['twoDays',172800,false],['forever',2147483647,false],['unmute',0,false],['defaultMute',0,true]]) {
    const job = notifications.set(1, intent), request = transport.requests.at(-1);
    assert.equal(request.notification_settings.mute_for, seconds); assert.equal(request.notification_settings.use_default_mute_for, inherit);
    transport.reply(request, { '@type': 'ok' }); await job;
  }
});
test('preview changes retain remaining mute time instead of restarting its original duration', async t => {
  const { transport, store, notifications } = setup(t);
  t.mock.method(Date, 'now', () => 100000); store.apply({ '@type': 'updateChatNotificationSettings', chat_id: 1,
    notification_settings: { ...settings(), use_default_mute_for: false, mute_for: 3600 } });
  t.mock.method(Date, 'now', () => 160000);
  const job = notifications.set(1, 'previewOff'), request = transport.requests[0];
  assert.equal(request.notification_settings.mute_for, 3540); assert.equal(request.notification_settings.show_preview, false);
  assert.equal(request.notification_settings.use_default_show_preview, false); assert.equal(request.notification_settings.sound_id, '9007199254740993');
  transport.reply(request, { '@type': 'ok' }); await job;
});
test('matching intent shares flight, conflicting updates are serialized and server error details stay private', async t => {
  const { transport, notifications } = setup(t), job = notifications.set(1, 'forever');
  assert.equal(notifications.set(1, 'forever'), job); await assert.rejects(notifications.set(1, 'previewOff'), /正在同步/);
  transport.reply(transport.requests[0], { '@type': 'error', code: 400, message: 'private-error' });
  await assert.rejects(job, error => !error.message.includes('private')); assert.equal(transport.requests.length, 1);
});
test('unknown and incomplete settings fail closed instead of sending destructive default values', async t => {
  const { transport, store, notifications } = setup(t);
  for (const id of [0,1.5,NaN,99]) await assert.rejects(notifications.set(id, 'hour'));
  await assert.rejects(notifications.set(1, 'unknown'));
  store.apply({ '@type': 'updateChatNotificationSettings', chat_id: 1, notification_settings: { '@type': 'chatNotificationSettings', mute_for: 0 } });
  await assert.rejects(notifications.set(1, 'hour')); assert.equal(transport.requests.length, 0);
  for (const value of [{ ...settings(), mute_for: -1 }, { ...settings(), sound_id: 9007199254740992 }, { ...settings(), show_preview: 'true' }]) assert.equal(decodeNotificationSettings(value), undefined);
});
test('notification snapshots cannot mutate store state and stale full-chat snapshots cannot overwrite a later notification update', t => {
  const { store } = setup(t), revision = store.currentRevision();
  store.getChat(1).notificationSettings.sound_id = '0'; store.listChats()[0].notificationSettings.show_preview = false;
  assert.equal(store.getChat(1).notificationSettings.sound_id, '9007199254740993'); assert.equal(store.getChat(1).notificationSettings.show_preview, true);
  store.apply({ '@type': 'updateChatNotificationSettings', chat_id: 1, notification_settings: { ...settings(), use_default_mute_for: false, mute_for: 28800 } });
  store.applySocialSnapshot({ '@type': 'updateNewChat', chat: { id: 1, notification_settings: settings() } }, revision);
  assert.equal(store.getChat(1).notificationSettings.mute_for, 28800);
});
test('mute presentation handles expiry, inherited unknown defaults and backwards clocks', () => {
  const chat = { notificationSettings: { ...settings(), use_default_mute_for: false, mute_for: 60 }, notificationReceivedAt: 100000 };
  assert.equal(remainingMute(chat, 90000), 60); assert.equal(chatMuteLabel(chat, 160000), '通知已开启');
  assert.match(chatMuteLabel(chat, 100000), /1 分钟/); chat.notificationSettings.use_default_mute_for = true;
  assert.equal(chatMuteLabel(chat), '跟随默认通知'); assert.equal(chatMuteLabel({}), '通知设置未加载');
});
test('stopped notification controller rejects late completions and new operations', async t => {
  const { transport, notifications } = setup(t), job = notifications.set(1, 'hour'); notifications.stop();
  transport.reply(transport.requests[0], { '@type': 'ok' }); await assert.rejects(job, /连接已关闭/); await assert.rejects(notifications.set(1, 'hour'));
});
test('demo mute, preview and inheritance update only the target chat and retain unread/pin state', async t => {
  const service = new TelegramService(new TdClient(new DemoTransport()), { apiId: 1, apiHash: 'a'.repeat(32), databaseDirectory: '', filesDirectory: '', databaseEncryptionKey: 'A'.repeat(43)+'=' });
  t.after(() => service.stop()); await service.start(); await service.loadChats();
  await service.notifications.set(2, 'forever'); await service.notifications.set(2, 'previewOff');
  assert.match(chatMuteLabel(service.store.getChat(2)), /长期/); assert.equal(service.store.getChat(2).notificationSettings.show_preview, false);
  assert.equal(service.store.getChat(2).unreadCount, 3); assert.equal(service.store.getChat(1).isPinned, true);
  assert.equal(service.store.getChat(1).notificationSettings.use_default_mute_for, true);
  await service.notifications.set(2, 'defaultMute'); await service.notifications.set(2, 'defaultPreview');
  assert.equal(service.store.getChat(2).notificationSettings.use_default_mute_for, true); assert.equal(service.store.getChat(2).notificationSettings.use_default_show_preview, true);
});
