import test from 'node:test';
import assert from 'node:assert/strict';
import { LoginPasswordRecovery } from '../entry/src/main/ets/core/LoginPasswordRecovery.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoLoginTransport } from '../entry/src/main/ets/core/DemoLoginTransport.ts';

const passwordState = () => ({ '@type': 'authorizationStateWaitPassword', password_hint: 'hint', has_recovery_email_address: true,
  has_passport_data: false, recovery_email_address_pattern: 'd***@example.com' });
class Transport {
  state = passwordState(); requests = []; beforeRead;
  start(callback) { this.callback = callback; }
  async stop() {}
  send(payload) {
    const request = JSON.parse(payload); this.requests.push(request);
    let response;
    if (request['@type'] === 'getAuthorizationState') { this.beforeRead?.(); response = this.state; }
    else { response = { '@type': 'ok' }; if (request['@type'] === 'recoverAuthenticationPassword') this.state = { '@type': 'authorizationStateReady' }; }
    this.callback(JSON.stringify({ ...response, '@extra': request['@extra'] }));
  }
}
function fixture(t) {
  const transport = new Transport(), client = new TdClient(transport);
  const actor = new LoginPasswordRecovery(client, () => true, state => actor.observe(state));
  client.start(); actor.observe(transport.state);
  t.after(async () => { actor.stop(); await client.stop(); });
  return { actor, transport };
}
test('login recovery requires an explicit mail request and confirms the changed password using the same challenge', async t => {
  const { actor, transport } = fixture(t);
  await assert.rejects(actor.recover('246810', 'PRIVATE_PASSWORD', 'PRIVATE_PASSWORD', 'hint', () => true));
  await actor.request(() => true);
  assert.equal(actor.snapshot().requested, true);
  await actor.recover('246810', 'PRIVATE_PASSWORD', 'PRIVATE_PASSWORD', 'hint', () => true);
  assert.equal(actor.snapshot().active, false);
  assert.equal(transport.requests.filter(request => request['@type'] === 'recoverAuthenticationPassword').length, 1);
  assert.doesNotMatch(JSON.stringify(actor.snapshot()), /PRIVATE_PASSWORD/);
});
test('challenge changes and an abandoned recovery page block mail or password submissions', async t => {
  const { actor, transport } = fixture(t);
  transport.state = { ...passwordState(), password_hint: 'new hint' };
  await assert.rejects(actor.request(() => true));
  assert.equal(transport.requests.filter(request => request['@type'] === 'requestAuthenticationPasswordRecovery').length, 0);
  await actor.refresh(() => true);
  await actor.request(() => true);
  let current = true;
  transport.beforeRead = () => { current = false; };
  await assert.rejects(actor.recover('246810', 'PRIVATE_PASSWORD', 'PRIVATE_PASSWORD', 'hint', () => current));
  assert.equal(transport.requests.filter(request => request['@type'] === 'recoverAuthenticationPassword').length, 0);
});
test('normal offline login exposes password recovery and reaches ready without the old password', async t => {
  const service = new TelegramService(new TdClient(new DemoLoginTransport(), 1000), { apiId: 1, apiHash: '0'.repeat(32),
    databaseDirectory: '/synthetic/db', filesDirectory: '/synthetic/files', databaseEncryptionKey: 'A'.repeat(43) + '=' });
  t.after(() => service.stop());
  await service.start(); await service.submitAuthorization('+12025550123'); await service.submitAuthorization('86420');
  assert.equal(service.auth.state, 'authorizationStateWaitPassword');
  await service.loginPasswordRecovery.request(() => true);
  await service.loginPasswordRecovery.recover('246810', 'PRIVATE_PASSWORD', 'PRIVATE_PASSWORD', 'hint', () => true);
  assert.equal(service.auth.state, 'authorizationStateReady');
});
