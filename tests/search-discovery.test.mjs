import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { MessageSearch } from '../entry/src/main/ets/core/MessageSearch.ts';
import { ChatDiscovery } from '../entry/src/main/ets/core/ChatDiscovery.ts';
import { emptySearchOptions, searchDate } from '../entry/src/main/ets/core/SearchOptions.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';

class Transport {
  requests = []; callback;
  start(callback) { this.callback = callback; }
  send(payload) { this.requests.push(JSON.parse(payload)); }
  async stop() { this.callback = undefined; }
  reply(request, value) { this.callback?.(JSON.stringify({ ...value, '@extra': request['@extra'] })); }
}
const chat = (id, title = `Chat ${id}`) => ({ '@type': 'chat', id, title, positions: [], type: { '@type': 'chatTypePrivate', user_id: id + 1000 } });
const page = ids => ({ '@type': 'chats', chat_ids: ids, total_count: ids.length });
const messages = (next = '') => ({ '@type': 'foundMessages', messages: [], next_offset: next });
async function fixture(t) {
  const transport = new Transport(), client = new TdClient(transport, 2000), store = new ChatStore();
  const search = new MessageSearch(client), discovery = new ChatDiscovery(client, store); client.start();
  t.after(async () => { search.stop(); discovery.stop(); store.clear(); await client.stop(); });
  return { transport, client, store, search, discovery };
}
test('message filters use pinned constructors, preserve options on later pages and isolate snapshots', async t => {
  const { search, transport } = await fixture(t);
  const options = { ...emptySearchOptions(), kind: 'photo', chatType: 'group', minDate: 10, maxDate: 20 };
  const first = search.search('', 0, options), request = transport.requests.at(-1);
  assert.equal(request.filter['@type'], 'searchMessagesFilterPhoto'); assert.equal(request.chat_type_filter['@type'], 'searchMessagesChatTypeFilterGroup');
  assert.equal(request.min_date, 10); assert.equal(request.max_date, 20);
  options.kind = 'video'; search.snapshot().options.kind = 'audio';
  transport.reply(request, messages('cursor')); await first;
  const more = search.more(); assert.equal(transport.requests.at(-1).offset, 'cursor'); assert.equal(transport.requests.at(-1).filter['@type'], 'searchMessagesFilterPhoto');
  transport.reply(transport.requests.at(-1), messages()); await more;
});
test('chat media searches allow empty keywords without unsupported global date or type fields', async t => {
  const { search, transport } = await fixture(t);
  for (const [kind, constructor] of [['video', 'Video'], ['audio', 'Audio'], ['document', 'Document'], ['url', 'Url']]) {
    const job = search.search('', -44, { ...emptySearchOptions(), kind }); const request = transport.requests.at(-1);
    assert.equal(request['@type'], 'searchChatMessages'); assert.equal(request.filter['@type'], `searchMessagesFilter${constructor}`);
    assert.equal('min_date' in request, false); assert.equal('chat_type_filter' in request, false);
    transport.reply(request, { '@type': 'foundChatMessages', messages: [], next_from_message_id: 0 }); await job;
  }
});
test('invalid filter combinations and ranges fail before network access', async t => {
  const { search, transport } = await fixture(t);
  for (const value of [{ kind: 'fake' }, { chatType: 'bot' }, { minDate: -1 }, { maxDate: 2147483648 },
    { minDate: NaN }, { minDate: 30, maxDate: 20 }]) await assert.rejects(search.search('x', 0, { ...emptySearchOptions(), ...value }));
  for (const value of [{ minDate: 1 }, { maxDate: 2 }, { chatType: 'group' }]) await assert.rejects(search.search('x', 2, { ...emptySearchOptions(), ...value }));
  await assert.rejects(search.search('', 0, emptySearchOptions())); assert.equal(transport.requests.length, 0);
});
test('calendar bounds are local, inclusive and reject rollover, malformed dates and int32 overflow', () => {
  assert.equal(searchDate(''), 0); assert.equal(searchDate('  '), 0);
  assert.equal(searchDate('2026-10-15'), new Date(2026, 9, 15, 0, 0, 0).getTime() / 1000);
  assert.equal(searchDate('2026-10-15', true), new Date(2026, 9, 15, 23, 59, 59).getTime() / 1000);
  assert.equal(new Date(searchDate('2024-02-29') * 1000).getDate(), 29);
  for (const value of ['2026-02-29', '2026-02-30', '2026-13-01', '2026-01-00', '2026-1-01', '2060-01-01', '0099-01-01', '2026-10-15x']) assert.throws(() => searchDate(value));
});
test('a filter change invalidates old same-query results and starts at the initial cursor', async t => {
  const { search, transport } = await fixture(t);
  const old = search.search('same', 0, { ...emptySearchOptions(), kind: 'photo' }), previous = transport.requests.at(-1);
  const fresh = search.search('same', 0, { ...emptySearchOptions(), kind: 'audio' }), current = transport.requests.at(-1);
  transport.reply(previous, messages('stale')); await old; assert.equal(search.snapshot().busy, true);
  assert.equal(current.offset, ''); transport.reply(current, messages()); await fresh;
  assert.equal(search.snapshot().options.kind, 'audio'); assert.equal(search.snapshot().exhausted, true);
  search.clear(); assert.deepEqual(search.snapshot().options, emptySearchOptions());
});
test('discovery combines known and public results in order, de-duplicates IDs and makes no mutations', async t => {
  const { store, discovery, transport } = await fixture(t); [1, -2, 3].forEach(id => store.mergeChat(chat(id)));
  const job = discovery.search(' @sample '); assert.equal(transport.requests[0]['@type'], 'searchChats'); assert.equal(transport.requests[1]['@type'], 'searchPublicChats');
  assert.equal(transport.requests[0].query, 'sample'); assert.equal(transport.requests[0].type_filter, null);
  transport.reply(transport.requests[1], page([-2, 3, 3, 0, '4', 1.5])); transport.reply(transport.requests[0], page([1, -2])); await job;
  assert.deepEqual(discovery.snapshot().results.map(row => [row.chat.id, row.source]), [[1, 'known'], [-2, 'known'], [3, 'public']]);
  assert.equal(transport.requests.length, 2); const copy = discovery.snapshot(); copy.results[0].chat.title = 'bad';
  assert.equal(discovery.snapshot().results[0].chat.title, 'Chat 1');
});
test('discovery partial network failure retains successful results and redacts remote details', async t => {
  const { store, discovery, transport } = await fixture(t); store.mergeChat(chat(1)); const job = discovery.search('query');
  transport.reply(transport.requests[0], page([1])); transport.reply(transport.requests[1], { '@type': 'error', code: 500, message: 'secret-upstream' }); await job;
  assert.equal(discovery.snapshot().results.length, 1); assert.match(discovery.snapshot().error, /部分/); assert.doesNotMatch(discovery.snapshot().error, /secret/);
});
test('discovery distinguishes empty results from invalid responses and can retry', async t => {
  const { discovery, transport } = await fixture(t); let job = discovery.search('first');
  transport.reply(transport.requests[0], { '@type': 'ok' }); transport.reply(transport.requests[1], { '@type': 'chats' }); await job;
  assert.match(discovery.snapshot().error, /搜索失败/); job = discovery.search('next');
  transport.reply(transport.requests[2], page([])); transport.reply(transport.requests[3], page([])); await job;
  assert.equal(discovery.snapshot().error, ''); assert.equal(discovery.snapshot().started, true); assert.equal(discovery.snapshot().busy, false);
});
test('discovery ignores an earlier query even if its response arrives last', async t => {
  const { discovery, transport, store } = await fixture(t); store.mergeChat(chat(3));
  const old = discovery.search('old'), fresh = discovery.search('fresh');
  transport.reply(transport.requests[2], page([3])); transport.reply(transport.requests[3], page([])); await fresh;
  transport.reply(transport.requests[0], page([1])); transport.reply(transport.requests[1], page([2])); await old;
  assert.equal(transport.requests.length, 4); assert.equal(discovery.snapshot().query, 'fresh'); assert.equal(discovery.snapshot().results[0].chat.id, 3);
});
test('abandoning discovery during hydration prevents cache resurrection and later batches', async t => {
  const { discovery, transport, store } = await fixture(t); const job = discovery.search('query');
  transport.reply(transport.requests[0], page([1, 2, 3, 4, 5])); transport.reply(transport.requests[1], page([])); await tick();
  const hydration = transport.requests.slice(2); assert.equal(hydration.length, 4); discovery.clear();
  hydration.forEach(request => transport.reply(request, chat(request.chat_id))); await job;
  assert.equal(transport.requests.length, 6); assert.equal(store.getChat(1), undefined); assert.equal(discovery.snapshot().started, false);
});
test('hydration validates identity, tolerates a missing chat and preserves newer live metadata', async t => {
  const { discovery, transport, store } = await fixture(t); const job = discovery.search('query');
  transport.reply(transport.requests[0], page([1, 2, 3])); transport.reply(transport.requests[1], page([])); await tick();
  store.apply({ '@type': 'updateNewChat', chat: chat(1, 'Live title') });
  transport.reply(transport.requests[2], chat(1, 'Old title')); transport.reply(transport.requests[3], chat(99));
  transport.reply(transport.requests[4], { '@type': 'error', code: 404, message: 'sensitive' }); await job;
  assert.deepEqual(discovery.snapshot().results.map(row => row.chat.title), ['Live title']); assert.equal(store.getChat(99), undefined);
  assert.match(discovery.snapshot().error, /部分/);
});
test('discovery bounds retained results and concurrent getChat requests', async t => {
  const { discovery, transport } = await fixture(t); const job = discovery.search('query');
  transport.reply(transport.requests[0], page(Array.from({ length: 100 }, (_, i) => i + 1))); transport.reply(transport.requests[1], page([101]));
  let handled = 2;
  for (let batch = 0; batch < 20; batch++) {
    await tick(); const requests = transport.requests.slice(handled); assert.equal(requests.length, 4); handled += requests.length;
    requests.forEach(request => transport.reply(request, chat(request.chat_id)));
  }
  await job; assert.equal(discovery.snapshot().results.length, 80); assert.equal(transport.requests.length, 82);
});
test('stopping discovery invalidates pending replies and rejects future searches', async t => {
  const { discovery, transport } = await fixture(t); const job = discovery.search('query'); discovery.stop();
  transport.reply(transport.requests[0], page([1])); transport.reply(transport.requests[1], page([2])); await job;
  assert.equal(discovery.snapshot().results.length, 0); await assert.rejects(discovery.search('again'));
});
test('discovery rejects empty, excessive and control-character input without making requests', async t => {
  const { discovery, transport } = await fixture(t);
  for (const value of ['', '@', 'a\nb', 'x'.repeat(129)]) await assert.rejects(discovery.search(value));
  assert.equal(transport.requests.length, 0);
});
class RecordedDemo extends DemoTransport {
  requests = [];
  send(payload) { this.requests.push(JSON.parse(payload)); super.send(payload); }
}
async function demo(t) {
  const transport = new RecordedDemo({ download: async () => '/unused' }), service = new TelegramService(new TdClient(transport), {
    apiId: 1, apiHash: 'a'.repeat(32), databaseDirectory: 'demo', filesDirectory: 'demo', databaseEncryptionKey: 'A'.repeat(43) + '=' });
  t.after(() => service.stop()); await service.start(); await service.loadChats(); return { service, transport };
}
test('offline filtered search honors media type, chat type and date boundaries before pagination', async t => {
  const { service } = await demo(t);
  for (const [kind, count] of [['photo', 5], ['video', 2], ['audio', 2], ['document', 1]]) {
    await service.search.search('', 0, { ...emptySearchOptions(), kind });
    assert.equal(service.search.snapshot().total, count);
    while (!service.search.snapshot().exhausted) await service.search.more();
    assert.equal(service.search.snapshot().results.length, count);
    if (kind === 'photo' || kind === 'video') {
      const restricted = service.search.snapshot().results.filter(message => message.persistentMediaBlocked === true);
      assert.equal(restricted.length, kind === 'photo' ? 2 : 1);
      for (const message of restricted) { assert.equal(message.media, undefined); assert.equal(message.canSave, false); }
    }
  }
  await service.search.search('欢迎', 0, { ...emptySearchOptions(), chatType: 'private' });
  assert.deepEqual(service.search.snapshot().results.map(value => value.chatId), [4, 1]);
  await service.search.search('欢迎', 0, { ...emptySearchOptions(), minDate: 1791691301 }); assert.equal(service.search.snapshot().total, 0);
  await service.search.search('欢迎', 0, { ...emptySearchOptions(), minDate: 1791691300, maxDate: 1791691300 }); assert.equal(service.search.snapshot().total, 4);
});
test('offline public discovery previews users and groups without adding or joining them', async t => {
  const { service, transport } = await demo(t);
  await service.discovery.search('Harmogram'); assert.deepEqual(service.discovery.snapshot().results.map(row => row.chat.id), [1, 6, 7]);
  const preview = await service.social.previewChat(6); assert.equal(preview.kind, 'publicGroup'); assert.equal(preview.chatId, 6);
  assert.equal(service.social.access(6).role, '未加入');
  await service.discovery.search('@alice_demo'); const hit = service.discovery.snapshot().results[0]; assert.equal(hit.source, 'public');
  const user = await service.social.previewChat(hit.chat.id); assert.equal(user.user.id, 1001); assert.equal(user.user.isContact, false);
  assert.equal(transport.requests.some(request => ['joinChat', 'addContact', 'sendMessage'].includes(request['@type'])), false);
  const result = await service.social.join(preview); assert.equal(result.chat.id, 6); assert.equal(service.social.access(6).role, '成员');
  assert.equal(service.social.access(6).canSend, false); // Fixture's group permissions deliberately prohibit text even after joining.
});
