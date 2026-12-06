import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { decodeFile, decodeMedia, fileProgress } from '../entry/src/main/ets/core/Models.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { MediaDownloads } from '../entry/src/main/ets/core/MediaDownloads.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';

const file = (id, local = {}) => ({ '@type': 'file', id, size: 100, expected_size: 100,
  local: { path: '', can_be_downloaded: true, is_downloading_active: false,
    is_downloading_completed: false, downloaded_size: 0, ...local } });
const photo = (id) => ({ '@type': 'messagePhoto', photo: { sizes: [
  { photo: file(id), width: 640, height: 400 }, { photo: file(id + 100), width: 64, height: 40 }
] }, caption: { text: '测试图片' } });
const message = (id, fileId) => ({ id, chat_id: 2, date: 1, content: photo(fileId) });
function storeFixture(t, max = 300) {
  const store = new ChatStore(max); store.touchWindow(2);
  store.mergeHistory(2, [message(1, 101)], 0);
  t.after(() => store.clear()); return store;
}
class Transport {
  requests = []; callback;
  start(callback) { this.callback = callback; }
  send(payload) { this.requests.push(JSON.parse(payload)); }
  async stop() { this.callback = undefined; }
  reply(request, response) { this.callback?.(JSON.stringify({ ...response, '@extra': request['@extra'] })); }
}
async function downloadsFixture(t) {
  const store = storeFixture(t); const transport = new Transport();
  const client = new TdClient(transport, 1000); await client.start();
  client.subscribe(update => store.apply(update));
  const downloads = new MediaDownloads(client, store);
  t.after(async () => { downloads.stop(); await client.stop(); });
  return { store, transport, downloads };
}

test('photo selects the largest available size; video retains caption, thumbnail and spoiler', () => {
  assert.equal(decodeMedia(photo(101)).file.id, 101);
  const video = decodeMedia({ '@type': 'messageVideo', video: { video: file(4),
    thumbnail: { file: file(5) }, width: 480, height: 270, duration: 8, file_name: 'a.mp4' },
    caption: { text: 'caption' }, has_spoiler: true });
  assert.equal(video.thumbnail.id, 5); assert.equal(video.caption, 'caption');
  assert.equal(video.spoiler, true); assert.equal(video.duration, 8);
  assert.equal(decodeMedia({ ...photo(101), is_secret: true }), undefined);
});
test('completion requires a local path; progress cannot claim 100% before completion', () => {
  assert.equal(decodeFile(file(1, { path: 'https://example.test/a', is_downloading_completed: true })).completed, false);
  assert.equal(decodeFile(file(1, { path: '/a\0b', is_downloading_completed: true })).path, '');
  assert.equal(fileProgress(decodeFile(file(1, { downloaded_size: 100 }))), 99);
  assert.equal(fileProgress(decodeFile(file(1, { path: '/a.jpg', is_downloading_completed: true }))), 100);
});
test('file updates survive late history and stale RPC replies, without leaking mutable copies', t => {
  const store = storeFixture(t); const revision = store.currentRevision();
  store.apply({ '@type': 'updateFile', file: file(101, { downloaded_size: 75, is_downloading_active: true }) });
  store.mergeHistory(2, [message(1, 101)], revision);
  store.applyFileSnapshot(file(101), revision);
  const media = store.listMessages(2)[0].media;
  assert.equal(media.file.downloadedSize, 75); media.file.downloadedSize = 0;
  assert.equal(store.getFile(101).downloadedSize, 75);
});
test('media removal and message trimming release inactive file state; late history cannot resurrect edits', t => {
  const store = storeFixture(t, 1); const revision = store.currentRevision();
  store.apply({ '@type': 'updateMessageContent', chat_id: 2, message_id: 1,
    new_content: { '@type': 'messageText', text: { text: 'edited' } } });
  store.mergeHistory(2, [message(1, 101)], revision);
  assert.equal(store.listMessages(2)[0].media, undefined); assert.equal(store.getFile(101), undefined);
  store.apply({ '@type': 'updateNewMessage', message: message(2, 102) });
  store.apply({ '@type': 'updateNewMessage', message: message(3, 103) });
  assert.equal(store.getFile(102), undefined); assert.equal(store.getFile(103).id, 103);
});
test('downloads share one request; newer completion wins over an older download reply', async t => {
  const { downloads, transport, store } = await downloadsFixture(t);
  const first = downloads.download(101); const second = downloads.download(101);
  assert.equal(first, second); assert.equal(transport.requests.length, 1);
  assert.deepEqual({ ...transport.requests[0], '@extra': undefined }, {
    '@type': 'downloadFile', '@extra': undefined, file_id: 101, priority: 16, offset: 0, limit: 0, synchronous: false });
  store.apply({ '@type': 'updateFile', file: file(101, { path: '/a.jpg', downloaded_size: 100, is_downloading_completed: true }) });
  transport.reply(transport.requests[0], file(101, { is_downloading_active: true }));
  await first; assert.equal(store.getFile(101).completed, true);
});
test('cancel invalidates a late download reply and allows a fresh retry', async t => {
  const { downloads, transport, store } = await downloadsFixture(t);
  const pending = downloads.download(101); const canceling = downloads.cancel(101);
  assert.equal(transport.requests[1].only_if_pending, false);
  transport.reply(transport.requests[1], { '@type': 'ok' }); await canceling;
  transport.reply(transport.requests[0], file(101, { is_downloading_active: true })); await pending;
  assert.equal(store.getFile(101).downloading, false);
  const retry = downloads.download(101);
  transport.reply(transport.requests[2], file(101, { is_downloading_active: true })); await retry;
  assert.equal(store.getFile(101).downloading, true);
});
test('RPC failure resets state; concurrency is bounded and stop ignores late failure', async t => {
  const { downloads, transport, store } = await downloadsFixture(t);
  const pending = downloads.download(101);
  transport.reply(transport.requests[0], { '@type': 'error', code: 500, message: 'disk full' });
  await assert.rejects(pending, /disk full/); assert.equal(store.getFile(101).downloading, false);
  store.mergeHistory(2, [message(2, 102), message(3, 103), message(4, 104)], store.currentRevision());
  const jobs = [101, 102, 103].map(id => downloads.download(id));
  await assert.rejects(downloads.download(104), /3/);
  downloads.stop();
  transport.requests.slice(1).forEach(request => transport.reply(request, { '@type': 'error', code: 500, message: 'old error' }));
  await Promise.all(jobs); assert.notEqual(store.getFile(101).error, 'old error');
});
test('demo cancel suppresses completion and stop waits for file cleanup', async () => {
  const events = []; let canceledObserved = false;
  const demo = new DemoTransport({ async download(_id, progress, canceled) {
    progress(8, 100);
    while (!canceled()) await delay(5);
    canceledObserved = true; throw Error('canceled');
  } });
  demo.start(event => events.push(JSON.parse(event)));
  demo.send(JSON.stringify({ '@type': 'downloadFile', file_id: 101, '@extra': '1' }));
  await delay(25);
  demo.send(JSON.stringify({ '@type': 'cancelDownloadFile', file_id: 101, '@extra': '2' }));
  await delay(25); await demo.stop();
  assert.equal(canceledObserved, true);
  assert.equal(events.some(e => e.file?.local?.is_downloading_completed), false);
  assert.equal(events.some(e => e['@type'] === 'updateDemoDownloadError'), false);
});
test('demo write failures stay incomplete and expose a recoverable error', async () => {
  const events = []; const demo = new DemoTransport({ async download() { throw Error('write failed'); } });
  demo.start(event => events.push(JSON.parse(event)));
  demo.send(JSON.stringify({ '@type': 'downloadFile', file_id: 101, '@extra': '1' }));
  await delay(30); await demo.stop();
  assert.equal(events.some(e => e['@type'] === 'updateDemoDownloadError' && e.message === 'write failed'), true);
  assert.equal(events.some(e => e.file?.local?.is_downloading_completed), false);
});
