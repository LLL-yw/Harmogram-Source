import test from 'node:test';
import assert from 'node:assert/strict';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { secretFingerprint } from '../entry/src/main/ets/core/SecretChats.ts';

class RecordedDemo extends DemoTransport {
  requests = []; overrides = new Map();
  start(callback) { this.callback = callback; super.start(callback); }
  send(payload) { const request = JSON.parse(payload); this.requests.push(request);
    if (this.overrides.has(request['@type'])) { const value = this.overrides.get(request['@type']); Promise.resolve(typeof value === 'function' ? value(request) : value).then(value => this.callback(JSON.stringify({ ...value, '@extra': request['@extra'] }))); }
    else super.send(payload);
  }
  update(value) { this.callback(JSON.stringify(value)); }
  calls(type) { return this.requests.filter(request => request['@type'] === type); }
}
async function fixture(t) {
  const transport = new RecordedDemo(), service = new TelegramService(new TdClient(transport, 1000), {
    apiId: 1, apiHash: '0'.repeat(32), databaseDirectory: '/synthetic/db', filesDirectory: '/synthetic/files', databaseEncryptionKey: 'A'.repeat(43) + '=' });
  t.after(() => service.stop()); await service.start(); await service.loadChats();
  return { service, actor: service.secretChats, transport };
}

test('fingerprint follows the pinned TDLib 36-byte base64 format and displays the first 32 bytes exactly', () => {
  const bytes = Buffer.from(Array.from({ length: 36 }, (_, index) => index));
  assert.equal(secretFingerprint(bytes.toString('base64')), Array.from(bytes.subarray(0, 32)).map(byte => byte.toString(16).padStart(2, '0').toUpperCase()).join(' '));
  for (const value of ['', 'a'.repeat(44), 'a'.repeat(48) + '=', '-'.repeat(48), [], undefined]) assert.throws(() => secretFingerprint(value));
});

test('normal Service creates a synthetic secret chat, reads its key, sends text without web previews and changes TTL before closing', async t => {
  const { actor, service, transport } = await fixture(t);
  const chat = await actor.create(1001, () => true); assert.equal(chat.kind, 'secret'); assert.ok(chat.secretId > 0);
  let info = await actor.inspect(chat.id); assert.equal(info.state, 'secretChatStateReady'); assert.equal(info.fingerprint.split(' ').length, 32);
  await service.openChat(chat.id); await actor.inspect(chat.id);
  service.composer.change('仅属于秘密聊天的文字'); await service.composer.submit();
  const sent = transport.calls('sendMessage').at(-1);
  assert.equal(sent.chat_id, chat.id); assert.equal(sent.input_message_content.link_preview_options.is_disabled, true);
  const message = service.store.listMessages(chat.id).at(-1), actions = await service.actions.inspect(chat.id, message.id);
  assert.equal(actions.canCopy, false); assert.equal(actions.canForward, false); assert.equal(message.canSave, false);
  info = await actor.inspect(chat.id); info = await actor.change(info, 15, () => true); assert.equal(info.ttl, 15);
  info = await actor.change(info, null, () => true); assert.equal(info.state, 'secretChatStateClosed'); assert.equal(service.social.access(chat.id).canSend, false);
  await assert.rejects(service.sender.sendText(chat.id, '不得再发', [], 0, () => true));
});

test('pending handshake, changed key and closed state revoke sending until fresh inspection', async t => {
  const { actor, service, transport } = await fixture(t), chat = await actor.create(1001, () => true);
  const raw = { '@type': 'secretChat', id: chat.secretId, user_id: 1001, is_outbound: true, layer: 144, key_hash: 'A'.repeat(48), state: { '@type': 'secretChatStatePending' } };
  transport.overrides.set('getSecretChat', raw); transport.update({ '@type': 'updateSecretChat', secret_chat: raw });
  assert.equal(actor.canSend(chat.id), false); assert.equal((await actor.inspect(chat.id)).state, 'secretChatStatePending');
  await assert.rejects(service.sender.sendText(chat.id, '不能在握手前发送', [], 0, () => true)); assert.equal(transport.calls('sendMessage').length, 0);
  raw.state = { '@type': 'secretChatStateReady' }; raw.key_hash = Buffer.alloc(36, 7).toString('base64'); transport.update({ '@type': 'updateSecretChat', secret_chat: raw });
  assert.equal(actor.canSend(chat.id), false); const fresh = await actor.inspect(chat.id); assert.match(fresh.fingerprint, /^07 07/); assert.equal(actor.canSend(chat.id), true);
  raw.state = { '@type': 'secretChatStateClosed' }; transport.update({ '@type': 'updateSecretChat', secret_chat: raw }); assert.equal(actor.canSend(chat.id), false);
});

test('wrong peer or malformed key cannot become secret send authority; background revokes previous proof', async t => {
  const { actor, service, transport } = await fixture(t), chat = await actor.create(1001, () => true);
  for (const patch of [{ user_id: 1002 }, { key_hash: 'invalid' }, { layer: -1 }, { id: chat.secretId + 1 }]) {
    transport.overrides.set('getSecretChat', { '@type': 'secretChat', id: chat.secretId, user_id: 1001, is_outbound: true, layer: 144, key_hash: 'A'.repeat(48), state: { '@type': 'secretChatStateReady' }, ...patch });
    await assert.rejects(actor.inspect(chat.id)); assert.equal(actor.canSend(chat.id), false);
  }
  transport.overrides.delete('getSecretChat'); await actor.inspect(chat.id);
  service.setVisible(false); service.setVisible(true); assert.equal(actor.canSend(chat.id), false);
  await actor.inspect(chat.id); transport.overrides.set('getMe', { '@type': 'user', id: 2000 });
  await assert.rejects(service.sender.sendText(chat.id, '账号已切换不可发送', [], 0, () => true)); assert.equal(transport.calls('sendMessage').length, 0);
});

test('self, bot, stale page and an uncertain creation do not dispatch repeated secret chat writes', async t => {
  const { actor, transport } = await fixture(t);
  await assert.rejects(actor.create(1000, () => true));
  await assert.rejects(actor.create(1001, () => false));
  transport.overrides.set('getUser', { '@type': 'user', id: 1001, have_access: true, type: { '@type': 'userTypeBot' } });
  await assert.rejects(actor.create(1001, () => true)); assert.equal(transport.calls('createNewSecretChat').length, 0);
  transport.overrides.delete('getUser'); transport.overrides.set('createNewSecretChat', { '@type': 'ok' });
  await assert.rejects(actor.create(1001, () => true)); await assert.rejects(actor.create(1001, () => true));
  assert.equal(transport.calls('createNewSecretChat').length, 1);
});

test('TTL and key changes are rechecked before mutation, and an old inspection cannot restore backgrounded authority', async t => {
  const { actor, service, transport } = await fixture(t), chat = await actor.create(1001, () => true), old = await actor.inspect(chat.id);
  const rawChat = await service.client.request('getChat', { chat_id: chat.id });
  transport.overrides.set('getChat', { ...rawChat, message_auto_delete_time: 60 });
  await assert.rejects(actor.change(old, 15, () => true)); assert.equal(transport.calls('setChatMessageAutoDeleteTime').length, 0);
  transport.overrides.delete('getChat'); let release, waiting;
  const ready = new Promise(resolve => { waiting = resolve; });
  transport.overrides.set('getSecretChat', () => new Promise(resolve => { release = resolve; waiting(); }));
  const work = actor.inspect(chat.id); await ready; service.setVisible(false); service.setVisible(true);
  release({ '@type': 'secretChat', id: chat.secretId, user_id: 1001, is_outbound: true, layer: 144, key_hash: 'A'.repeat(48), state: { '@type': 'secretChatStateReady' } });
  await assert.rejects(work); assert.equal(actor.canSend(chat.id), false);
});

test('failure from a retired inspection cannot revoke a fresh inspection in the current foreground epoch', async t => {
  const { actor, service, transport } = await fixture(t), chat = await actor.create(1001, () => true);
  let release, waiting; const ready = new Promise(resolve => { waiting = resolve; });
  transport.overrides.set('getSecretChat', () => new Promise(resolve => { release = resolve; waiting(); }));
  const retired = actor.inspect(chat.id); await ready; service.setVisible(false); service.setVisible(true);
  transport.overrides.delete('getSecretChat'); await actor.inspect(chat.id); assert.equal(actor.canSend(chat.id), true);
  release({ '@type': 'error', code: 400, message: 'retired inspection' }); await assert.rejects(retired);
  assert.equal(actor.canSend(chat.id), true);
});
