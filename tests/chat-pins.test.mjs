import test from 'node:test';
import assert from 'node:assert/strict';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { ChatPins } from '../entry/src/main/ets/core/ChatPins.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
class Transport {
  requests = []; callback;
  start(callback) { this.callback = callback; }
  send(payload) { this.requests.push(JSON.parse(payload)); }
  async stop() { this.callback = undefined; }
  reply(request, value) { this.callback?.(JSON.stringify({ ...value, '@extra': request['@extra'] })); }
}
const chat = (id, pinned = false, order = '10') => ({ id, title: `Chat ${id}`, positions: [{ list: { '@type': 'chatListMain' }, is_pinned: pinned, order }] });
function setup(t) {
  const transport = new Transport(), client = new TdClient(transport, 2000), store = new ChatStore(), pins = new ChatPins(client, store);
  client.start(); store.mergeChat(chat(1)); store.mergeChat(chat(-2));
  t.after(async () => { pins.stop(); store.clear(); await client.stop(); }); return { transport, store, pins };
}
test('pin requests target the main list but only authoritative position updates change badges/order', async t => {
  const { transport, store, pins } = setup(t), job = pins.set(-2, true), request = transport.requests[0];
  assert.equal(request['@type'], 'toggleChatIsPinned'); assert.deepEqual(request.chat_list, { '@type': 'chatListMain' }); assert.equal(request.chat_id, -2);
  assert.equal(store.getChat(-2).isPinned, false); transport.reply(request, { '@type': 'ok' }); await job;
  assert.equal(store.getChat(-2).isPinned, false);
  store.apply({ '@type': 'updateChatPosition', chat_id: -2, position: { list: { '@type': 'chatListMain' }, order: '999', is_pinned: true } });
  assert.equal(store.listChats()[0].id, -2); assert.equal(store.getChat(-2).isPinned, true);
});
test('same desired pin operation shares a promise and conflicting intent cannot race the same chat', async t => {
  const { transport, pins } = setup(t), job = pins.set(1, true);
  assert.equal(pins.set(1, true), job); await assert.rejects(pins.set(1, false), /正在更新/); assert.equal(transport.requests.length, 1);
  transport.reply(transport.requests[0], { '@type': 'ok' }); await job;
});
test('an already synchronized desired state is idempotent without a request', async t => {
  const { transport, pins, store } = setup(t); store.mergeChat(chat(1, true)); await pins.set(1, true); await pins.set(-2, false);
  assert.equal(transport.requests.length, 0);
});
test('missing and non-main-list chats or unsafe identifiers never reach the server', async t => {
  const { transport, pins, store } = setup(t); store.mergeChat(chat(3, false, '0'));
  for (const id of [0, NaN, 1.5, 99, 3]) await assert.rejects(pins.set(id, true));
  await assert.rejects(pins.set(1, 'true')); assert.equal(transport.requests.length, 0);
});
test('server quota/error leaves local order intact, hides details and permits explicit retry', async t => {
  const { transport, pins, store } = setup(t), first = pins.set(1, true);
  transport.reply(transport.requests[0], { '@type': 'error', code: 429, message: 'private-limit-details' });
  await assert.rejects(first, error => /数量限制/.test(error.message) && !/private/.test(error.message)); assert.equal(store.getChat(1).isPinned, false);
  const retry = pins.set(1, true); assert.equal(transport.requests.length, 2); transport.reply(transport.requests[1], { '@type': 'ok' }); await retry;
});
test('closing isolates late completion and disallows requests from an old connection', async t => {
  const { transport, pins } = setup(t), job = pins.set(1, true); pins.stop(); transport.reply(transport.requests[0], { '@type': 'ok' });
  await assert.rejects(job, /连接已关闭/); await assert.rejects(pins.set(-2, true)); assert.equal(transport.requests.length, 1);
});
test('different chats can update independently without a failed request poisoning another', async t => {
  const { transport, pins } = setup(t), first = pins.set(1, true), second = pins.set(-2, true);
  transport.reply(transport.requests[0], { '@type': 'error', code: 500, message: 'failed' }); transport.reply(transport.requests[1], { '@type': 'ok' });
  await assert.rejects(first); await second;
});
test('demo pin updates reorder the real store and unpin restores the previous position without changing messages', async t => {
  const service = new TelegramService(new TdClient(new DemoTransport()), { apiId: 1, apiHash: 'a'.repeat(32),
    databaseDirectory: 'demo', filesDirectory: 'demo', databaseEncryptionKey: 'A'.repeat(43) + '=' });
  t.after(() => service.stop()); await service.start(); await service.loadChats();
  const before = service.store.listChats().map(chat => chat.id), preview = service.store.getChat(4).preview;
  await service.pins.set(4, true); assert.equal(service.store.listChats()[0].id, 4); assert.equal(service.store.getChat(4).isPinned, true);
  await service.pins.set(4, false); assert.deepEqual(service.store.listChats().map(chat => chat.id), before); assert.equal(service.store.getChat(4).preview, preview);
});
