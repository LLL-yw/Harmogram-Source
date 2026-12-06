import test from 'node:test';
import assert from 'node:assert/strict';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { ChatUnread } from '../entry/src/main/ets/core/ChatUnread.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
class Transport {
  requests = []; callback; start(callback) { this.callback = callback; } send(payload) { this.requests.push(JSON.parse(payload)); }
  async stop() { this.callback = undefined; } reply(request, value) { this.callback?.(JSON.stringify({ ...value, '@extra': request['@extra'] })); }
}
function setup(t) {
  const transport = new Transport(), client = new TdClient(transport, 2000), store = new ChatStore(), unread = new ChatUnread(client, store);
  client.start(); store.mergeChat({ id: 1, title: 'Chat', unread_count: 3, last_read_outbox_message_id: 20,
    positions: [{ list: { '@type': 'chatListMain' }, order: '99' }] });
  t.after(async () => { unread.stop(); store.clear(); await client.stop(); }); return { transport, store, unread };
}
test('manual unread requests do not optimistically change badges, counts or read receipts', async t => {
  const { transport, store, unread } = setup(t), job = unread.set(1, true), request = transport.requests[0];
  assert.equal(request['@type'], 'toggleChatIsMarkedAsUnread'); assert.equal(request.chat_id, 1); assert.equal(request.is_marked_as_unread, true);
  transport.reply(request, { '@type': 'ok' }); await job; assert.equal(store.getChat(1).isMarkedAsUnread, false);
  store.apply({ '@type': 'updateChatIsMarkedAsUnread', chat_id: 1, is_marked_as_unread: true });
  assert.equal(store.getChat(1).isMarkedAsUnread, true); assert.equal(store.getChat(1).unreadCount, 3); assert.equal(store.getChat(1).lastReadOutboxId, 20);
});
test('clearing a manual flag leaves actual unread messages intact', async t => {
  const { transport, store, unread } = setup(t); store.apply({ '@type': 'updateChatIsMarkedAsUnread', chat_id: 1, is_marked_as_unread: true });
  const job = unread.set(1, false); transport.reply(transport.requests[0], { '@type': 'ok' }); await job;
  assert.equal(store.getChat(1).isMarkedAsUnread, true);
  store.apply({ '@type': 'updateChatIsMarkedAsUnread', chat_id: 1, is_marked_as_unread: false }); assert.equal(store.getChat(1).unreadCount, 3);
});
test('matching requests deduplicate and conflicting intent cannot race an active manual flag request', async t => {
  const { transport, unread } = setup(t), job = unread.set(1, true); assert.equal(unread.set(1, true), job); await assert.rejects(unread.set(1, false));
  transport.reply(transport.requests[0], { '@type': 'error', code: 500, message: 'private-error' }); await assert.rejects(job, error => !error.message.includes('private'));
  await unread.set(1, false); assert.equal(transport.requests.length, 1);
  for (const id of [0, NaN, 1.5, 99]) await assert.rejects(unread.set(id, true));
});
test('closing an old unread controller rejects late completion and future requests', async t => {
  const { transport, unread } = setup(t), job = unread.set(1, true); unread.stop(); transport.reply(transport.requests[0], { '@type': 'ok' });
  await assert.rejects(job, /连接已关闭/); await assert.rejects(unread.set(1, true));
});
test('read-history counts and manual flag are independent until their corresponding server updates arrive', t => {
  const { store } = setup(t); store.apply({ '@type': 'updateChatIsMarkedAsUnread', chat_id: 1, is_marked_as_unread: true });
  store.apply({ '@type': 'updateChatReadInbox', chat_id: 1, unread_count: 0 });
  assert.equal(store.getChat(1).isMarkedAsUnread, true); assert.equal(store.getChat(1).unreadCount, 0); assert.equal(store.getChat(1).lastReadOutboxId, 20);
});
test('demo manual flags update the real store without read-history or outgoing receipt mutations', async t => {
  const service = new TelegramService(new TdClient(new DemoTransport()), { apiId: 1, apiHash: 'a'.repeat(32),
    databaseDirectory: '', filesDirectory: '', databaseEncryptionKey: 'A'.repeat(43) + '=' });
  t.after(() => service.stop()); await service.start(); await service.loadChats(); const before = service.store.getChat(2);
  await service.unread.set(2, true); assert.equal(service.store.getChat(2).isMarkedAsUnread, true);
  await service.unread.set(2, false); const after = service.store.getChat(2);
  assert.equal(after.isMarkedAsUnread, false); assert.equal(after.unreadCount, before.unreadCount); assert.equal(after.lastReadOutboxId, before.lastReadOutboxId);
});
