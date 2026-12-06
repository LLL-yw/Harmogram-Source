import test from 'node:test';
import assert from 'node:assert/strict';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';

class RecordedDemo extends DemoTransport {
  requests = []; overrides = new Map();
  start(callback) { this.callback = callback; super.start(callback); }
  send(payload) { const request = JSON.parse(payload); this.requests.push(request);
    if (this.overrides.has(request['@type'])) { const handler = this.overrides.get(request['@type']); Promise.resolve(typeof handler === 'function' ? handler(request) : handler).then(result => this.callback(JSON.stringify({ ...result, '@extra': request['@extra'] }))); }
    else super.send(payload);
  }
  calls(type) { return this.requests.filter(request => request['@type'] === type); }
}
const file = (kind = 'photo') => ({ id: kind, kind, path: `/synthetic/outgoing/123-1-${kind}`, fileName: `${kind}.bin`, size: 100, width: 640, height: 400, duration: 8,
  mimeType: kind === 'photo' ? 'image/jpeg' : kind === 'video' ? 'video/mp4; codecs=avc1' : kind === 'voice' ? 'audio/mp4; codecs=mp4a.40.2' : 'text/plain' });
async function fixture(t) {
  const events = [], flags = { verify: '', identity: 'file-identity-1', protect: '' }, storage = {
    async verify(value) { events.push(`verify:${value.kind}`); if (flags.verify) throw new Error(flags.verify); return flags.identity; },
    async protect(value) { events.push(`protect:${value.kind}`); if (flags.protect) throw new Error(flags.protect); }, async release() { events.push('release'); } };
  const transport = new RecordedDemo({ async describe(path) { events.push('dispatch-media'); return { size: 100, fileName: path.split('/').at(-1) }; } });
  const service = new TelegramService(new TdClient(transport, 1000), { apiId: 1, apiHash: '0'.repeat(32), databaseDirectory: '/synthetic/db', filesDirectory: '/synthetic/media', databaseEncryptionKey: 'A'.repeat(43) + '=' }, new ChatStore(), storage);
  t.after(() => service.stop()); await service.start(); await service.loadChats();
  const chat = await service.secretChats.create(1001, () => true); await service.openChat(chat.id); await service.secretChats.inspect(chat.id);
  return { service, transport, chat, storage, events, flags };
}
test('secret composer sends all supported local attachment kinds after two file proofs, durable protection and fresh secret/account checks', async t => {
  const { service, transport, chat, events } = await fixture(t);
  for (const kind of ['photo', 'video', 'document', 'voice']) {
    events.length = 0; service.composer.attach(file(kind)); service.composer.change(`secret-${kind}`); await service.composer.submit();
    const request = transport.calls('sendMessage').at(-1), input = request.input_message_content;
    assert.equal(request.chat_id, chat.id); assert.equal(input['@type'], { photo: 'inputMessagePhoto', video: 'inputMessageVideo', document: 'inputMessageDocument', voice: 'inputMessageVoiceNote' }[kind]);
    assert.deepEqual(events.slice(0, 4), [`verify:${kind}`, `protect:${kind}`, `verify:${kind}`, 'dispatch-media']);
    if (kind !== 'document') assert.equal(input.self_destruct_type, null, 'secret-chat TTL is inherited; per-message private-chat self_destruct_type is not sent');
    const message = service.store.listMessages(chat.id).find(row => row.media?.caption === `secret-${kind}`); assert.ok(message);
    assert.equal(message.canSave, false); assert.equal((await service.actions.inspect(chat.id, message.id)).canForward, false);
    assert.equal(service.composer.snapshot().attachment, undefined);
  }
  assert.equal(service.social.mediaAccess(chat.id, 'animation').allowed, false);
});
test('missing file proof, changed identity and failed protection keep the attachment and caption without a send', async t => {
  const { service, transport, storage, flags } = await fixture(t);
  service.composer.attach(file()); service.composer.change('retain secret caption');
  storage.verify = undefined; await assert.rejects(service.composer.submit());
  let sequence = 0; storage.verify = async () => `identity-${++sequence}`; await assert.rejects(service.composer.submit());
  storage.verify = async () => flags.identity; flags.protect = 'cannot protect'; await assert.rejects(service.composer.submit());
  assert.equal(transport.calls('sendMessage').length, 0); assert.equal(service.composer.snapshot().attachment.id, 'photo'); assert.equal(service.composer.snapshot().text, 'retain secret caption');
});
test('a changed account at the final secret proof cannot receive the local attachment path', async t => {
  const { service, transport, chat, storage } = await fixture(t);
  storage.protect = async () => { transport.overrides.set('getMe', { '@type': 'user', id: 2000 }); };
  await assert.rejects(service.sender.sendAttachment(chat.id, file(), '', [], 0, () => true));
  assert.equal(transport.calls('sendMessage').length, 0); assert.equal(service.secretChats.canSend(chat.id), false);
});
test('a different ready key discovered during final read requires explicit reinspection before any attachment is sent', async t => {
  const { service, transport, chat } = await fixture(t);
  transport.overrides.set('getSecretChat', { '@type': 'secretChat', id: chat.secretId, user_id: 1001, is_outbound: true, layer: 144,
    key_hash: Buffer.alloc(36, 7).toString('base64'), state: { '@type': 'secretChatStateReady' } });
  await assert.rejects(service.sender.sendAttachment(chat.id, file(), '', [], 0, () => true));
  assert.equal(transport.calls('sendMessage').length, 0); assert.equal(service.secretChats.canSend(chat.id), false);
  await service.secretChats.inspect(chat.id); await service.sender.sendAttachment(chat.id, file(), '', [], 0, () => true);
  assert.equal(transport.calls('sendMessage').length, 1);
});
test('background or a switched secret target during local file preparation revokes the pending submission', async t => {
  const { service, transport, chat, storage } = await fixture(t);
  storage.protect = async () => { service.setVisible(false); service.setVisible(true); };
  await assert.rejects(service.sender.sendAttachment(chat.id, file(), '', [], 0, () => true));
  assert.equal(transport.calls('sendMessage').length, 0);
  await service.secretChats.inspect(chat.id);
  storage.protect = async () => { service.store.apply({ '@type': 'updateNewChat', chat: { '@type': 'chat', id: chat.id, title: 'changed', type: { '@type': 'chatTypeSecret', secret_chat_id: chat.secretId + 1, user_id: 1002 } } }); };
  await assert.rejects(service.sender.sendAttachment(chat.id, file(), '', [], 0, () => true)); assert.equal(transport.calls('sendMessage').length, 0);
});
test('mutating the caller attachment during asynchronous preparation cannot change the captured inputFileLocal path', async t => {
  const { service, transport, chat, storage } = await fixture(t); const original = file(); let entered, release;
  const waiting = new Promise(resolve => { entered = resolve; }); let calls = 0;
  storage.verify = async value => { if (++calls === 1) { entered(); await new Promise(resolve => { release = resolve; }); } assert.equal(value.path, '/synthetic/outgoing/123-1-photo'); return 'original-identity'; };
  const sending = service.sender.sendAttachment(chat.id, original, '', [], 0, () => true); await waiting;
  original.path = '/another/account/secret'; original.kind = 'document'; release(); await sending;
  assert.equal(transport.calls('sendMessage').at(-1).input_message_content.photo.photo.path, '/synthetic/outgoing/123-1-photo');
});
test('explicit retries of secret attachments refresh the owner and refuse a changed account before resendMessages', async t => {
  const { service, transport, chat } = await fixture(t);
  transport.overrides.set('getMessage', { '@type': 'message', chat_id: chat.id, id: 123 * 1048576, is_outgoing: true,
    sending_state: { '@type': 'messageSendingStateFailed', can_retry: true }, content: { '@type': 'messagePhoto' } });
  transport.overrides.set('getMe', { '@type': 'user', id: 2000 });
  await assert.rejects(service.sender.retry(chat.id, 123 * 1048576)); assert.equal(transport.calls('resendMessages').length, 0);
});
