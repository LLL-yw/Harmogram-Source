import test from 'node:test';
import assert from 'node:assert/strict';
import { TdlibDiagnostics, PINNED_TDLIB_COMMIT } from '../entry/src/main/ets/core/TdlibDiagnostics.ts';
class Transport {
  callback; requests = []; closes = 0; handler; stopped;
  start(callback) { this.callback = callback; }
  send(payload) {
    const r = JSON.parse(payload); this.requests.push(r);
    const response = this.handler ? this.handler(r) : r['@type'] === 'setLogVerbosityLevel' ? { '@type': 'ok' } : r['@type'] === 'getAuthorizationState' ?
      { '@type': 'authorizationStateWaitTdlibParameters' } : { '@type': 'optionValueString', value: r.name === 'version' ? '1.8.64' : PINNED_TDLIB_COMMIT };
    if (response) this.callback(JSON.stringify({ ...response, '@extra': r['@extra'] }));
  }
  async stop() { this.closes++; if (this.stopped) await this.stopped(); this.callback = undefined; }
}
test('native diagnostics inspect only unconfigured library metadata and close before success', async () => {
  const t = new Transport(), probe = new TdlibDiagnostics(() => t);
  const result = await probe.run(); assert.equal(result.closed, true); assert.equal(result.commit, PINNED_TDLIB_COMMIT); assert.equal(t.closes, 1);
  assert.deepEqual(t.requests.map(r => r['@type']), ['setLogVerbosityLevel', 'getAuthorizationState', 'getOption', 'getOption']);
  assert.equal(t.requests[0].new_verbosity_level, 0); assert.equal(t.requests.some(r => /api_id|phone|database|setTdlibParameters/.test(JSON.stringify(r))), false);
});
test('concurrent probes share one client and sequential runs start a new clean client', async () => {
  let count = 0; const transports = [];
  const probe = new TdlibDiagnostics(() => { count++; const t = new Transport(); transports.push(t); return t; });
  const a = probe.run(), b = probe.run(); assert.equal(a, b); await Promise.all([a, b]); assert.equal(count, 1);
  await probe.run(); assert.equal(count, 2); assert.deepEqual(transports.map(t => t.closes), [1, 1]);
});
test('diagnostics refuse an unexpected configured authorization state without querying account data', async () => {
  const t = new Transport(); t.handler = r => r['@type'] === 'setLogVerbosityLevel' ? { '@type': 'ok' } : { '@type': 'authorizationStateReady' };
  await assert.rejects(new TdlibDiagnostics(() => t).run(), /本地检查失败/); assert.equal(t.closes, 1); assert.equal(t.requests.length, 2);
});
test('malformed version, type or nonmatching commit cannot claim pinned library provenance', async () => {
  for (const value of [null, { '@type': 'optionValueInteger', value: 1 }, { '@type': 'optionValueString', value: 'untrusted\nmetadata' }, { '@type': 'optionValueString', value: '1.2.3' }]) {
    const t = new Transport(); t.handler = r => r['@type'] === 'setLogVerbosityLevel' ? { '@type': 'ok' } : r['@type'] === 'getAuthorizationState' ?
      { '@type': 'authorizationStateWaitTdlibParameters' } : value || { '@type': 'optionValueEmpty' };
    await assert.rejects(new TdlibDiagnostics(() => t).run(), /本地检查失败/); assert.equal(t.closes, 1);
  }
});
test('transport and request failures expose no raw payload and still close the client', async () => {
  const privateText = 'private-library-message';
  const factory = new TdlibDiagnostics(() => { throw new Error(privateText); });
  await assert.rejects(factory.run(), error => !error.message.includes(privateText) && /本地检查失败/.test(error.message));
  const t = new Transport(); t.handler = () => ({ '@type': 'error', code: 500, message: privateText });
  await assert.rejects(new TdlibDiagnostics(() => t).run(), error => !error.message.includes(privateText)); assert.equal(t.closes, 1);
  const start = new Transport(); start.start = () => { throw new Error(privateText); };
  await assert.rejects(new TdlibDiagnostics(() => start).run(), /本地检查失败/); assert.equal(start.closes, 0);
});
test('a timeout closes the client without replaying or submitting login parameters', async () => {
  const t = new Transport(); t.handler = () => undefined;
  await assert.rejects(new TdlibDiagnostics(() => t, 20).run(), /本地检查失败/); assert.equal(t.requests.length, 1); assert.equal(t.closes, 1);
});
test('cancellation during an in-flight request closes once and cannot report success', async () => {
  const t = new Transport(); t.handler = () => undefined; const probe = new TdlibDiagnostics(() => t, 300);
  const work = probe.run(); const rejected = assert.rejects(work, /检查已取消/);
  await probe.stop(); await rejected; assert.equal(t.closes, 1);
});
test('close failure prevents success and blocks another native client until process restart', async () => {
  let count = 0; const t = new Transport(); t.stopped = () => { throw new Error('private close failure'); };
  const probe = new TdlibDiagnostics(() => { count++; return t; });
  await assert.rejects(probe.run(), /关闭未完成/); await assert.rejects(probe.run(), /关闭未完成/); assert.equal(count, 1);
});
test('a successful result stays pending until native cleanup has actually completed', async () => {
  let finish; const t = new Transport(); t.stopped = () => new Promise(resolve => { finish = resolve; });
  let done = false; const work = new TdlibDiagnostics(() => t).run().then(value => { done = true; return value; });
  for (let i = 0; i < 12 && !finish; i++) await Promise.resolve();
  assert.equal(typeof finish, 'function'); assert.equal(done, false); finish(); assert.equal((await work).closed, true);
});
