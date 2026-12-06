import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { AlbumQrReader } from '../entry/src/main/ets/core/AlbumQrReader.ts';
import { DEMO_MTPROTO_LINK } from '../entry/src/main/ets/core/ProxyLinks.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
const contact = 'https://t.me/contact/demo-alice', invite = 'https://t.me/+harmogram-demo';
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
class Source {
  picks = 0; decodes = []; uri = 'file://media/Photo/1/qr.png'; values = [contact]; pickGate; decodeGate; fail;
  async pick() { this.picks++; if (this.pickGate) return this.pickGate; return this.uri; }
  async decode(uri) { this.decodes.push(uri); if (this.fail) throw new Error(this.fail); if (this.decodeGate) return this.decodeGate; return this.values; }
}
function fixture(t) { const source = new Source(), reader = new AlbumQrReader(source); t.after(() => reader.stop()); return { source, reader }; }
test('the demo personal QR resolves back to its own user through the normal link path', async t => {
  const service = new TelegramService(new TdClient(new DemoTransport()), { apiId: 1, apiHash: 'a'.repeat(32),
    databaseDirectory: 'demo', filesDirectory: 'demo', databaseEncryptionKey: 'A'.repeat(43) + '=' });
  t.after(() => service.stop()); await service.start(); await service.social.me();
  const code = await service.social.myLink(), preview = await service.social.resolve(code.link);
  assert.equal(preview.user.id, 1000); assert.equal(preview.user.username, 'harmogram_me');
});
test('album reads the selected URI but returns decoded content only after explicit choice', async t => {
  const { source, reader } = fixture(t); await reader.scan(); const state = reader.snapshot();
  assert.deepEqual(source.decodes, [source.uri]); assert.equal(state.candidates.length, 1);
  assert.equal(reader.value(state.candidates[0].id), contact); assert.equal(state.busy, false); assert.equal(state.error, '');
  assert.doesNotMatch(JSON.stringify(state), /demo-alice|file:\/\//);
});
test('canceling the photo picker does not decode anything or report an error', async t => {
  const { source, reader } = fixture(t); source.uri = ''; await reader.scan();
  assert.equal(source.decodes.length, 0); assert.deepEqual(reader.snapshot(), { busy: false, candidates: [], error: '' });
});
test('concurrent album attempts share one native picker operation', async t => {
  const { source, reader } = fixture(t), gate = deferred(); source.pickGate = gate.promise;
  const first = reader.scan(), second = reader.scan(); assert.equal(first, second); assert.equal(source.picks, 1);
  assert.equal(reader.snapshot().busy, true); gate.resolve(source.uri); await first; assert.equal(source.decodes.length, 1);
});
test('closing during native selection prevents a late selection from decoding', async t => {
  const { source, reader } = fixture(t), gate = deferred(); source.pickGate = gate.promise;
  const job = reader.scan(); reader.stop(); gate.resolve(source.uri); await job;
  assert.equal(source.decodes.length, 0); assert.equal(reader.snapshot().candidates.length, 0); await assert.rejects(reader.scan());
});
test('abandoning an in-flight decode cannot restore old choices and future scans can recover', async t => {
  const { source, reader } = fixture(t), gate = deferred(); source.decodeGate = gate.promise;
  const job = reader.scan(); await tick(); reader.clear(); gate.resolve([contact]); await job;
  assert.equal(reader.snapshot().candidates.length, 0); source.decodeGate = undefined; source.values = [invite]; await reader.scan();
  assert.equal(reader.value(reader.snapshot().candidates[0].id), invite);
});
test('choice identities from earlier images cannot select content from a new image', async t => {
  const { source, reader } = fixture(t); await reader.scan(); const old = reader.snapshot().candidates[0].id;
  source.values = [invite]; await reader.scan(); assert.throws(() => reader.value(old));
  assert.notEqual(reader.snapshot().candidates[0].id, old); assert.equal(reader.value(reader.snapshot().candidates[0].id), invite);
});
test('duplicate decoded values are trimmed and collapsed without losing distinct codes', async t => {
  const { source, reader } = fixture(t); source.values = [` ${contact} `, invite, contact]; await reader.scan();
  const values = reader.snapshot().candidates.map(choice => reader.value(choice.id)); assert.deepEqual(values, [contact, invite]);
});
test('empty recognition has an actionable state and accepts a later valid image', async t => {
  const { source, reader } = fixture(t); source.values = []; await reader.scan(); assert.match(reader.snapshot().error, /未识别到/);
  source.values = [contact]; await reader.scan(); assert.equal(reader.snapshot().error, ''); assert.equal(reader.snapshot().candidates.length, 1);
});
test('upstream decode failures never expose selected photo URIs or private contents', async t => {
  const { source, reader } = fixture(t); source.fail = `private ${source.uri} secret-token`; await reader.scan();
  assert.match(reader.snapshot().error, /识码失败/); assert.doesNotMatch(JSON.stringify(reader.snapshot()), /qr.png|secret-token/);
  source.fail = undefined; await reader.scan(); assert.equal(reader.snapshot().error, '');
});
test('invalid payloads are ignored and candidate retention is bounded to eight', async t => {
  const { source, reader } = fixture(t); source.values = ['', null, 5, 'x'.repeat(4097), 'a\nb', ...Array.from({ length: 20 }, (_, i) => `https://t.me/user${i}`)];
  await reader.scan(); assert.equal(reader.snapshot().candidates.length, 8);
  reader.snapshot().candidates[0].label = 'mutated'; assert.notEqual(reader.snapshot().candidates[0].label, 'mutated');
});
test('multiple-code labels do not expose proxy authentication or contact tokens', async t => {
  const { source, reader } = fixture(t); source.values = [contact, invite, DEMO_MTPROTO_LINK]; await reader.scan(); const state = reader.snapshot();
  assert.match(state.candidates[0].label, /联系人资料/); assert.match(state.candidates[1].label, /群邀请/); assert.match(state.candidates[2].label, /代理配置/);
  assert.doesNotMatch(JSON.stringify(state), /demo-alice|harmogram-demo|secret=|t\.me/);
  assert.equal(reader.value(state.candidates[2].id), DEMO_MTPROTO_LINK);
});
test('choosing while busy, with invalid IDs, after clear or after stop is rejected', async t => {
  const { reader, source } = fixture(t); const job = reader.scan(); assert.throws(() => reader.value(8)); await job;
  const id = reader.snapshot().candidates[0].id;
  for (const value of [NaN, Infinity, id + 0.5, id - 1, id + 1]) assert.throws(() => reader.value(value));
  reader.clear(); assert.throws(() => reader.value(id)); source.values = [contact]; await reader.scan(); const nextId = reader.snapshot().candidates[0].id;
  reader.stop(); assert.throws(() => reader.value(nextId));
});
