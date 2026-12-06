import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { StorageService } from '../entry/src/main/ets/core/StorageService.ts';
import { MediaDownloads } from '../entry/src/main/ets/core/MediaDownloads.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { DEMO_MEDIA } from '../entry/src/main/ets/core/DemoMediaCatalog.ts';

class Transport {
  requests = []; callback;
  start(callback) { this.callback = callback; }
  send(payload) { this.requests.push(JSON.parse(payload)); }
  async stop() { this.callback = undefined; }
  reply(request, value) { this.callback?.(JSON.stringify({ ...value, '@extra': request['@extra'] })); }
}
const type = (name, size, count = 1) => ({ file_type: { '@type': `fileType${name}` }, size, count });
const chat = (chat_id, by_file_type) => ({ chat_id, by_file_type,
  size: by_file_type.reduce((sum, entry) => sum + entry.size, 0), count: by_file_type.reduce((sum, entry) => sum + entry.count, 0) });
const stats = (chats = [chat(1, [type('Photo', 100), type('Document', 50)]), chat(-2, [type('Audio', 200)]), chat(0, [type('ProfilePhoto', 999)])]) =>
  ({ '@type': 'storageStatistics', by_chat: chats, size: chats.reduce((sum, value) => sum + value.size, 0), count: chats.reduce((sum, value) => sum + value.count, 0) });
const fast = { '@type': 'storageStatisticsFast', database_size: 2000 };
function setup(t, guard = { cleanup: action => action() }) {
  const transport = new Transport(), client = new TdClient(transport, 2000), storage = new StorageService(client, guard);
  client.start(); t.after(async () => { storage.stop(); await client.stop(); }); return { transport, storage };
}
function respondRefresh(transport, value = stats()) {
  transport.reply(transport.requests.findLast(request => request['@type'] === 'getStorageStatistics'), value);
  transport.reply(transport.requests.findLast(request => request['@type'] === 'getStorageStatisticsFast'), fast);
}
async function ready(fixture) { const job = fixture.storage.refresh(); respondRefresh(fixture.transport); await job; }
test('storage statistics separate normal media from avatars and database without exposing paths', async t => {
  const fixture = setup(t); await ready(fixture); const state = fixture.storage.snapshot();
  assert.equal(state.bytes, 1349); assert.equal(state.mediaBytes, 350); assert.equal(state.mediaCount, 3); assert.equal(state.databaseBytes, 2000);
  assert.equal(fixture.transport.requests[0].chat_limit, 100);
  state.chats[0].types[0].bytes = 0; assert.equal(fixture.storage.snapshot().chats[0].types[0].bytes, 100);
});
test('statistics share one in-flight query and failed responses stay generic', async t => {
  const { storage, transport } = setup(t); const first = storage.refresh(); assert.equal(storage.refresh(), first); assert.equal(transport.requests.length, 2);
  transport.reply(transport.requests[0], { '@type': 'error', code: 500, message: 'private-path-or-secret' }); transport.reply(transport.requests[1], fast); await first;
  assert.equal(storage.snapshot().loaded, false); assert.doesNotMatch(storage.snapshot().error, /private|secret/);
});
test('malformed or duplicate chat statistics never enable cleanup', async t => {
  const { storage, transport } = setup(t);
  for (const bad of [stats([chat(1, []), chat(1, [])]), { ...stats(), size: -1 }, { ...stats(), count: 1.5 }]) {
    const job = storage.refresh(); respondRefresh(transport, bad); await job; assert.equal(storage.snapshot().loaded, false);
    assert.throws(() => storage.preview());
  }
});
test('preview filters by exact chat and kind and only returns an immutable estimate', async t => {
  const fixture = setup(t); await ready(fixture);
  const plan = fixture.storage.preview(1, 'photo'); assert.equal(plan.bytes, 100); assert.equal(plan.count, 1);
  plan.chatId = -2; plan.kind = 'all'; assert.equal(fixture.storage.preview(-2, 'audio').bytes, 200);
  assert.throws(() => fixture.storage.preview(1, 'secret')); assert.throws(() => fixture.storage.preview(99));
  assert.throws(() => fixture.storage.preview(0, 'video'));
});
test('all-scope cleanup deliberately uses an empty chat list, never aggregated row zero as an exact chat', async t => {
  const { storage, transport } = setup(t); await ready({ storage, transport }); const plan = storage.preview();
  const clearing = storage.clear(plan.id, async () => {}); await tick(); const request = transport.requests.at(-1);
  assert.equal(request['@type'], 'optimizeStorage'); assert.deepEqual(request.chat_ids, []);
  assert.deepEqual(request.file_types.map(value => value['@type']), ['fileTypePhoto', 'fileTypeVideo', 'fileTypeAudio', 'fileTypeDocument', 'fileTypeVoiceNote']);
  assert.equal(request.return_deleted_file_statistics, true); assert.equal(request.size, 0); assert.equal(request.ttl, 0);
  transport.reply(request, stats([])); await tick(); respondRefresh(transport); await clearing;
});
test('cleanup waits for media resources before requesting exact chat/type optimization then refreshes actual statistics', async t => {
  const { storage, transport } = setup(t); await ready({ storage, transport }); const plan = storage.preview(1, 'photo');
  let release; const gate = new Promise(resolve => { release = resolve; });
  const clearing = storage.clear(plan.id, () => gate); await tick(); assert.equal(transport.requests.length, 2); assert.equal(storage.snapshot().busy, true);
  release(); await tick(); const request = transport.requests.at(-1);
  assert.deepEqual(request.chat_ids, [1]); assert.deepEqual(request.file_types, [{ '@type': 'fileTypePhoto' }]);
  transport.reply(request, stats([chat(1, [type('Photo', 100)])])); await tick(); respondRefresh(transport, stats([chat(1, [type('Document', 50)])]));
  assert.deepEqual(await clearing, { bytes: 100, count: 1 }); assert.equal(storage.snapshot().mediaBytes, 50); assert.equal(storage.snapshot().busy, false);
  await assert.rejects(storage.clear(plan.id, async () => {}));
});
test('cancel, new previews and refresh invalidate old confirmations without starting cleanup', async t => {
  const fixture = setup(t); await ready(fixture); const { storage, transport } = fixture;
  const canceled = storage.preview(); storage.cancel(); await assert.rejects(storage.clear(canceled.id, async () => {}));
  const old = storage.preview(); storage.preview(1); await assert.rejects(storage.clear(old.id, async () => {}));
  const refreshing = storage.refresh(); respondRefresh(transport); await refreshing;
  await assert.rejects(storage.clear(old.id, async () => {})); assert.equal(transport.requests.some(request => request['@type'] === 'optimizeStorage'), false);
});
test('a transfer guard failure prevents both media stop and the destructive RPC', async t => {
  const fixture = setup(t, { cleanup: async () => { throw new Error('active-transfer-private-detail'); } }); await ready(fixture);
  let prepared = false; await assert.rejects(fixture.storage.clear(fixture.storage.preview().id, async () => { prepared = true; }));
  assert.equal(prepared, false); assert.equal(fixture.transport.requests.some(request => request['@type'] === 'optimizeStorage'), false);
  assert.doesNotMatch(fixture.storage.snapshot().error, /private/);
});
test('failed preparation leaves managed files untouched and consumes the confirmation', async t => {
  const fixture = setup(t); await ready(fixture); const plan = fixture.storage.preview();
  await assert.rejects(fixture.storage.clear(plan.id, async () => { throw new Error('FD release failed'); }));
  assert.equal(fixture.transport.requests.length, 2); await assert.rejects(fixture.storage.clear(plan.id, async () => {}));
});
test('stop while awaiting media release prevents optimization and ignores later statistics', async t => {
  const fixture = setup(t); await ready(fixture); let release;
  const clearing = fixture.storage.clear(fixture.storage.preview().id, () => new Promise(resolve => { release = resolve; }));
  fixture.storage.stop(); release(); await assert.rejects(clearing);
  assert.equal(fixture.transport.requests.length, 2); await assert.rejects(fixture.storage.refresh());
});
test('cleanup holds a download lease and releases it even when optimization fails', async t => {
  const transport = new Transport(), client = new TdClient(transport, 2000), store = new ChatStore(), downloads = new MediaDownloads(client, store);
  client.start(); t.after(async () => { downloads.stop(); store.clear(); await client.stop(); });
  store.registerFile({ id: 101, local: { can_be_downloaded: true } });
  let release; const cleaning = downloads.cleanup(() => new Promise(resolve => { release = resolve; }));
  await assert.rejects(downloads.download(101), /清理/); await assert.rejects(downloads.cleanup(async () => ({ '@type': 'ok' })));
  assert.equal(transport.requests.length, 0); release({ '@type': 'ok' }); await cleaning;
  await assert.rejects(downloads.cleanup(async () => { throw new Error('failed'); }));
  const download = downloads.download(101); transport.reply(transport.requests.at(-1), { '@type': 'file', id: 101, local: {} }); await download;
});
test('active uploads and unresolved download RPCs prevent cache cleanup', async t => {
  const transport = new Transport(), client = new TdClient(transport, 2000), store = new ChatStore(), downloads = new MediaDownloads(client, store);
  client.start(); t.after(async () => { downloads.stop(); store.clear(); await client.stop(); });
  store.registerFile({ id: 101, local: { can_be_downloaded: true }, remote: { is_uploading_active: true } });
  let ran = false; await assert.rejects(downloads.cleanup(async () => { ran = true; return { '@type': 'ok' }; })); assert.equal(ran, false);
  store.patchFile(101, { uploading: false }); const pending = downloads.download(101); store.patchFile(101, { downloading: false });
  await assert.rejects(downloads.cleanup(async () => ({ '@type': 'ok' })));
  transport.reply(transport.requests.at(-1), { '@type': 'file', id: 101, local: {} }); await pending;
});
test('closed downloads reject new cleanup and download requests', async t => {
  const transport = new Transport(), client = new TdClient(transport), store = new ChatStore(), downloads = new MediaDownloads(client, store);
  client.start(); t.after(() => client.stop()); downloads.stop();
  await assert.rejects(downloads.cleanup(async () => ({ '@type': 'ok' }))); await assert.rejects(downloads.download(101)); assert.equal(transport.requests.length, 0);
});
test('offline storage rescans persisted fixture files and deletes only the selected type', async t => {
  const cached = new Map([105, 107].map(id => { const fixture = DEMO_MEDIA.find(value => value.id === id); return [id, { id, path: `/private/media-demo/${fixture.fileName}`, bytes: fixture.size }]; }));
  const removed = [], source = { download: async () => { throw new Error('unused'); }, cached: async () => [...cached.values()],
    remove: async id => { removed.push(id); return cached.delete(id); } };
  const client = new TdClient(new DemoTransport(source)), store = new ChatStore(), downloads = new MediaDownloads(client, store), storage = new StorageService(client, downloads);
  client.start(); t.after(async () => { storage.stop(); downloads.stop(); store.clear(); await client.stop(); });
  await storage.refresh(); assert.equal(storage.snapshot().mediaCount, 2);
  const result = await storage.clear(storage.preview(2, 'photo').id, async () => {});
  assert.equal(result.count, 1); assert.deepEqual(removed, [105]); assert.equal(cached.has(107), true);
  assert.equal(storage.snapshot().mediaCount, 1); assert.equal(storage.snapshot().chats[0].types[0].kind, 'document');
});
