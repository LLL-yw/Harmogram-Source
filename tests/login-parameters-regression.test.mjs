import test from 'node:test';
import assert from 'node:assert/strict';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { DemoLoginTransport } from '../entry/src/main/ets/core/DemoLoginTransport.ts';
const config = { apiId: 1, apiHash: '0'.repeat(32), databaseEncryptionKey: 'A'.repeat(43) + '=', databaseDirectory: '/synthetic/db', filesDirectory: '/synthetic/files' };
class Transport {
  callback; requests = [];
  start(callback) { this.callback = callback; }
  send(payload) {
    const request = JSON.parse(payload); this.requests.push(request);
    if (request['@type'] === 'getAuthorizationState') this.reply(request, { '@type': 'authorizationStateWaitTdlibParameters' });
    if (request['@type'] === 'setTdlibParameters') this.reply(request, { '@type': 'error', code: 400, message: 'PRIVATE_SYNTHETIC_PARAMETER_FAILURE' });
  }
  reply(request, value) { this.callback?.(JSON.stringify({ ...value, '@extra': request['@extra'] })); }
  async stop() { this.callback = undefined; }
}
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
test('a rejected initialization is preserved by a same-state refresh without an implicit replay', async t => {
  const transport = new Transport(), service = new TelegramService(new TdClient(transport, 1000), config);
  t.after(() => service.stop()); await service.start(); await settle();
  const before = service.loginParameters ? service.loginParameters.snapshot().error : service.error;
  assert.ok(before); await service.refreshAuthorization(); await settle();
  const after = service.loginParameters ? service.loginParameters.snapshot().error : service.error;
  assert.equal(after, before);
  assert.equal(transport.requests.filter(r => r['@type'] === 'setTdlibParameters').length, 1);
});
test('initialization failure never exposes the raw transport diagnostic', async t => {
  const service = new TelegramService(new TdClient(new Transport(), 1000), config);
  t.after(() => service.stop()); await service.start(); await settle();
  const error = service.loginParameters ? service.loginParameters.snapshot().error : service.error;
  assert.ok(error); assert.equal(error.includes('PRIVATE_SYNTHETIC_PARAMETER_FAILURE'), false);
});
test('failed startup closes parameter state before pending initialization rejects', async () => {
  class StartupFailure extends Transport {
    start(cb) { super.start(cb); cb(JSON.stringify({ '@type': 'updateAuthorizationState', authorization_state: { '@type': 'authorizationStateWaitTdlibParameters' } })); }
    send(payload) { const r = JSON.parse(payload); this.requests.push(r); if (r['@type'] === 'getAuthorizationState') this.reply(r, { '@type': 'error', code: 500, message: 'SYNTHETIC_START_FAILURE' }); }
  }
  const service = new TelegramService(new TdClient(new StartupFailure(), 1000), config);
  await assert.rejects(service.start()); await settle(); assert.equal(service.loginParameters.snapshot().active, false); assert.equal(service.loginParameters.snapshot().error, ''); await service.stop();
});
test('service disconnect cancels a pending retry and a new synthetic connection remains independent', async t => {
  class Holding extends Transport {
    holdReads = false;
    send(payload) { const r = JSON.parse(payload); if (this.holdReads && r['@type'] === 'getAuthorizationState') { this.requests.push(r); return; } super.send(payload); }
  }
  const transport = new Holding(), service = new TelegramService(new TdClient(transport, 1000), config);
  await service.start(); await settle(); transport.holdReads = true; const retry = service.loginParameters.retry(); await settle();
  const read = transport.requests.at(-1); await service.stop(); await retry; transport.reply(read, { '@type': 'authorizationStateWaitTdlibParameters' });
  assert.equal(service.loginParameters.snapshot().error, ''); assert.equal(service.auth.state, 'idle'); assert.equal(transport.requests.filter(r => r['@type'] === 'setTdlibParameters').length, 1);
  const next = new TelegramService(new TdClient(new DemoLoginTransport()), config); t.after(() => next.stop()); await next.start(); await settle();
  assert.equal(next.auth.state, 'authorizationStateWaitPhoneNumber'); assert.equal(next.loginParameters.snapshot().error, '');
});
