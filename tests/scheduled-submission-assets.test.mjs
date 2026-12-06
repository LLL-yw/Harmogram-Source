import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash, randomBytes } from 'node:crypto';
import ts from 'typescript';
import { ScheduledSubmissionJournal } from '../entry/src/main/ets/core/ScheduledSubmissionJournal.ts';

// Execute the actual ETS adapter with injected OS APIs. These are fault simulations,
// not evidence of native ASSET persistence or OS accessibility enforcement.
const source = await readFile('entry/src/main/ets/platform/ScheduledSubmissionAssets.ets', 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText;
const makeAdapter = new Function('asset', 'cryptoFramework', 'util', compiled.replace(/^import .*;\r?\n/gm, '').replace('export class ', 'class ') + '\nreturn ScheduledSubmissionAssets;');
const owner = { mode: 'demo', userId: 1000 }, namespace = 'harmogram.scheduled-text.v1.demo.1000';
function fixture() {
  const rows = new Map(), calls = [], hooks = {};
  const Tag = { ALIAS: 'alias', SECRET: 'secret', RETURN_TYPE: 'return', ACCESSIBILITY: 'access' };
  const alias = query => Buffer.from(query.get(Tag.ALIAS)).toString('utf8');
  const asset = { Tag, ReturnType: { ALL: 'all' }, Accessibility: { DEVICE_FIRST_UNLOCKED: 'unlocked' },
    async query(q) { calls.push(['query', new Map(q)]); if (hooks.query) return hooks.query(q); const row = rows.get(alias(q)); if (!row) throw { code: 24000002 }; return [new Map(row)]; },
    async add(a) { calls.push(['add', new Map(a)]); if (hooks.add) return hooks.add(a); assert.ok(!rows.has(alias(a))); rows.set(alias(a), new Map(a)); },
    async update(q,a) { calls.push(['update', new Map(q), new Map(a)]); if (hooks.update) return hooks.update(q,a); assert.ok(rows.has(alias(q))); rows.set(alias(q), new Map([...rows.get(alias(q)), ...a])); }
  };
  const crypto = { createMd(name) { assert.equal(name, 'SHA256'); const hash = createHash('sha256'); return { async update(blob) { hash.update(blob.data); }, async digest() { return { data: new Uint8Array(hash.digest()) }; } }; },
    createRandom() { return { async generateRandom(length) { calls.push(['entropy', length]); return { data: hooks.entropy ? hooks.entropy(length) : new Uint8Array(randomBytes(length)) }; } }; }
  };
  const util = { TextEncoder: class { encodeInto(value) { return new TextEncoder().encode(value); } }, TextDecoder: { create(encoding, options) { const decoder = new TextDecoder(encoding, options); return { decodeToString: bytes => decoder.decode(bytes) }; } } };
  const Adapter = makeAdapter(asset, crypto, util);
  return { rows, calls, hooks, asset, Adapter, storage: new Adapter('diagnostic') };
}
test('scheduled native adapter rejects other purposes and unrelated or unsafe account namespaces before OS access', async () => {
  const f = fixture();
  for (const purpose of ['', 'poll', 'folder', undefined, 'diagnostic.submission']) assert.throws(() => new f.Adapter(purpose));
  for (const key of ['harmogram.folder-creation.v1.demo.1000', 'harmogram.poll-creation.v1.demo.1000', 'harmogram.scheduled-text.v1.demo.0', 'harmogram.scheduled-text.v1.demo.01', 'harmogram.scheduled-text.v1.other.1000', 'harmogram.scheduled-text.v1.live.9007199254740992', namespace + '\n', namespace + '.extra']) {
    await assert.rejects(f.storage.read(key)); await assert.rejects(f.storage.write(key, '{}'));
  }
  assert.equal(f.calls.length, 0); assert.equal(f.rows.size, 0);
});
test('scheduled native aliases separate purpose, mode and owner and use the full deterministic digest', async () => {
  const f = fixture(), production = new f.Adapter('submission');
  for (const key of [namespace, namespace.replace('.demo.', '.live.'), namespace.replace('1000','1001')]) {
    await f.storage.write(key, 'diagnostic'); await production.write(key, 'submission');
    assert.equal(await f.storage.read(key), 'diagnostic'); assert.equal(await production.read(key), 'submission');
    for (const purpose of ['diagnostic','submission']) assert.ok(f.rows.has(`harmogram.scheduled.${purpose}.v1.${createHash('sha256').update(key).digest('hex')}`));
  }
  assert.equal(f.rows.size, 6);
});
test('only native item-not-found is absence; locked, unavailable and ambiguous rows never permit overwrite', async () => {
  const f = fixture(); assert.equal(await f.storage.read(namespace), undefined);
  for (const code of [24000001, 24000003, 24000002 + '', undefined]) {
    f.hooks.query = () => { throw { code }; }; await assert.rejects(f.storage.read(namespace)); await assert.rejects(f.storage.write(namespace, '{}'));
  }
  for (const records of [[], [new Map(), new Map()], [new Map()], [new Map([['secret','text']])], [new Map([['secret',new Uint8Array()]])], [new Map([['secret',new Uint8Array(1024)]])]]) {
    f.hooks.query = () => records; await assert.rejects(f.storage.read(namespace)); await assert.rejects(f.storage.write(namespace, '{}'));
  }
  assert.equal(f.calls.filter(c => ['add','update'].includes(c[0])).length, 0);
});
test('native byte capacity is UTF-8 based and malformed UTF-8 never becomes an empty journal', async () => {
  const f = fixture();
  for (const text of ['', 'a'.repeat(1024), '汉'.repeat(342)]) await assert.rejects(f.storage.write(namespace,text));
  assert.equal(f.calls.length, 0);
  await f.storage.write(namespace,'汉'.repeat(341)); assert.equal(await f.storage.read(namespace),'汉'.repeat(341));
  f.hooks.query = () => [new Map([['secret',new Uint8Array([0xc3,0x28])]])];
  await assert.rejects(f.storage.read(namespace)); await assert.rejects(new ScheduledSubmissionJournal(f.storage).load(owner));
});
test('actual journal uses native add with protected SECRET then exact update clearing; no metadata contains text or schedule', async () => {
  const f = fixture(), journal = new ScheduledSubmissionJournal(f.storage), marker = await journal.reserve(owner,-1000123,123);
  const addition = f.calls.find(c => c[0] === 'add')[1];
  assert.equal(addition.get('access'),'unlocked'); assert.ok(addition.get('secret') instanceof Uint8Array);
  assert.deepEqual([...addition.keys()].sort(),['access','alias','secret']);
  assert.deepEqual(await new ScheduledSubmissionJournal(f.storage).load(owner),marker);
  await journal.clear(owner,marker); assert.equal(await journal.load(owner),undefined);
  assert.equal(f.calls.filter(c => c[0] === 'add').length,1); assert.equal(f.calls.filter(c => c[0] === 'update').length,1);
  const update = f.calls.find(c => c[0] === 'update'); assert.deepEqual([...update[1].keys()],['alias']); assert.deepEqual([...update[2].keys()],['secret']);
  assert.equal(JSON.parse(new TextDecoder().decode(update[2].get('secret'))).pending,null);
  assert.ok(f.calls.filter(c => c[0] === 'query').every(c => c[1].get('return') === 'all'));
});
test('native mutation errors neither retry nor switch add and update paths', async () => {
  const f = fixture(); f.hooks.add = () => { throw Error('lost add'); };
  await assert.rejects(f.storage.write(namespace,'{}'),/不会自动重试/);
  assert.equal(f.calls.filter(c => c[0] === 'add').length,1); assert.equal(f.calls.filter(c => c[0] === 'update').length,0);
  f.hooks.add = undefined; await f.storage.write(namespace,'{}');
  f.hooks.update = () => { throw Error('lost update'); };
  await assert.rejects(f.storage.write(namespace,'updated'),/不会自动重试/);
  assert.equal(await f.storage.read(namespace),'{}'); assert.equal(f.calls.filter(c => c[0] === 'update').length,1);
});
test('lost native add response preserves an exact recoverable reservation and blocks another create', async () => {
  const f = fixture(), journal = new ScheduledSubmissionJournal(f.storage);
  f.hooks.add = attributes => { f.rows.set(Buffer.from(attributes.get('alias')).toString(),new Map(attributes)); throw Error('response lost'); };
  await assert.rejects(journal.reserve(owner,8,123));
  const recovered = await new ScheduledSubmissionJournal(f.storage).load(owner);
  assert.equal(recovered.chatId,8); assert.equal(recovered.createdAt,123); assert.match(recovered.token,/^[a-f0-9]{32}$/);
  await assert.rejects(journal.reserve(owner,9,124),/未确认/);
  assert.equal(f.calls.filter(c => c[0] === 'add').length,1);
});
test('native entropy requests sixteen CSPRNG bytes and journal refuses truncated entropy', async () => {
  const f = fixture(); f.hooks.entropy = n => new Uint8Array(Array.from({length:n},(_,i)=>i));
  assert.equal(await f.storage.token(),'000102030405060708090a0b0c0d0e0f');
  assert.deepEqual(f.calls,[['entropy',16]]);
  f.hooks.entropy = () => new Uint8Array(15); await assert.rejects(new ScheduledSubmissionJournal(f.storage).reserve(owner,8,123));
  assert.equal(f.rows.size,0);
});
