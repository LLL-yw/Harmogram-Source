import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { decodeMessage, messageRenderFingerprint } from '../entry/src/main/ets/core/Models.ts';
import { prepareAccountSwitch } from '../entry/src/main/ets/core/AccountSwitch.ts';
const file = (kind = 'photo', index = 1) => ({ id: `${kind}-${index}`, kind, path: `/synthetic/outgoing/123-${index}-${kind}`, fileName: `${kind}-${index}.bin`, size: 100,
  width: 640, height: 400, duration: 8, mimeType: kind === 'photo' ? 'image/jpeg' : kind === 'video' ? 'video/mp4; codecs=avc1' : 'text/plain' });
class RecordedDemo extends DemoTransport {
  requests = []; overrides = new Map();
  start(callback) { this.callback = callback; super.start(callback); }
  send(payload) { const request = JSON.parse(payload); this.requests.push(request);
    if (this.overrides.has(request['@type'])) { const handler = this.overrides.get(request['@type']); Promise.resolve(typeof handler === 'function' ? handler(request) : handler).then(result => this.callback(JSON.stringify({ ...result, '@extra': request['@extra'] }))); }
    else super.send(payload);
  }
  calls(type) { return this.requests.filter(request => request['@type'] === type); }
}
async function fixture(t, chatId = 4) {
  const events = [], flags = { identityChanged: false, releaseFail: false }, verified = new Map();
  const storage = { async verify(value) { const times = (verified.get(value.path) || 0) + 1; verified.set(value.path, times); events.push(`verify:${value.id}`); return `${value.id}:${flags.identityChanged && times > 1 ? 'changed' : 'original'}`; },
    async protect(value) { events.push(`protect:${value.id}`); }, async release(value) { events.push(`release:${value.id}`); if (flags.releaseFail) throw new Error('unknown cleanup'); } };
  const transport = new RecordedDemo({ async describe(path) { events.push('dispatch'); return { size: 100, fileName: path.split('/').at(-1) }; } });
  const service = new TelegramService(new TdClient(transport, 1000), { apiId: 1, apiHash: '0'.repeat(32), databaseDirectory: '/synthetic/db', filesDirectory: '/synthetic/media', databaseEncryptionKey: 'A'.repeat(43) + '=' }, new ChatStore(), storage);
  t.after(async () => { transport.overrides.clear(); flags.releaseFail = false; await service.stop(); });
  await service.start(); await service.loadChats(); await service.openChat(chatId); if (chatId === 2) await service.social.group(2);
  service.albums.open(chatId); return { service, actor: service.albums, transport, storage, events, flags };
}
test('album IDs remain exact int64 strings and participate in row rendering identity', () => {
  const raw = { '@type': 'message', id: 1, chat_id: 4, media_album_id: '9007199254740993', content: { '@type': 'messageText', text: { text: 'album' } } };
  const a = decodeMessage(raw), b = decodeMessage({ ...raw, media_album_id: '9007199254740994' }); assert.equal(a.mediaAlbumId, '9007199254740993'); assert.notEqual(messageRenderFingerprint(a), messageRenderFingerprint(b));
  for (const id of [Number('9007199254740993'), '01', '9223372036854775808', '0', 1.5]) assert.equal(decodeMessage({ ...raw, media_album_id: id }).mediaAlbumId, undefined);
});
test('normal Service submits a typed mixed album once, preserves normal draft, and retains the same album IDs through synthetic upload completion', async t => {
  const { service, actor, transport, events } = await fixture(t);
  service.composer.change('ordinary draft remains'); actor.add([file('photo'), file('video', 2)]); actor.setCaption('independent album caption');
  actor.move(1, -1); assert.equal(actor.snapshot().files[0].kind, 'video'); actor.snapshot().files[0].path = '/cannot-mutate-controller';
  events.length = 0; await actor.send(); const request = transport.calls('sendMessageAlbum').at(-1);
  assert.equal(transport.calls('sendMessage').length, 0); assert.equal(request.input_message_contents.length, 2); assert.equal(request.input_message_contents[0]['@type'], 'inputMessageVideo');
  assert.equal(request.input_message_contents[0].caption.text, 'independent album caption'); assert.equal(request.input_message_contents[1].caption.text, ''); assert.equal(request.topic_id, null);
  assert.ok(events.lastIndexOf('verify:photo-1') < events.indexOf('dispatch')); assert.equal(actor.snapshot().phase, 'sent'); assert.equal(actor.hasDrafts(), false);
  assert.equal(service.composer.snapshot().text, 'ordinary draft remains');
  const rows = service.store.listMessages(4).filter(row => row.mediaAlbumId); assert.equal(rows.length, 2); assert.equal(rows[0].mediaAlbumId, rows[1].mediaAlbumId); assert.ok(BigInt(rows[0].mediaAlbumId) > 9007199254740991n);
  await delay(3000); const sent = service.store.listMessages(4).filter(row => row.mediaAlbumId); assert.equal(sent.length, 2); assert.ok(sent.every(row => row.state === 'sent' && row.media.file.uploadCompleted));
});
test('group album permissions are refreshed and media sends remain independent of the ordinary text draft', async t => {
  const { service, actor, transport } = await fixture(t, 2);
  actor.add([file(), file('video', 2)]); await actor.send(); assert.equal(transport.calls('sendMessageAlbum').length, 1); assert.equal(actor.snapshot().phase, 'sent');
  assert.equal(service.store.listMessages(2).filter(row => row.mediaAlbumId).length, 2);
});
test('album size, count, duplicate paths, unsupported content and self-destruct inputs fail before a dispatch', async t => {
  const { actor, service, transport } = await fixture(t);
  await assert.rejects(actor.send()); assert.throws(() => actor.add([file(), file()])); assert.throws(() => actor.add([file('document')])); assert.throws(() => actor.add([{ ...file(), selfDestruct: -1 }]));
  assert.throws(() => actor.add(Array.from({ length: 11 }, (_, index) => file('photo', index + 1))));
  await assert.rejects(service.sender.sendAlbum(4, [file(), file()], '', () => true, () => {})); assert.equal(transport.calls('sendMessageAlbum').length, 0);
});
test('account or file identity changes during protection retain the draft without submitting an album', async t => {
  const { service, actor, transport, storage, flags } = await fixture(t); actor.add([file(), file('video', 2)]); actor.setCaption('preserved');
  flags.identityChanged = true; await assert.rejects(actor.send()); assert.equal(actor.snapshot().files.length, 2); assert.equal(actor.snapshot().caption, 'preserved');
  flags.identityChanged = false; storage.protect = async () => { transport.overrides.set('getMe', { '@type': 'user', id: 2000 }); };
  await assert.rejects(actor.send()); assert.equal(transport.calls('sendMessageAlbum').length, 0); assert.equal(service.sender.anyInFlight(), false);
});
test('background and normal-send interleaving cannot dispatch an album twice or send to a retired scope', async t => {
  const { service, actor, transport, storage } = await fixture(t); actor.add([file(), file('video', 2)]); let entered, release;
  const waiting = new Promise(resolve => { entered = resolve; }); let first = true;
  storage.verify = async value => { if (first) { first = false; entered(); await new Promise(resolve => { release = resolve; }); } return value.path; };
  const sending = actor.send(); await waiting;
  await assert.rejects(service.sender.sendText(4, 'interleaving text', [], 0, () => true)); await assert.rejects(actor.send());
  service.setVisible(false); service.setVisible(true); release(); await assert.rejects(sending);
  assert.equal(transport.calls('sendMessageAlbum').length, 0); assert.equal(transport.calls('sendMessage').length, 0); assert.equal(actor.snapshot().files.length, 2);
});
test('partial or wrong-album receipts retain uncertainty and block resubmitting the same file through the single sender', async t => {
  const { service, actor, transport, events } = await fixture(t); actor.add([file(), file('video', 2)]);
  transport.overrides.set('sendMessageAlbum', { '@type': 'messages', total_count: 1, messages: [{ '@type': 'message', id: 20, chat_id: 4, is_outgoing: true, media_album_id: '9007199254740993', content: { '@type': 'messagePhoto' } }] });
  await assert.rejects(actor.send()); assert.equal(actor.snapshot().phase, 'uncertain'); assert.throws(() => actor.add([file('photo', 3)]));
  await assert.rejects(service.sender.sendAttachment(4, file(), '', [], 0, () => true)); assert.equal(transport.calls('sendMessage').length, 0);
  events.length = 0; await actor.close(); assert.equal(events.some(event => event.startsWith('release:')), false, 'unknown submitted sources remain protected for TDLib');
});
test('unsubmitted cleanup failure keeps the file for explicit retry and account switching waits for all album drafts', async t => {
  const { actor, service, flags } = await fixture(t); actor.add([file(), file('video', 2)]);
  let closed = false; await assert.rejects(prepareAccountSwitch(service, async () => { closed = true; }, () => true)); assert.equal(closed, false);
  flags.releaseFail = true; await assert.rejects(actor.close()); assert.equal(actor.snapshot().phase, 'cleanup'); assert.equal(actor.hasDrafts(), true);
  flags.releaseFail = false; await actor.close(); assert.equal(actor.hasDrafts(), false);
});
test('another chat cannot open or mutate an existing album draft', async t => {
  const { actor } = await fixture(t); actor.add([file()]); actor.setCaption('belongs to chat four');
  assert.throws(() => actor.open(2)); assert.equal(actor.snapshot().chatId, 4); assert.equal(actor.snapshot().caption, 'belongs to chat four');
});
