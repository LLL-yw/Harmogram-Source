import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { MessageSearch } from '../entry/src/main/ets/core/MessageSearch.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { readReceipt } from '../entry/src/main/ets/core/ReadReceipt.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { messageRenderFingerprint } from '../entry/src/main/ets/core/Models.ts';

class Transport {
  requests = []; callback;
  start(callback) { this.callback = callback; }
  send(payload) { this.requests.push(JSON.parse(payload)); }
  async stop() { this.callback = undefined; }
  emit(value) { this.callback?.(JSON.stringify(value)); }
  reply(request, value) { this.emit({ ...value, '@extra': request['@extra'] }); }
}
const msg = (chat, id, text = 'needle') => ({ '@type': 'message', id, chat_id: chat, date: id, is_outgoing: true,
  content: { '@type': 'messageText', text: { text, entities: [] } } });
async function fixture(t) {
  const transport = new Transport(), client = new TdClient(transport, 2000), search = new MessageSearch(client);
  client.start(); t.after(async () => { search.stop(); await client.stop(); }); return { transport, client, search };
}
test('global search queries the server and paginates short pages without using loaded messages', async t => {
  const { search, transport } = await fixture(t);
  const first = search.search(' needle '); const request = transport.requests.at(-1);
  assert.equal(request['@type'], 'searchMessages'); assert.equal(request.query, 'needle'); assert.equal(request.chat_list, null);
  transport.reply(request, { '@type': 'foundMessages', total_count: 3, messages: [msg(1, 8)], next_offset: 'opaque-page' }); await first;
  assert.equal(search.snapshot().exhausted, false);
  const second = search.more(); assert.equal(transport.requests.at(-1).offset, 'opaque-page');
  transport.reply(transport.requests.at(-1), { '@type': 'foundMessages', total_count: 3, messages: [msg(1, 8), msg(-5, 7)], next_offset: '' }); await second;
  assert.deepEqual(search.snapshot().results.map(value => [value.chatId, value.id]), [[1, 8], [-5, 7]]);
  assert.equal(search.snapshot().exhausted, true);
});
test('chat search uses returned message cursor and only one pagination request is active', async t => {
  const { search, transport } = await fixture(t);
  const first = search.search('needle', -99); const request = transport.requests.at(-1);
  assert.equal(request['@type'], 'searchChatMessages'); assert.equal(request.chat_id, -99); assert.equal(request.topic_id, null);
  transport.reply(request, { '@type': 'foundChatMessages', total_count: 2, messages: [msg(-99, 100)], next_from_message_id: 55 }); await first;
  const next = search.more(); await search.more(); assert.equal(transport.requests.length, 2);
  assert.equal(transport.requests.at(-1).from_message_id, 55);
  transport.reply(transport.requests.at(-1), { '@type': 'foundChatMessages', total_count: 2, messages: [msg(-99, 55)], next_from_message_id: 0 }); await next;
  assert.equal(search.snapshot().results.length, 2); assert.equal(search.snapshot().exhausted, true);
});
test('a new query invalidates an older response without clearing the current busy state', async t => {
  const { search, transport } = await fixture(t);
  const old = search.search('old'), oldRequest = transport.requests.at(-1);
  const current = search.search('current'), currentRequest = transport.requests.at(-1);
  transport.reply(oldRequest, { '@type': 'foundMessages', messages: [msg(1, 1, 'old')], next_offset: '' }); await old;
  assert.equal(search.snapshot().busy, true); assert.equal(search.snapshot().results.length, 0);
  transport.reply(currentRequest, { '@type': 'foundMessages', messages: [msg(2, 2, 'current')], next_offset: '' }); await current;
  assert.equal(search.snapshot().results[0].text, 'current');
});
test('search deletion tombstones and edits win over a delayed search response', async t => {
  const { search, transport } = await fixture(t);
  const job = search.search('needle');
  transport.emit({ '@type': 'updateDeleteMessages', chat_id: 1, message_ids: [10], is_permanent: true });
  transport.emit({ '@type': 'updateMessageContent', chat_id: 1, message_id: 11, new_content: { '@type': 'messageText', text: { text: 'edited', entities: [] } } });
  transport.reply(transport.requests.at(-1), { '@type': 'foundMessages', messages: [msg(1, 10), msg(1, 11)], next_offset: '' }); await job;
  assert.deepEqual(search.snapshot().results.map(value => value.text), ['edited']);
  transport.emit({ '@type': 'updateDeleteMessages', chat_id: 1, message_ids: [11], is_permanent: true });
  assert.equal(search.snapshot().results.length, 0);
});
test('search failure preserves cursor for retry and does not expose server error details', async t => {
  const { search, transport } = await fixture(t);
  const first = search.search('needle'); transport.reply(transport.requests.at(-1), { '@type': 'foundMessages', messages: [msg(1, 1)], next_offset: 'next' }); await first;
  const failing = search.more(); transport.reply(transport.requests.at(-1), { '@type': 'error', code: 500, message: 'private-server-detail' }); await failing;
  assert.equal(search.snapshot().results.length, 1); assert.doesNotMatch(search.snapshot().error, /private-server-detail/);
  const retry = search.more(); assert.equal(transport.requests.at(-1).offset, 'next');
  transport.reply(transport.requests.at(-1), { '@type': 'foundMessages', messages: [], next_offset: '' }); await retry;
});
test('empty pages with advancing cursors do not prematurely exhaust searches', async t => {
  const { search, transport } = await fixture(t);
  const first = search.search('needle'); transport.reply(transport.requests.at(-1), { '@type': 'foundMessages', messages: [], next_offset: 'next' }); await first;
  assert.equal(search.snapshot().exhausted, false);
  const next = search.more(); transport.reply(transport.requests.at(-1), { '@type': 'foundMessages', messages: [], next_offset: 'next' }); await next;
  assert.match(search.snapshot().error, /游标/); assert.equal(search.snapshot().busy, false);
});
test('search rejects invalid input, caps retained results and isolates snapshots', async t => {
  const { search, transport } = await fixture(t);
  for (const value of ['', ' '.repeat(10), 'x'.repeat(257), 'a\nb']) await assert.rejects(search.search(value));
  assert.equal(transport.requests.length, 0);
  for (let page = 0; page < 5; page++) {
    const job = page ? search.more() : search.search('needle');
    transport.reply(transport.requests.at(-1), { '@type': 'foundMessages', messages: Array.from({ length: 40 }, (_, i) => msg(1, page * 40 + i + 1)), next_offset: `page${page + 1}` }); await job;
  }
  assert.equal(search.snapshot().limited, true); const copy = search.snapshot(); copy.results[0].text = 'changed';
  assert.equal(search.snapshot().results[0].text, 'needle'); await search.more(); assert.equal(transport.requests.length, 5);
});
test('closing search invalidates in-flight results and releases its update subscription', async t => {
  const { search, transport } = await fixture(t); const job = search.search('needle'); search.stop();
  transport.reply(transport.requests.at(-1), { '@type': 'foundMessages', messages: [msg(1, 1)], next_offset: '' }); await job;
  assert.equal(search.snapshot().started, false); assert.equal(search.snapshot().results.length, 0); await assert.rejects(search.search('again'));
});
test('receipt labels distinguish sent, read, group readers, channel posts and saved messages', () => {
  const message = { id: 10, chatId: 1, outgoing: true, state: 'sent' };
  assert.equal(readReceipt(message, { kind: 'private', lastReadOutboxId: 9 }), '✓ 已发送');
  assert.equal(readReceipt(message, { kind: 'private', lastReadOutboxId: 10 }), '✓✓ 已读');
  assert.equal(readReceipt(message, { kind: 'supergroup', lastReadOutboxId: 10 }), '✓✓ 有人已读');
  assert.equal(readReceipt(message, { kind: 'channel', lastReadOutboxId: 100 }), '✓ 已发布');
  assert.equal(readReceipt(message, { kind: 'private', peerId: 1000 }, 1000), '✓ 已保存');
  assert.equal(readReceipt({ ...message, outgoing: false }, { lastReadOutboxId: 100 }), '');
});
test('pending and failed messages never inherit a read watermark or publication label', () => {
  for (const kind of ['private', 'channel', 'group']) {
    assert.equal(readReceipt({ id: 10, outgoing: true, state: 'pending' }, { kind, lastReadOutboxId: 100 }), '◷ 发送中');
    assert.equal(readReceipt({ id: 10, outgoing: true, state: 'failed' }, { kind, lastReadOutboxId: 100 }), '⚠ 发送失败');
  }
  assert.notEqual(messageRenderFingerprint({ id: 1, receipt: '✓ 已发送' }), messageRenderFingerprint({ id: 1, receipt: '✓✓ 已读' }));
});
test('outbox watermark is monotonic and independent from incoming read notifications', t => {
  const store = new ChatStore(); t.after(() => store.clear());
  store.apply({ '@type': 'updateChatReadOutbox', chat_id: 1, last_read_outbox_message_id: 100 });
  store.apply({ '@type': 'updateNewChat', chat: { id: 1, last_read_outbox_message_id: 40, type: { '@type': 'chatTypePrivate', user_id: 7 } } });
  store.apply({ '@type': 'updateChatReadOutbox', chat_id: 1, last_read_outbox_message_id: 20 });
  store.apply({ '@type': 'updateChatReadInbox', chat_id: 1, last_read_inbox_message_id: 1000, unread_count: 0 });
  assert.equal(store.getChat(1).lastReadOutboxId, 100);
  store.clear(); assert.equal(store.getChat(1), undefined);
});
test('focusing an old history window preserves concurrent edits and permanent deletions', t => {
  const store = new ChatStore(); t.after(() => store.clear()); store.touchWindow(1);
  store.mergeHistory(1, [msg(1, 500)], 0); const revision = store.currentRevision();
  store.apply({ '@type': 'updateNewMessage', message: msg(1, 501, 'live') });
  store.apply({ '@type': 'updateDeleteMessages', chat_id: 1, message_ids: [10], is_permanent: true });
  store.apply({ '@type': 'updateMessageContent', chat_id: 1, message_id: 11, new_content: { '@type': 'messageText', text: { text: 'edited' } } });
  store.focusHistory(1, [msg(1, 10), msg(1, 11), msg(1, 12)], revision);
  assert.deepEqual(store.listMessages(1).map(value => [value.id, value.text]), [[11, 'edited'], [12, 'needle'], [501, 'live']]);
});
test('offline search finds a message outside the current history and jumps to its actual ID', async t => {
  const client = new TdClient(new DemoTransport()), service = new TelegramService(client, { apiId: 1, apiHash: 'a'.repeat(32),
    databaseDirectory: 'demo', filesDirectory: 'demo', databaseEncryptionKey: 'A'.repeat(43) + '=' });
  t.after(() => service.stop()); await service.start();
  for (let i = 0; i < 20 && !service.store.getChat(3); i++) await tick();
  await service.openChat(3); assert.equal(service.store.listMessages(3).some(value => value.id === 10 * 1048576), false);
  await service.search.search('深层搜索样例 00', 3); const hit = service.search.snapshot().results[0];
  assert.equal(hit.id, 10 * 1048576); await service.openSearchResult(hit.chatId, hit.id);
  assert.equal(service.store.listMessages(3).some(value => value.id === hit.id), true);
});
