import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { EphemeralPhotos, ephemeralMedia } from '../entry/src/main/ets/core/EphemeralPhotos.ts';

function raw(kind) {
  const file = { '@type': 'file', id: 9102, size: 485650 };
  const content = kind === 'voice' ? { '@type': 'messageVoiceNote', is_listened: false, voice_note: { '@type': 'voiceNote', duration: 8, mime_type: 'audio/ogg', voice: file } } :
    kind === 'videoNote' ? { '@type': 'messageVideoNote', is_viewed: false, is_secret: true, video_note: { '@type': 'videoNote', duration: 8, length: 320, video: file } } :
      { '@type': 'messageVideo', is_secret: true, video: { '@type': 'video', duration: 8, width: 480, height: 270, mime_type: 'video/mp4', video: file } };
  return { '@type': 'message', id: 802 * 1048576, chat_id: 4, is_outgoing: false, can_be_saved: false, self_destruct_in: 0,
    sender_id: { '@type': 'messageSenderUser', user_id: 1002 }, self_destruct_type: { '@type': 'messageSelfDestructTypeImmediately' }, content };
}
test('video, voice and video-note descriptors require explicit unopened self-destruction and bounded supported specs', () => {
  for (const kind of ['video', 'voice', 'videoNote']) {
    const valid = raw(kind); assert.equal(ephemeralMedia(valid).kind, kind); assert.equal(ephemeralMedia(valid).seconds, 13);
    for (const edit of [r => delete r.self_destruct_type, r => r.self_destruct_in = 0.1, r => r.can_be_saved = true, r => r.is_outgoing = true,
      r => r.ephemeral_content = {}, r => r.forward_info = {}, r => r.sender_id.user_id = 0]) {
      const candidate = structuredClone(valid); edit(candidate); assert.throws(() => ephemeralMedia(candidate));
    }
  }
  const voice = raw('voice'); assert.equal(voice.content.is_secret, undefined); voice.content.is_listened = true; assert.throws(() => ephemeralMedia(voice));
  voice.content.is_listened = false; voice.content.voice_note.mime_type = 'audio/unknown'; assert.throws(() => ephemeralMedia(voice));
  const note = raw('videoNote'); note.content.is_viewed = true; assert.throws(() => ephemeralMedia(note)); note.content.is_viewed = false;
  note.content.video_note.length = 2161; assert.throws(() => ephemeralMedia(note));
  const video = raw('video'); video.content.video.video.size = 134217729; assert.throws(() => ephemeralMedia(video));
  video.content.video.video.size = 1024; video.content.video.duration = 601; assert.throws(() => ephemeralMedia(video));
});

class RecordedDemo extends DemoTransport {
  calls = []; overrides = new Map();
  start(callback) { this.callback = callback; super.start(callback); }
  send(payload) { const request = JSON.parse(payload); this.calls.push(request);
    if (this.overrides.has(request['@type'])) Promise.resolve(this.overrides.get(request['@type'])(request)).then(result => this.callback(JSON.stringify({ ...result, '@extra': request['@extra'] })));
    else super.send(payload);
  }
}
async function setup(t, clock = false) {
  const events = [], flags = { protected: true, now: 1000 }, transport = new RecordedDemo({ async download(id) { events.push(`download:${id}`); return `/synthetic/media/${id}.mp4`; }, async remove(id) { events.push(`delete:${id}`); return true; } });
  const client = new TdClient(transport, 1000), service = new TelegramService(client, { apiId: 1, apiHash: '0'.repeat(32), databaseDirectory: '/synthetic/db', filesDirectory: '/synthetic/media', databaseEncryptionKey: 'A'.repeat(43) + '=' }, ...Array(10).fill(undefined), () => flags.protected);
  await service.start(); await service.loadChats(); await service.openChat(4);
  const actor = clock ? new EphemeralPhotos(client, () => service.visible, () => flags.protected, () => flags.now) : service.ephemeralPhotos;
  t.after(async () => { transport.overrides.clear(); await actor.close().catch(() => undefined); if (clock) await actor.stop(); await service.stop(); });
  const port = { shown: false, async prepare(path, descriptor) { events.push(`prepare:${descriptor.kind}`); },
    async show() { events.push('play'); this.shown = true; }, hide() { this.shown = false; }, async release() { events.push('release'); } };
  return { actor, service, transport, port, flags, events };
}
test('synthetic video and voice use a private player only after open acknowledgement and their own expiry never authorizes replay', async t => {
  const { actor, service, transport, port, events } = await setup(t);
  for (const [sequence, kind, fileId] of [[802, 'video', 9102], [803, 'voice', 9103], [804, 'videoNote', 9104]]) {
    const id = sequence * 1048576;
    const target = await service.actions.inspect(4, id); assert.equal(target.canViewEphemeralMedia, true);
    assert.equal(target.canCopy, false); assert.equal(target.canForward, false); assert.equal(target.canForwardCopy, false);
    assert.equal(service.store.listMessages(4).find(row => row.id === id).media, undefined);
    await actor.inspect(4, id); await actor.prepare(port); assert.equal(port.shown, false); assert.equal(actor.snapshot().kind, kind);
    assert.equal(service.store.getFile(fileId), undefined); await assert.rejects(service.downloads.download(fileId));
    await assert.rejects(service.exports.requireSave(4, id, fileId));
    await actor.open(); assert.equal(port.shown, true); assert.equal(actor.snapshot().phase, 'viewing');
    await assert.rejects(actor.open()); await actor.close(); assert.equal(port.shown, false);
    assert.ok(events.lastIndexOf('release') < events.indexOf(`delete:${fileId}`));
    await assert.rejects(actor.inspect(4, id)); await actor.close();
  }
  assert.equal(transport.calls.filter(r => r['@type'] === 'openMessageContent').length, 3);
});
test('late asynchronous play after protection loss is hidden and cannot mark a canceled view as playing', async t => {
  const { actor, port, flags } = await setup(t); let resolvePlay, entered;
  const playing = new Promise(resolve => { entered = resolve; });
  port.show = () => { port.shown = true; entered(); return new Promise(resolve => { resolvePlay = resolve; }); };
  await actor.inspect(4, 802 * 1048576); await actor.prepare(port);
  const opening = actor.open(); await playing; flags.protected = false; actor.suspend();
  assert.equal(port.shown, false); resolvePlay(); await assert.rejects(opening); await actor.close();
  assert.equal(actor.snapshot().phase, 'closed'); assert.equal(actor.hasResource(), false);
});
test('a different expiry type or a content edit during play ends the active lease', async t => {
  const { actor, service, port, transport } = await setup(t);
  await actor.inspect(4, 802 * 1048576); await actor.prepare(port); await actor.open();
  transport.callback(JSON.stringify({ '@type': 'updateMessageContent', chat_id: 4, message_id: 802 * 1048576, new_content: { '@type': 'messageExpiredPhoto' } }));
  assert.equal(port.shown, false); await actor.close(); assert.equal(actor.hasResource(), false);
  assert.equal(service.store.getFile(9102), undefined);
});
test('the deadline also hides a player whose asynchronous play acknowledgement is still pending', async t => {
  const { actor, port, flags } = await setup(t, true); let resolvePlay, entered;
  const playing = new Promise(resolve => { entered = resolve; });
  port.show = () => { port.shown = true; entered(); return new Promise(resolve => { resolvePlay = resolve; }); };
  await actor.inspect(4, 802 * 1048576); await actor.prepare(port);
  const opening = actor.open(); await playing; flags.now += 14000; await delay(350);
  assert.equal(port.shown, false); assert.equal(actor.snapshot().phase, 'closing');
  resolvePlay(); await assert.rejects(opening); await actor.close(); assert.equal(actor.hasResource(), false);
});
test('video-note expiry uses the video-note type and retains only its current authorized lease', async t => {
  const { actor, transport, port } = await setup(t);
  transport.overrides.set('getMessage', () => raw('videoNote'));
  transport.overrides.set('openMessageContent', () => { transport.callback(JSON.stringify({ '@type': 'updateMessageContent', chat_id: 4, message_id: 802 * 1048576, new_content: { '@type': 'messageExpiredVideoNote' } })); return { '@type': 'ok' }; });
  await actor.inspect(4, 802 * 1048576); await actor.prepare(port); await actor.open();
  assert.equal(actor.snapshot().kind, 'videoNote'); assert.equal(port.shown, true); await assert.rejects(actor.open()); await actor.close();
});
