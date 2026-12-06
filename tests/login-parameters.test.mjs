import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { LoginParameters } from '../entry/src/main/ets/core/LoginParameters.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoLoginTransport } from '../entry/src/main/ets/core/DemoLoginTransport.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
const wait = { '@type': 'authorizationStateWaitTdlibParameters' };
const config = { apiId: 1, apiHash: '0'.repeat(32), databaseEncryptionKey: 'A'.repeat(43) + '=', databaseDirectory: '/synthetic/db', filesDirectory: '/synthetic/files' };
const settle = async () => { for (let i = 0; i < 24; i++) await Promise.resolve(); };
class Transport {
  callback; requests = []; throwSend = false;
  start(cb) { this.callback = cb; }
  send(payload) { if (this.throwSend) throw new Error('PRIVATE_SEND_DETAIL'); this.requests.push(JSON.parse(payload)); }
  reply(r, value = { '@type': 'ok' }) { this.callback?.(JSON.stringify({ ...value, '@extra': r['@extra'] })); }
  async stop() { this.callback = undefined; }
  params() { return this.requests.filter(r => r['@type'] === 'setTdlibParameters'); }
  reads() { return this.requests.filter(r => r['@type'] === 'getAuthorizationState'); }
}
function setup(t, timeout = 1500) {
  const transport = new Transport(), client = new TdClient(transport, timeout), applied = [];
  const flow = new LoginParameters(client, config, state => { applied.push(state['@type']); flow.observe(state); }, () => true);
  client.start(); t.after(async () => { flow.stop(); await client.stop(); });
  flow.observe(wait); return { transport, client, flow, applied };
}
async function failed(f) {
  const work = f.flow.retry(); await settle(); f.transport.reply(f.transport.params()[0], { '@type': 'error', code: 400, message: 'PRIVATE_REJECTION' });
  await assert.rejects(work, error => !error.message.includes('PRIVATE_REJECTION')); return f;
}
test('initial dispatch and reentrant or repeated calls share one flight before any transport dispatch', async t => {
  const f = setup(t), a = f.flow.retry(), b = f.flow.retry(); assert.equal(a, b); assert.equal(f.flow.snapshot().busy, true);
  f.flow.subscribe(() => { if (f.flow.snapshot().busy) f.flow.retry().catch(() => {}); });
  f.flow.observe(wait); await settle(); assert.equal(f.transport.params().length, 1); f.transport.reply(f.transport.params()[0]); await a;
});
test('definitive rejection is redacted, retryable and survives repeated same-state observations', async t => {
  const f = await failed(setup(t)), before = f.flow.snapshot();
  assert.equal(before.stage, 'failed'); assert.equal(before.canRetry, true); assert.ok(before.error);
  f.flow.observe(wait); f.flow.observe(wait); await settle(); assert.equal(f.flow.snapshot().error, before.error); assert.equal(f.transport.params().length, 1);
  for (const secret of ['PRIVATE_REJECTION', config.databaseEncryptionKey, config.apiHash, config.databaseDirectory]) assert.equal(JSON.stringify(before).includes(secret), false);
});
test('explicit retry reads current authorization before one setter and Ok awaits a real state update', async t => {
  const f = await failed(setup(t)), a = f.flow.retry(); await settle(); assert.equal(f.transport.reads().length, 1); assert.equal(f.transport.params().length, 1);
  assert.equal(f.flow.snapshot().stage, 'checking'); f.transport.reply(f.transport.reads()[0], wait); await settle();
  assert.equal(f.transport.params().length, 2); assert.equal(f.transport.params()[1].api_id, config.apiId); assert.equal(f.transport.params()[1].api_hash, config.apiHash);
  assert.equal(f.transport.params()[1].use_secret_chats, true);
  f.transport.reply(f.transport.params()[1]); await a;
  assert.equal(f.flow.snapshot().stage, 'awaiting'); assert.equal(f.flow.snapshot().canRetry, false); assert.deepEqual(f.applied, ['authorizationStateWaitTdlibParameters']);
  f.flow.observe(wait); await assert.rejects(f.flow.retry()); assert.equal(f.transport.params().length, 2);
});
test('concurrent retries share both the fresh read and setter', async t => {
  const f = await failed(setup(t)), a = f.flow.retry(), b = f.flow.retry(); assert.equal(a, b); await settle();
  f.transport.reply(f.transport.reads()[0], wait); await settle(); const c = f.flow.retry(); assert.equal(a, c);
  f.transport.reply(f.transport.params()[1]); await a; assert.equal(f.transport.reads().length, 1); assert.equal(f.transport.params().length, 2);
});
test('a failed preflight preserves rejection and refuses a setter without exposing the read error', async t => {
  const f = await failed(setup(t)), before = f.flow.snapshot().error, a = f.flow.retry(); await settle();
  f.transport.reply(f.transport.reads()[0], { '@type': 'error', code: 500, message: 'PRIVATE_READ_DETAIL' }); await assert.rejects(a, /无法核对/);
  assert.equal(f.flow.snapshot().error, before); assert.equal(f.flow.snapshot().canRetry, true); assert.equal(f.transport.params().length, 1);
  assert.equal(JSON.stringify(f.flow.snapshot()).includes('PRIVATE_READ_DETAIL'), false);
});
test('malformed fresh authorization cannot replace the failure or dispatch parameters', async t => {
  const f = await failed(setup(t)), a = f.flow.retry(); await settle(); f.transport.reply(f.transport.reads()[0], { '@type': 'ok' });
  await assert.rejects(a, /无法核对/); assert.equal(f.flow.snapshot().canRetry, true); assert.equal(f.transport.params().length, 1); assert.deepEqual(f.applied, []);
});
for (const next of ['authorizationStateWaitPhoneNumber', 'authorizationStateReady', 'authorizationStateClosed']) {
  test(`fresh ${next} advances authorization without another setter`, async t => {
    const f = await failed(setup(t)), a = f.flow.retry(); await settle(); f.transport.reply(f.transport.reads()[0], { '@type': next }); await a;
    assert.deepEqual(f.applied, [next]); assert.equal(f.flow.snapshot().active, false); assert.equal(f.transport.params().length, 1);
  });
}
test('a late read cannot overwrite a newer close', async t => {
  const f = await failed(setup(t)), a = f.flow.retry(); await settle(); f.flow.observe({ '@type': 'authorizationStateClosed' });
  f.transport.reply(f.transport.reads()[0], wait); await a; assert.deepEqual(f.applied, []); assert.equal(f.flow.snapshot().active, false); assert.equal(f.transport.params().length, 1);
});
test('even a newer same-state update invalidates the older preflight without replay', async t => {
  const f = await failed(setup(t)), a = f.flow.retry(); await settle(); f.flow.observe(wait);
  f.transport.reply(f.transport.reads()[0], { '@type': 'authorizationStateWaitPhoneNumber' }); await a;
  assert.equal(f.flow.snapshot().stage, 'failed'); assert.match(f.flow.snapshot().notice, /状态已更新/); assert.equal(f.transport.params().length, 1); assert.deepEqual(f.applied, []);
});
test('stop before queued startup dispatch sends nothing', async t => {
  const f = setup(t); f.flow.stop(); await settle(); assert.equal(f.transport.requests.length, 0); assert.equal(f.flow.snapshot().busy, false); await assert.rejects(f.flow.retry());
});
test('late initial failure after cancellation cannot restore an error', async t => {
  const f = setup(t), a = f.flow.retry(); await settle(); f.flow.stop(); f.transport.reply(f.transport.params()[0], { '@type': 'error', code: 400, message: 'PRIVATE_LATE_ERROR' }); await a;
  assert.equal(f.flow.snapshot().error, ''); assert.equal(f.flow.snapshot().active, false);
});
test('an old flight cannot clear or fail a new initialization epoch', async t => {
  const f = setup(t), old = f.flow.retry(); await settle(); f.flow.observe({ '@type': 'authorizationStateWaitPhoneNumber' }); f.flow.observe(wait); await settle();
  const current = f.flow.retry(); f.transport.reply(f.transport.params()[0], { '@type': 'error', code: 400, message: 'PRIVATE_OLD_ERROR' }); await old;
  assert.equal(f.flow.snapshot().busy, true); assert.equal(f.flow.snapshot().error, ''); f.transport.reply(f.transport.params()[1]); await current; assert.equal(f.flow.snapshot().stage, 'awaiting');
});
test('request timeout remains unknown and cannot replay after a same-state refresh', async t => {
  const f = setup(t, 25); await assert.rejects(f.flow.retry(), /尚未确认/); f.flow.observe(wait); await assert.rejects(f.flow.retry());
  assert.equal(f.flow.snapshot().stage, 'unknown'); assert.equal(f.flow.snapshot().canRetry, false); assert.equal(f.transport.params().length, 1);
});
for (const code of [408, 429, 500]) {
  test(`ambiguous ${code} response cannot enable another parameter submission`, async t => {
    const f = setup(t), a = f.flow.retry(); await settle(); f.transport.reply(f.transport.params()[0], { '@type': 'error', code, message: 'PRIVATE_DIAGNOSTIC' });
    await assert.rejects(a, /尚未确认/); assert.equal(f.flow.snapshot().canRetry, false); assert.equal(f.flow.snapshot().error.includes('PRIVATE_DIAGNOSTIC'), false);
  });
}
test('send failure is unknown and redacted', async t => {
  const f = setup(t); f.transport.throwSend = true; await assert.rejects(f.flow.retry(), /尚未确认/); assert.equal(f.flow.snapshot().error.includes('PRIVATE_SEND_DETAIL'), false); await assert.rejects(f.flow.retry());
});
test('unexpected acknowledgement cannot claim initialization succeeded', async t => {
  const f = setup(t), a = f.flow.retry(); await settle(); f.transport.reply(f.transport.params()[0], { '@type': 'optionValueBoolean', value: true });
  await assert.rejects(a, /尚未确认/); assert.equal(f.flow.snapshot().stage, 'unknown'); assert.equal(f.flow.snapshot().notice, '');
});
test('stop during retry submission discards a late acknowledgement', async t => {
  const f = await failed(setup(t)), a = f.flow.retry(); await settle(); f.transport.reply(f.transport.reads()[0], wait); await settle();
  f.flow.stop(); f.transport.reply(f.transport.params()[1]); await a; assert.equal(f.flow.snapshot().stage, 'idle'); assert.equal(f.flow.snapshot().notice, '');
});
test('explicit synthetic failure recovers to phone, code and offline Ready without a native transport', async t => {
  const service = new TelegramService(new TdClient(new DemoLoginTransport(new DemoTransport(), () => Date.now(), { parameterFailures: 1 })), config);
  t.after(() => service.stop()); await service.start(); await settle(); assert.equal(service.loginParameters.snapshot().canRetry, true);
  await service.refreshAuthorization(); assert.equal(service.loginParameters.snapshot().canRetry, true);
  await service.loginParameters.retry(); assert.equal(service.auth.state, 'authorizationStateWaitPhoneNumber');
  await service.submitAuthorization('+12025550123'); await service.submitAuthorization('24680'); assert.equal(service.auth.state, 'authorizationStateReady');
});
test('canceling a delayed synthetic parameter attempt clears its timer and cannot authorize later', async () => {
  const transport = new DemoLoginTransport(new DemoTransport(), () => Date.now(), { parameterFailures: 1, parameterDelayMs: 15 });
  const events = []; transport.start(value => events.push(JSON.parse(value))); transport.send(JSON.stringify({ '@type': 'setTdlibParameters', '@extra': 'synthetic' }));
  await transport.stop(); const count = events.length; await delay(35); assert.equal(events.length, count);
});
