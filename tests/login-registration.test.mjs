import test from 'node:test';
import assert from 'node:assert/strict';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { LoginRegistration } from '../entry/src/main/ets/core/LoginRegistration.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoLoginTransport } from '../entry/src/main/ets/core/DemoLoginTransport.ts';

function registration(text = 'Telegram terms', minimumAge = 16) {
  return { '@type': 'authorizationStateWaitRegistration', terms_of_service: { '@type': 'termsOfService',
    text: { '@type': 'formattedText', text, entities: [] }, min_user_age: minimumAge, show_popup: true } };
}
class Transport {
  state = registration();
  requests = [];
  handler;
  start(callback) { this.callback = callback; }
  async stop() {}
  send(payload) {
    const request = JSON.parse(payload);
    this.requests.push(request);
    let value;
    if (this.handler) value = this.handler(request);
    else if (request['@type'] === 'getAuthorizationState') value = this.state;
    else if (request['@type'] === 'registerUser') { this.state = { '@type': 'authorizationStateReady' }; value = { '@type': 'ok' }; }
    if (value) this.callback(JSON.stringify({ ...value, '@extra': request['@extra'] }));
  }
}
function fixture(t) {
  const transport = new Transport(), client = new TdClient(transport, 50);
  let allowed = true;
  const actor = new LoginRegistration(client, () => allowed, state => actor.observe(state));
  client.start(); actor.observe(transport.state);
  t.after(async () => { actor.stop(); await client.stop(); });
  return { transport, actor, setAllowed(value) { allowed = value; } };
}

test('registration requires current terms consent, valid names and an explicit submit', async t => {
  const { transport, actor } = fixture(t), revision = actor.snapshot().revision;
  assert.equal(actor.snapshot().minimumAge, 16);
  assert.equal(transport.requests.length, 0);
  await assert.rejects(actor.register('Alice', '', false, revision, false, () => true));
  await assert.rejects(actor.register('', 'Smith', true, revision, false, () => true));
  await actor.register(' Alice ', ' Smith ', true, revision, false, () => true);
  assert.deepEqual(transport.requests.filter(request => request['@type'] === 'registerUser').map(request =>
    [request.first_name, request.last_name, request.disable_notification]), [['Alice', 'Smith', true]]);
  assert.equal(actor.snapshot().active, false);
});

test('null terms permit registration while missing or malformed terms require an explicit state refresh', async t => {
  const { actor, transport } = fixture(t);
  actor.observe({ '@type': 'authorizationStateWaitRegistration' });
  assert.equal(actor.snapshot().termsAvailable, false);
  transport.state = { '@type': 'authorizationStateWaitRegistration', terms_of_service: null };
  actor.observe(transport.state);
  await actor.register('Alice', '', false, actor.snapshot().revision, true, () => true);
  assert.equal(transport.requests.find(request => request['@type'] === 'registerUser').disable_notification, false);
});

test('changed server terms invalidate the prior consent before dispatch', async t => {
  const { actor, transport } = fixture(t), revision = actor.snapshot().revision;
  transport.state = registration('Updated terms');
  await assert.rejects(actor.register('Alice', '', true, revision, false, () => true));
  assert.notEqual(actor.snapshot().revision, revision);
  assert.equal(transport.requests.filter(request => request['@type'] === 'registerUser').length, 0);
});

test('leaving a registration page while checking the state prevents registration', async t => {
  const { actor, transport } = fixture(t);
  let current = true;
  transport.handler = request => { current = false; return transport.state; };
  await assert.rejects(actor.register('Alice', '', true, actor.snapshot().revision, false, () => current));
  assert.equal(transport.requests.filter(request => request['@type'] === 'registerUser').length, 0);
});

test('uncertain registration is serialized and requires an explicit refresh before manual retry', async t => {
  const { actor, transport } = fixture(t), revision = actor.snapshot().revision;
  transport.handler = request => request['@type'] === 'getAuthorizationState' ? transport.state : undefined;
  const pending = actor.register('Alice', '', true, revision, false, () => true);
  await assert.rejects(actor.register('Alice', '', true, revision, false, () => true));
  await assert.rejects(pending);
  assert.equal(actor.snapshot().uncertain, true);
  await assert.rejects(actor.register('Alice', '', true, revision, false, () => true));
  assert.equal(transport.requests.filter(request => request['@type'] === 'registerUser').length, 1);
  await actor.refresh();
  assert.equal(actor.snapshot().uncertain, false);
});

test('the offline login normal entry point reaches registration and then the actual Service ready state', async t => {
  const service = new TelegramService(new TdClient(new DemoLoginTransport(), 1000), { apiId: 1, apiHash: '0'.repeat(32),
    databaseDirectory: '/synthetic/db', filesDirectory: '/synthetic/files', databaseEncryptionKey: 'A'.repeat(43) + '=' });
  t.after(() => service.stop());
  await service.start();
  await service.submitAuthorization('+12025550123');
  await service.submitAuthorization('13579');
  assert.equal(service.auth.state, 'authorizationStateWaitRegistration');
  await service.registration.register('演示用户', '', true, service.registration.snapshot().revision, false, () => true);
  assert.equal(service.auth.state, 'authorizationStateReady');
});
