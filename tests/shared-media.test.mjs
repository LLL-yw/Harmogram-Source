import test from 'node:test';
import assert from 'node:assert/strict';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { SharedMedia } from '../entry/src/main/ets/core/SharedMedia.ts';

class Transport {
  requests = []; callback;
  start(callback) { this.callback = callback; }
  send(payload) { this.requests.push(JSON.parse(payload)); }
  async stop() { this.callback = undefined; }
  emit(value) { this.callback?.(JSON.stringify(value)); }
  reply(request, value) { this.emit({ ...value, '@extra': request['@extra'] }); }
}
const file = (id, complete = false) => ({ '@type': 'file', id, size: 100, local: {
  path: complete ? `/private/${id}.jpg` : '', is_downloading_completed: complete, can_be_downloaded: true, downloaded_size: complete ? 100 : 0 } });
const photo = (id, complete = false, date = 1700000000) => ({ '@type': 'message', chat_id: -8, id, date, content: {
  '@type': 'messagePhoto', photo: { sizes: [{ photo: file(id + 100, complete), width: 100, height: 100 }] } } });
const page = (messages, next = 0) => ({ '@type': 'foundChatMessages', messages, next_from_message_id: next, total_count: 50 });
function setup(t) {
  const transport = new Transport(), client = new TdClient(transport, 2000), store = new ChatStore(), library = new SharedMedia(client, store);
  client.start(); t.after(async () => { library.stop(); store.clear(); await client.stop(); }); return { transport, store, library };
}
test('library requests server media beyond history and registers downloadable files without adding history rows', async t => {
  const { transport, store, library } = setup(t), job = library.open(-8);
  assert.equal(transport.requests.at(-1).filter['@type'], 'searchMessagesFilterPhoto');
  assert.equal(transport.requests.at(-1).query, '');
  transport.reply(transport.requests.at(-1), page([photo(5000)], 4000)); await job;
  assert.equal(library.snapshot().items[0].id, 5000); assert.equal(store.getFile(5100).canDownload, true);
  assert.equal(store.listMessages(-8).length, 0);
  const more = library.more(); assert.equal(transport.requests.at(-1).from_message_id, 4000);
  transport.reply(transport.requests.at(-1), page([photo(4000)])); await more;
  assert.deepEqual(library.snapshot().items.map(message => message.id), [5000, 4000]);
});
test('late library snapshots cannot overwrite newer download state already in the shared file store', async t => {
  const { transport, store, library } = setup(t);
  store.registerFile(file(101, true)); const job = library.open(-8);
  transport.reply(transport.requests.at(-1), page([photo(1)])); await job;
  assert.equal(library.snapshot().items[0].media.file.completed, true);
  store.patchFile(101, { downloading: true, completed: false, downloadedSize: 20, path: '' });
  assert.equal(library.snapshot().items[0].media.file.downloadedSize, 20);
  assert.equal(library.snapshot().items[0].media.file.downloading, true);
});
test('switching media type invalidates a prior request and rejects mismatched media returned by the server', async t => {
  const { transport, library } = setup(t), old = library.open(-8), request = transport.requests.at(-1);
  const next = library.open(-8, 'video'), current = transport.requests.at(-1);
  transport.reply(request, page([photo(1)])); await old; assert.equal(library.snapshot().busy, true);
  transport.reply(current, page([photo(2)])); await next;
  assert.equal(library.snapshot().kind, 'video'); assert.equal(library.snapshot().items.length, 0);
});
test('library permanent deletion tombstones beat a delayed page', async t => {
  const { transport, library } = setup(t), job = library.open(-8);
  transport.emit({ '@type': 'updateDeleteMessages', chat_id: -8, is_permanent: true, message_ids: [1] });
  transport.reply(transport.requests.at(-1), page([photo(1), photo(2)])); await job;
  assert.deepEqual(library.snapshot().items.map(message => message.id), [2]);
});
test('media edited into ordinary text leaves its former media tab', async t => {
  const { transport, library } = setup(t), job = library.open(-8);
  transport.reply(transport.requests.at(-1), page([photo(1)])); await job;
  transport.emit({ '@type': 'updateMessageContent', chat_id: -8, message_id: 1, new_content: { '@type': 'messageText', text: { text: 'changed' } } });
  assert.equal(library.snapshot().items.length, 0);
});
test('month groups share only copied rows and never expose mutable store files', async t => {
  const { transport, store, library } = setup(t), job = library.open(-8);
  transport.reply(transport.requests.at(-1), page([photo(1, false, 1700000000), photo(2, false, 1600000000)])); await job;
  const state = library.snapshot(); assert.equal(state.months.length, 2);
  state.months[0].messages[0].media.file.path = '/changed'; state.items[0].text = 'changed';
  assert.equal(store.getFile(101).path, ''); assert.notEqual(library.snapshot().items[0].text, 'changed');
});
test('preview navigation skips unavailable downloads and has explicit endpoints', async t => {
  const { transport, library } = setup(t), job = library.open(-8);
  transport.reply(transport.requests.at(-1), page([photo(3, true), photo(2), photo(1, true)])); await job;
  assert.equal(library.adjacent(3, 1).id, 1); assert.equal(library.adjacent(1, -1).id, 3);
  assert.equal(library.adjacent(1, 1), undefined); assert.equal(library.adjacent(99, 1), undefined);
  assert.equal(library.adjacent(3, 0), undefined);
});
test('link tab retains original message identity without treating text as a file', async t => {
  const { transport, library } = setup(t), job = library.open(-8, 'url');
  transport.reply(transport.requests.at(-1), page([{ '@type': 'message', id: 3, chat_id: -8, date: 1700000000,
    content: { '@type': 'messageText', text: { text: 'https://t.me/alice' } } }])); await job;
  assert.equal(library.snapshot().items[0].media, undefined); assert.equal(library.snapshot().items[0].chatId, -8);
});
test('stopping discards late results and disallows reopening an old library', async t => {
  const { transport, library } = setup(t), job = library.open(-8), request = transport.requests.at(-1);
  library.stop(); transport.reply(request, page([photo(1)])); await job;
  assert.equal(library.snapshot().items.length, 0); await assert.rejects(library.open(-8));
});
test('invalid scopes or kinds never reach TDLib', async t => {
  const { transport, library } = setup(t);
  for (const [chatId, kind] of [[0, 'photo'], [NaN, 'photo'], [-8, 'all'], [-8, 'secret']]) await assert.rejects(library.open(chatId, kind));
  assert.equal(transport.requests.length, 0);
});
