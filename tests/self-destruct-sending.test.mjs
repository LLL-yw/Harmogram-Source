import test from 'node:test';
import assert from 'node:assert/strict';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { validateAttachment, attachmentContent } from '../entry/src/main/ets/core/OutgoingAttachment.ts';

const file = (kind = 'photo', seconds = -1) => ({ id: kind, kind, path: `/synthetic/outgoing/123-1-${kind}`, fileName: `${kind}.bin`, size: 100, width: 640, height: 400, duration: 8,
  mimeType: kind === 'photo' ? 'image/jpeg' : kind === 'video' ? 'video/mp4; codecs=avc1' : kind === 'voice' ? 'audio/mp4; codecs=mp4a.40.2' : 'text/plain', selfDestruct: seconds });
class RecordedDemo extends DemoTransport {
  requests = []; overrides = new Map();
  start(callback) { this.callback = callback; super.start(callback); }
  send(payload) { const request = JSON.parse(payload); this.requests.push(request);
    if (this.overrides.has(request['@type'])) { const handler = this.overrides.get(request['@type']); Promise.resolve(typeof handler === 'function' ? handler(request) : handler).then(result => this.callback(JSON.stringify({ ...result, '@extra': request['@extra'] }))); }
    else super.send(payload);
  }
  calls(type) { return this.requests.filter(request => request['@type'] === type); }
}
async function fixture(t) {
  const events = [], storage = { async verify() { events.push('verify'); return 'stable-file-identity'; }, async protect() { events.push('protect'); }, async release() { events.push('release'); } };
  const transport = new RecordedDemo({ async describe(path) { events.push('dispatch'); return { size: 100, fileName: path.split('/').at(-1) }; } });
  const service = new TelegramService(new TdClient(transport, 1000), { apiId: 1, apiHash: '0'.repeat(32), databaseDirectory: '/synthetic/db', filesDirectory: '/synthetic/media', databaseEncryptionKey: 'A'.repeat(43) + '=' }, new ChatStore(), storage);
  t.after(() => service.stop()); await service.start(); await service.loadChats(); await service.openChat(4);
  return { service, transport, storage, events };
}
test('attachment expiry choices are bounded, typed and never added to ordinary or document attachments', () => {
  for (const kind of ['photo', 'video', 'voice']) for (const seconds of [-1, 1, 3, 60]) {
    const value = file(kind, seconds); validateAttachment(value); const expiry = attachmentContent(value, '', []).self_destruct_type;
    assert.equal(expiry['@type'], seconds === -1 ? 'messageSelfDestructTypeImmediately' : 'messageSelfDestructTypeTimer');
    if (seconds > 0) assert.equal(expiry.self_destruct_time, seconds);
  }
  for (const seconds of [0, -2, 61, NaN, 1.5, '3', null]) assert.throws(() => validateAttachment(file('photo', seconds)));
  assert.throws(() => validateAttachment(file('document'))); assert.throws(() => validateAttachment({ ...file('video'), size: 134217729 }));
  assert.throws(() => validateAttachment({ ...file('photo'), width: 5000, height: 5000 }));
  const normal = file(); delete normal.selfDestruct; assert.equal(attachmentContent(normal, '', []).self_destruct_type, null);
});
test('composer keeps expiry with its chat attachment, resets only on explicit selection and sends all three kinds as blocked outgoing media', async t => {
  const { service, transport, events } = await fixture(t);
  for (const [kind, seconds] of [['photo', -1], ['video', 10], ['voice', -1]]) {
    service.composer.attach(file(kind)); service.composer.setAttachmentSelfDestruct(seconds); service.composer.change(`once-${kind}`);
    await service.openChat(2); assert.equal(service.composer.snapshot().attachment, undefined);
    await service.openChat(4); assert.equal(service.composer.snapshot().attachment.selfDestruct, seconds);
    events.length = 0; await service.composer.submit(); assert.deepEqual(events, ['verify', 'protect', 'verify', 'dispatch']);
    const request = transport.calls('sendMessage').at(-1), content = request.input_message_content;
    assert.equal(content.self_destruct_type['@type'], seconds === -1 ? 'messageSelfDestructTypeImmediately' : 'messageSelfDestructTypeTimer');
    const sent = service.store.listMessages(4).find(row => row.text === `once-${kind}`); assert.ok(sent); assert.equal(sent.media, undefined); assert.equal(sent.persistentMediaBlocked, true); assert.equal(sent.canSave, false);
    assert.equal((await service.actions.inspect(4, sent.id)).canCopy, false); assert.equal(service.composer.snapshot().attachment, undefined);
  }
  service.composer.attach(file()); service.composer.setAttachmentSelfDestruct(0); assert.equal(service.composer.snapshot().attachment.selfDestruct, undefined);
});
test('group, secret, self and bot recipients are rejected without a sendMessage dispatch', async t => {
  const { service, transport } = await fixture(t);
  await assert.rejects(service.sender.sendAttachment(2, file(), '', [], 0, () => true));
  const secret = await service.secretChats.create(1001, () => true); await assert.rejects(service.sender.sendAttachment(secret.id, file(), '', [], 0, () => true));
  transport.overrides.set('getMe', { '@type': 'user', id: 1002 }); await assert.rejects(service.sender.sendAttachment(4, file(), '', [], 0, () => true));
  transport.overrides.delete('getMe'); transport.overrides.set('getUser', { '@type': 'user', id: 1002, have_access: true, type: { '@type': 'userTypeBot' } });
  await assert.rejects(service.sender.sendAttachment(4, file(), '', [], 0, () => true)); assert.equal(transport.calls('sendMessage').length, 0);
});
test('account change during durable file protection and changed file identities both block submission and retain input', async t => {
  const { service, transport, storage } = await fixture(t); service.composer.attach(file()); service.composer.change('keep once caption');
  storage.protect = async () => { transport.overrides.set('getMe', { '@type': 'user', id: 2000 }); };
  await assert.rejects(service.composer.submit()); assert.equal(transport.calls('sendMessage').length, 0); assert.equal(service.composer.snapshot().text, 'keep once caption');
  transport.overrides.delete('getMe'); storage.protect = async () => {}; let count = 0; storage.verify = async () => `changed-${++count}`;
  await assert.rejects(service.composer.submit()); assert.equal(transport.calls('sendMessage').length, 0); assert.equal(service.composer.snapshot().attachment.selfDestruct, -1);
});
test('a mismatched expiry receipt retains the draft and blocks retrying the same path even after selecting ordinary media', async t => {
  const { service, transport } = await fixture(t); service.composer.attach(file()); service.composer.change('uncertain once caption');
  transport.overrides.set('sendMessage', { '@type': 'message', id: 123 * 1048576, chat_id: 4, is_outgoing: true, can_be_saved: false,
    self_destruct_type: { '@type': 'messageSelfDestructTypeTimer', self_destruct_time: 10 }, content: { '@type': 'messagePhoto', photo: { sizes: [] } } });
  await assert.rejects(service.composer.submit()); assert.equal(service.composer.snapshot().text, 'uncertain once caption');
  service.composer.setAttachmentSelfDestruct(0); await assert.rejects(service.composer.submit()); assert.equal(transport.calls('sendMessage').length, 1);
  assert.equal(service.store.listMessages(4).some(row => row.id === 123 * 1048576), false);
});
test('uncertain server failures retain the connection latch while an explicit rejection permits a corrected retry', async t => {
  const { service, transport } = await fixture(t);
  transport.overrides.set('sendMessage', { '@type': 'error', code: 500, message: 'synthetic uncertain outcome' });
  await assert.rejects(service.sender.sendAttachment(4, file(), '', [], 0, () => true));
  await assert.rejects(service.sender.sendAttachment(4, { ...file(), id: 'new-ui-id' }, '', [], 0, () => true)); assert.equal(transport.calls('sendMessage').length, 1);
  transport.overrides.set('sendMessage', { '@type': 'error', code: 400, message: 'synthetic explicit rejection' });
  await assert.rejects(service.sender.sendAttachment(4, file('voice'), '', [], 0, () => true));
  transport.overrides.delete('sendMessage'); await service.sender.sendAttachment(4, file('voice'), '', [], 0, () => true);
  assert.equal(transport.calls('sendMessage').length, 3);
});
test('topic APIs and changed navigation cannot bypass the ordinary-private-only self-destruct proof', async t => {
  const { service, transport } = await fixture(t);
  await assert.rejects(service.sender.sendTopicAttachment(11, 7, file(), '', 0, () => true));
  await assert.rejects(service.sender.sendAttachment(4, file(), '', [], 0, () => false)); assert.equal(transport.calls('sendMessage').length, 0);
});
