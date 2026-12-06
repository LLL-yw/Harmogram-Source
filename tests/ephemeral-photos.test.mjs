import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { EphemeralPhotos, ephemeralPhoto } from '../entry/src/main/ets/core/EphemeralPhotos.ts';
import { DEMO_EPHEMERAL_PHOTO as fixturePhoto } from '../entry/src/main/ets/core/DemoEphemeralPhoto.ts';

const id = 800 * 1048576;
function raw() { return { '@type': 'message', id, chat_id: 4, is_outgoing: false, sending_state: null, can_be_saved: false, self_destruct_in: 0,
  sender_id: { '@type': 'messageSenderUser', user_id: 1002 }, self_destruct_type: { '@type': 'messageSelfDestructTypeImmediately' },
  content: { '@type': 'messagePhoto', is_secret: true, photo: { '@type': 'photo', sizes: [{ '@type': 'photoSize', width: 640, height: 400, photo: { '@type': 'file', id: fixturePhoto.id, size: fixturePhoto.size } }] } } }; }
class RecordedDemo extends DemoTransport {
  requests = []; overrides = new Map();
  start(callback) { this.callback = callback; super.start(callback); }
  send(payload) { const request = JSON.parse(payload); this.requests.push(request);
    if (this.overrides.has(request['@type'])) { const value = this.overrides.get(request['@type']); Promise.resolve(typeof value === 'function' ? value(request) : value).then(value => this.callback(JSON.stringify({ ...value, '@extra': request['@extra'] }))); }
    else super.send(payload);
  }
  calls(type) { return this.requests.filter(request => request['@type'] === type); }
}
async function setup(t, controlledClock = false) {
  const events = [], flags = { protected: true, now: 1000 }, source = { async download(fileId) { assert.equal(fileId, fixturePhoto.id); return '/synthetic/media/once-photo.jpg'; }, async remove(fileId) { events.push('delete-file'); assert.equal(fileId, fixturePhoto.id); return true; } };
  const transport = new RecordedDemo(source), client = new TdClient(transport, 1000), service = new TelegramService(client, { apiId: 1, apiHash: '0'.repeat(32), databaseDirectory: '/synthetic/db', filesDirectory: '/synthetic/media', databaseEncryptionKey: 'A'.repeat(43) + '=' }, ...Array(10).fill(undefined), () => flags.protected);
  await service.start(); await service.loadChats();
  const actor = controlledClock ? new EphemeralPhotos(client, () => service.visible && service.auth.state === 'authorizationStateReady', () => flags.protected, () => flags.now) : service.ephemeralPhotos;
  t.after(async () => { transport.overrides.clear(); await actor.close().catch(() => undefined); if (controlledClock) await actor.stop().catch(() => undefined); await service.stop(); });
  const port = { shown: false, failRelease: false, prepares: 0, releases: 0,
    async prepare(path, descriptor) { ++this.prepares; events.push('prepare-memory'); assert.equal(path, '/synthetic/media/once-photo.jpg'); assert.equal(descriptor.fileId, fixturePhoto.id); },
    show() { this.shown = true; events.push('show'); }, hide() { this.shown = false; events.push('hide'); },
    async release() { ++this.releases; events.push('release-memory'); if (this.failRelease) throw new Error('uncertain image release'); } };
  return { actor, service, transport, port, flags, events };
}

test('only unviewed incoming marked photo content with bounded typed size can enter the separate viewer', () => {
  const valid = raw(); assert.equal(ephemeralPhoto(valid).immediate, true);
  for (const edit of [r => r.can_be_saved = true, r => r.is_outgoing = true, r => r.self_destruct_in = 1, r => r.self_destruct_type = { '@type': 'unknown' },
    r => r.self_destruct_type = { '@type': 'messageSelfDestructTypeTimer', self_destruct_time: 61 }, r => r.content.is_secret = false, r => r.ephemeral_content = {},
    r => r.forward_info = {}, r => r.scheduling_state = { '@type': 'messageSchedulingStateSendWhenOnline' }, r => r.content.photo.sizes[0].photo.size = 10485761,
    r => r.content.photo.sizes[0].width = 20000, r => r.content.photo.sizes[0].photo.id = -1]) {
    const candidate = structuredClone(valid); edit(candidate); assert.throws(() => ephemeralPhoto(candidate));
  }
});

test('normal Service prepares in private memory before the one explicit open; immediate expiration does not create a second view', async t => {
  const f = await setup(t), { actor, service, transport, port, events } = f;
  await service.openChat(4); const target = await service.actions.inspect(4, id); assert.equal(target.canViewEphemeralMedia, true);
  const before = service.store.listMessages(4); assert.equal(before.find(row => row.id === id).media, undefined);
  await actor.inspect(4, id); await actor.prepare(port);
  assert.equal(service.store.getFile(fixturePhoto.id), undefined);
  await assert.rejects(service.downloads.download(fixturePhoto.id));
  await assert.rejects(service.exports.requireSave(4, id, fixturePhoto.id));
  assert.equal(actor.snapshot().phase, 'prepared'); assert.equal(port.shown, false); assert.equal(transport.calls('openMessageContent').length, 0);
  await actor.open(); assert.equal(actor.snapshot().phase, 'viewing'); assert.equal(port.shown, true);
  const opened = await service.client.request('getMessage', { chat_id: 4, message_id: id }); assert.equal(opened.content['@type'], 'messageExpiredPhoto');
  assert.match(service.store.listMessages(4).find(row => row.id === id).text, /已过期/);
  await assert.rejects(actor.open()); assert.equal(transport.calls('openMessageContent').length, 1);
  assert.doesNotMatch(JSON.stringify(actor.snapshot()), /synthetic\/media|once-photo\.jpg/);
  await actor.close(); assert.equal(port.shown, false); assert.equal(actor.hasResource(), false);
  assert.ok(events.indexOf('release-memory') < events.indexOf('delete-file'));
  assert.equal(transport.calls('cancelDownloadFile').at(-1).only_if_pending, false);
  await assert.rejects(actor.inspect(4, id));
});

test('window protection loss and a changed account prevent opening a prepared resource', async t => {
  const { actor, transport, port, flags } = await setup(t);
  await actor.inspect(4, id); await actor.prepare(port); flags.protected = false;
  await assert.rejects(actor.open()); assert.equal(transport.calls('openMessageContent').length, 0); assert.equal(port.shown, false);
  flags.protected = true; await actor.close(); await actor.inspect(4, id); await actor.prepare(port);
  transport.overrides.set('getMe', { '@type': 'user', id: 2000 });
  await assert.rejects(actor.open()); assert.equal(transport.calls('openMessageContent').length, 0);
  await assert.rejects(actor.close()); assert.equal(transport.calls('deleteFile').length, 1, 'only the first correctly owned view was deleted');
  assert.equal(actor.snapshot().cleanupRequired, true);
  transport.overrides.delete('getMe'); await actor.close();
});

test('a failed native release retains cleanup state, does not delete cache, and is retried only on an explicit close', async t => {
  const { actor, transport, port } = await setup(t);
  await actor.inspect(4, id); await actor.prepare(port); port.failRelease = true;
  await assert.rejects(actor.close()); assert.equal(actor.snapshot().phase, 'cleanup'); assert.equal(transport.calls('deleteFile').length, 0);
  actor.suspend(); await delay(5); assert.equal(port.releases, 1);
  await assert.rejects(actor.inspect(4, id)); assert.equal(port.prepares, 1);
  port.failRelease = false; await actor.close(); assert.equal(transport.calls('deleteFile').length, 1); assert.equal(actor.hasResource(), false);
});

test('late download after close cannot prepare or display the canceled scope and is cleaned after cancellation', async t => {
  const { actor, transport, port } = await setup(t); await actor.inspect(4, id);
  let release, waiting; const started = new Promise(resolve => { waiting = resolve; });
  transport.overrides.set('downloadFile', () => new Promise(resolve => { release = resolve; waiting(); }));
  const loading = actor.prepare(port); await started; const closing = actor.close();
  release({ '@type': 'file', id: fixturePhoto.id, size: fixturePhoto.size, local: { path: '/synthetic/media/once-photo.jpg', is_downloading_completed: true } });
  await assert.rejects(loading); await closing;
  assert.equal(port.prepares, 0); assert.equal(port.shown, false); assert.equal(transport.calls('deleteFile').length, 1);
});

test('an explicit timer closes and releases the view at the monotonic deadline, without claiming server deletion', { timeout: 5000 }, async t => {
  const { actor, port, flags, transport } = await setup(t, true);
  await actor.inspect(4, 801 * 1048576); await actor.prepare(port); await actor.open(); assert.equal(actor.snapshot().seconds, 3);
  const closed = new Promise(resolve => {
    const unsubscribe = actor.subscribe(() => {
      if (actor.snapshot().phase === 'closed' && !actor.hasResource()) { unsubscribe(); resolve(); }
    });
    t.after(unsubscribe);
  });
  flags.now += 3100; await delay(350);
  assert.equal(port.shown, false);
  await closed;
  assert.equal(actor.hasResource(), false); assert.equal(actor.snapshot().phase, 'closed');
  assert.equal(transport.calls('deleteMessages').length, 0);
});

test('cache deletion acknowledgement without a matching empty-file readback keeps cleanup pending until explicit retry', async t => {
  const { actor, transport, port } = await setup(t); await actor.inspect(4, id); await actor.prepare(port);
  transport.overrides.set('getFile', { '@type': 'file', id: fixturePhoto.id, local: { path: '/still-present', is_downloading_active: false, is_downloading_completed: true } });
  await assert.rejects(actor.close()); assert.equal(actor.snapshot().cleanupRequired, true); assert.equal(port.releases, 1);
  actor.suspend(); assert.equal(transport.calls('deleteFile').length, 1);
  transport.overrides.delete('getFile'); await actor.close(); assert.equal(port.releases, 1); assert.equal(transport.calls('deleteFile').length, 2); assert.equal(actor.hasResource(), false);
});
