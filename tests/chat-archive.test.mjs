import test from 'node:test';
import assert from 'node:assert/strict';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { ChatArchive } from '../entry/src/main/ets/core/ChatArchive.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
class Transport {
  requests = []; callback; start(callback) { this.callback = callback; } send(payload) { this.requests.push(JSON.parse(payload)); }
  async stop() { this.callback = undefined; } reply(request, value) { this.callback?.(JSON.stringify({ ...value, '@extra': request['@extra'] })); }
}
const position = (type, order, pinned = false) => ({ '@type': 'chatPosition', list: { '@type': type }, order, is_pinned: pinned });
function setup(t) {
  const transport = new Transport(), client = new TdClient(transport, 2000), store = new ChatStore(), archive = new ChatArchive(client, store);
  client.start(); store.mergeChat({ id: -2, title: 'Group', unread_count: 3, positions: [position('chatListMain','9007199254740993',true)] });
  t.after(async () => { archive.stop(); store.clear(); await client.stop(); }); return { transport, store, archive };
}
const tick = () => new Promise(resolve => setImmediate(resolve));
test('archive checks eligible lists then submits the exact target without optimistic removal or flag changes', async t => {
  const { transport, store, archive } = setup(t), job = archive.set(-2, true);
  assert.equal(transport.requests[0]['@type'], 'getChatListsToAddChat');
  transport.reply(transport.requests[0], { '@type': 'chatLists', chat_lists: [{ '@type': 'chatListArchive' }] }); await tick();
  const move = transport.requests[1]; assert.equal(move['@type'], 'addChatToList'); assert.deepEqual(move.chat_list, { '@type': 'chatListArchive' });
  assert.equal(store.listChats().length, 1); transport.reply(move, { '@type': 'ok' }); await job;
  assert.equal(store.getChat(-2).isPinned, true); assert.equal(store.getChat(-2).unreadCount, 3); assert.equal(store.listChats().length, 1);
  store.apply({ '@type': 'updateChatPosition', chat_id: -2, position: position('chatListMain','0') });
  store.apply({ '@type': 'updateChatPosition', chat_id: -2, position: position('chatListArchive','9007199254740995') });
  assert.equal(store.listChats().length, 0); assert.equal(store.listChats('', 'archive')[0].id, -2);
});
test('individual list updates preserve the other list and use exact int64 order plus independent pins', t => {
  const { store } = setup(t);
  store.apply({ '@type': 'updateChatPosition', chat_id: -2, position: position('chatListArchive','9007199254740992') });
  store.mergeChat({ id: 3, title: 'Other', positions: [position('chatListArchive','9007199254740993',true)] });
  assert.equal(store.getChat(-2).isPinned, true); assert.equal(store.getChat(-2).archivePinned, false);
  assert.deepEqual(store.listChats('', 'archive').map(chat => chat.id), [3,-2]);
  assert.equal(store.listChats('group', 'archive').length, 1); assert.equal(store.listChats()[0].id, -2);
  store.apply({ '@type': 'updateChatLastMessage', chat_id: -2, positions: [position('chatListArchive','9007199254740996',true)] });
  assert.equal(store.getChat(-2).order, '0'); assert.equal(store.getChat(-2).isPinned, false); assert.equal(store.getChat(-2).archivePinned, true);
});
test('archive load has an independent deduplicated cursor and 404 exhaustion', async t => {
  const { transport, archive } = setup(t), job = archive.load(); assert.equal(archive.load(), job); assert.equal(archive.loading, true);
  assert.deepEqual(transport.requests[0].chat_list, { '@type': 'chatListArchive' }); assert.equal(transport.requests[0].limit, 40);
  transport.reply(transport.requests[0], { '@type': 'ok' }); await job; assert.equal(archive.loading, false); assert.equal(archive.exhausted, false);
  const end = archive.load(); transport.reply(transport.requests[1], { '@type': 'error', code: 404, message: 'end' }); await end;
  assert.equal(archive.exhausted, true); await archive.load(); assert.equal(transport.requests.length, 2);
});
test('load errors stay retryable and hide raw server errors', async t => {
  const { transport, archive } = setup(t), job = archive.load();
  transport.reply(transport.requests[0], { '@type': 'error', code: 500, message: 'private-error' });
  await assert.rejects(job, error => !error.message.includes('private')); assert.equal(archive.exhausted, false); assert.equal(archive.loading, false);
  const retry = archive.load(); transport.reply(transport.requests[1], { '@type': 'ok' }); await retry;
});
test('unavailable target and malformed permission result cannot submit a move', async t => {
  const { transport, store, archive } = setup(t);
  for (const value of [{ '@type': 'chatLists', chat_lists: [{ '@type': 'chatListMain' }] }, { '@type': 'ok' }, { '@type': 'chatLists', chat_lists: null }]) {
    const job = archive.set(-2,true); transport.reply(transport.requests.at(-1), value); await assert.rejects(job);
  }
  assert.ok(transport.requests.every(request => request['@type'] === 'getChatListsToAddChat')); assert.equal(store.listChats().length, 1);
});
test('same intent shares flight, opposite move is blocked, idempotent and invalid targets never send RPC', async t => {
  const { transport, archive } = setup(t); await archive.set(-2,false); assert.equal(transport.requests.length, 0);
  for (const id of [0,NaN,1.5,99]) await assert.rejects(archive.set(id,true));
  const job = archive.set(-2,true); assert.equal(archive.set(-2,true), job); await assert.rejects(archive.set(-2,false), /正在移动/);
  transport.reply(transport.requests[0], { '@type': 'error', code: 400, message: 'private-error' }); await assert.rejects(job);
});
test('stop before preflight completion prevents the actual move and all future loads', async t => {
  const { transport, archive } = setup(t), job = archive.set(-2,true); archive.stop();
  transport.reply(transport.requests[0], { '@type': 'chatLists', chat_lists: [{ '@type': 'chatListArchive' }] });
  await assert.rejects(job, /连接已关闭/); assert.equal(transport.requests.length, 1); await assert.rejects(archive.load()); await assert.rejects(archive.set(-2,true));
});
test('unarchive sends Main after allowed-list check and waits for positions', async t => {
  const { transport, store, archive } = setup(t); store.mergeChat({ id:-2, positions: [position('chatListArchive','99',true)] });
  const job = archive.set(-2,false); transport.reply(transport.requests[0], { '@type':'chatLists', chat_lists:[{ '@type':'chatListMain' }] }); await tick();
  assert.deepEqual(transport.requests[1].chat_list, { '@type':'chatListMain' }); transport.reply(transport.requests[1], { '@type':'ok' }); await job;
  assert.equal(store.listChats('', 'archive').length,1);
});
test('demo archive has separate pins, manual flags and mute, and a message edit never invents a Main position', async t => {
  const service = new TelegramService(new TdClient(new DemoTransport()), { apiId:1, apiHash:'a'.repeat(32), databaseDirectory:'', filesDirectory:'', databaseEncryptionKey:'A'.repeat(43)+'=' });
  t.after(() => service.stop()); await service.start(); await service.loadChats(); await service.archive.load(); assert.equal(service.store.listChats('', 'archive').length,0);
  await service.notifications.set(2,'forever'); await service.unread.set(2,true); await service.archive.set(2,true);
  assert.equal(service.store.listChats().some(chat => chat.id === 2),false); assert.equal(service.store.listChats('', 'archive')[0].id,2);
  await service.pins.set(2,true,'archive'); assert.equal(service.store.getChat(2).archivePinned,true); assert.equal(service.store.getChat(2).isPinned,false);
  await service.openChat(2); await service.sendText('Archive_message'); const sent = service.store.listMessages(2).at(-1);
  await service.actions.edit(2,sent.id,'Archive_edited',[]); assert.equal(service.store.getChat(2).order,'0'); assert.notEqual(service.store.getChat(2).archiveOrder,'0');
  await service.archive.set(2,false); const chat = service.store.getChat(2);
  assert.equal(chat.archiveOrder,'0'); assert.equal(chat.archivePinned,false); assert.equal(chat.isMarkedAsUnread,true);
  assert.equal(chat.notificationSettings.use_default_mute_for,false); assert.ok(chat.notificationSettings.mute_for > 0);
});
test('archive cannot move Saved Messages when the demo server offers no eligible target', async t => {
  const service = new TelegramService(new TdClient(new DemoTransport()), { apiId:1, apiHash:'a'.repeat(32), databaseDirectory:'', filesDirectory:'', databaseEncryptionKey:'A'.repeat(43)+'=' });
  t.after(() => service.stop()); await service.start(); await service.loadChats(); await assert.rejects(service.archive.set(1,true));
  assert.equal(service.store.listChats()[0].id,1);
});
