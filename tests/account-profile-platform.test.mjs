import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { accountPaths, validProfileId } from '../entry/src/main/ets/core/AccountProfiles.ts';
import { validateApiCredentials } from '../entry/src/main/ets/core/LoginPreparation.ts';
import { safeAttachmentName } from '../entry/src/main/ets/core/AttachmentRetention.ts';

// Actual ETS storage code with fake ASSET/preferences/filesystem. No OS keystore or device directory has been accessed.
const compile = async name => ts.transpileModule(await readFile(`entry/src/main/ets/platform/${name}.ets`, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText.replace(/^import .*;\r?\n/gm, '').replace(/^export /gm, '');
const keySource = await compile('KeyVault'), apiSource = await compile('AccountCredentials'), settingsSource = await compile('LocalSettings'), profileSource = await compile('AccountProfileStore');
const mediaSource = await compile('MediaFiles');
function fixture() {
  const values = new Map(), calls = [], prefs = new Map(), directories = new Map([['/app/files', 'dir'], ['/app/cache', 'dir']]); let sequence = 0;
  const tag = { ALIAS: 'alias', SECRET: 'secret', RETURN_TYPE: 'return', ACCESSIBILITY: 'access' };
  const alias = query => new TextDecoder().decode(query.get(tag.ALIAS));
  const asset = { Tag: tag, ReturnType: { ALL: 1 }, Accessibility: { DEVICE_FIRST_UNLOCKED: 1 },
    async query(query) { const key = alias(query); calls.push(['query', key]); if (!values.has(key)) throw { code: 24000002 }; return [new Map([[tag.SECRET, values.get(key)]])]; },
    async add(fields) { const key = alias(fields); calls.push(['add', key]); if (values.has(key)) throw { code: 24000003 }; values.set(key, fields.get(tag.SECRET)); },
    async update(query, fields) { const key = alias(query); calls.push(['update', key]); assert.ok(values.has(key)); values.set(key, fields.get(tag.SECRET)); } };
  const crypto = { createRandom() { return { async generateRandom(length) { return { data: new Uint8Array(length).fill(++sequence) }; } }; } };
  const util = { TextEncoder: class { encodeInto(value) { return new TextEncoder().encode(value); } }, TextDecoder: { create() { return { decodeToString(value) { return new TextDecoder('utf-8', { fatal: true }).decode(value); } }; } }, Base64Helper: class { encodeToStringSync(bytes) { return Buffer.from(bytes).toString('base64'); } } };
  const preferences = { async getPreferences(_context, name) { if (!prefs.has(name)) prefs.set(name, new Map()); const rows = prefs.get(name); return { async has(key) { return rows.has(key); }, async get(key, initial) { return rows.has(key) ? rows.get(key) : initial; }, async put(key, value) { rows.set(key, value); }, async flush() {} }; } };
  const fs = { accessSync(path) { return directories.has(path); }, mkdirSync(path) { assert.equal(directories.has(path), false); assert.ok(directories.has(path.slice(0, path.lastIndexOf('/')))); directories.set(path, 'dir'); }, lstatSync(path) { return { isDirectory() { return directories.get(path) === 'dir'; }, isSymbolicLink() { return directories.get(path) === 'link'; } }; } };
  const Key = new Function('asset', 'cryptoFramework', 'util', 'validProfileId', keySource + '\nreturn KeyVault;')(asset, crypto, util, validProfileId);
  const Api = new Function('asset', 'util', 'validProfileId', 'validateApiCredentials', apiSource + '\nreturn AccountCredentials;')(asset, util, validProfileId, validateApiCredentials);
  const Settings = new Function('preferences', 'accountPaths', settingsSource + '\nreturn LocalSettings;')(preferences, accountPaths);
  const { Store, prepare } = new Function('preferences', 'cryptoFramework', 'accountPaths', 'fs', profileSource + '\nreturn {Store:AccountProfileStore,prepare:prepareAccountPaths};')(preferences, crypto, accountPaths, fs);
  return { Key, Api, Settings, Store, prepare, values, calls, prefs, directories, context: { filesDir: '/app/files', cacheDir: '/app/cache' } };
}

test('actual vault reuses the exact legacy key and creates distinct per-profile keys without changing the old record', async () => {
  const f = fixture(), old = new Uint8Array(32).fill(9), id = 'a'.repeat(32);
  f.values.set('harmogram.db.v1', old);
  assert.equal(await f.Key.databaseKey(), Buffer.from(old).toString('base64'));
  const first = await f.Key.databaseKey(id), second = await f.Key.databaseKey('b'.repeat(32));
  assert.notEqual(first, second); assert.equal(await f.Key.databaseKey(id), first); assert.equal(f.values.get('harmogram.db.v1'), old);
  assert.deepEqual(f.calls.filter(row => row[0] === 'add').map(row => row[1]), [`harmogram.db.profile.v1.${id}`, `harmogram.db.profile.v1.${'b'.repeat(32)}`]);
});

test('actual API credential storage isolates profiles, validates readback and never updates database key aliases', async () => {
  const f = fixture(), a = 'a'.repeat(32), b = 'b'.repeat(32);
  assert.equal(await f.Api.read(a), undefined);
  await f.Api.save(a, { apiId: 123, apiHash: 'a'.repeat(32) }); await f.Api.save(b, { apiId: 456, apiHash: 'b'.repeat(32) });
  assert.deepEqual(await f.Api.read(a), { apiId: 123, apiHash: 'a'.repeat(32) });
  await f.Api.save(a, { apiId: 789, apiHash: 'c'.repeat(32) });
  assert.equal((await f.Api.read(b)).apiId, 456); assert.ok([...f.values.keys()].every(key => key.startsWith('harmogram.api.profile.v1.')));
  const count = f.calls.length; await assert.rejects(f.Api.save('../outside', { apiId: 1, apiHash: 'a'.repeat(32) })); assert.equal(f.calls.length, count);
  f.values.set(`harmogram.api.profile.v1.${a}`, new TextEncoder().encode('secret-invalid-json-12345678901234567890'));
  await assert.rejects(f.Api.read(a), error => !error.message.includes('secret-invalid'));
});

test('actual retention settings separate old live, new live and demo lists while keeping ordinary preferences shared', async () => {
  const f = fixture(), id = 'a'.repeat(32), old = new f.Settings(f.context), live = new f.Settings(f.context, id, false), demo = new f.Settings(f.context, id, true);
  await old.saveAttachments(['old.txt']); await live.saveAttachments(['work.txt']); await demo.saveAttachments(['demo.txt']);
  assert.deepEqual(await old.readAttachments(), ['old.txt']); assert.deepEqual(await live.readAttachments(), ['work.txt']); assert.deepEqual(await demo.readAttachments(), ['demo.txt']);
  await live.save({ autoScroll: false }); assert.equal((await old.load()).autoScroll, false); assert.equal((await demo.load()).autoScroll, false);
  assert.equal(f.prefs.get('harmogram_settings_v1').get('unsubmitted_v1'), '["old.txt"]');
});

test('actual directory preparation creates only owned account paths, rejects symlinks and never moves or deletes legacy files', () => {
  const f = fixture(), id = 'a'.repeat(32);
  f.directories.set('/app/files/tdlib', 'dir');
  const paths = f.prepare(f.context, id, false);
  assert.ok(f.directories.has(paths.database)); assert.ok(f.directories.has(paths.outgoing)); assert.ok(f.directories.has('/app/files/tdlib'));
  assert.equal(f.directories.has('/app/files/outgoing'), false);
  const demo = f.prepare(f.context, id, true); assert.notEqual(demo.database, paths.database);
  f.directories.set('/app/files/accounts', 'link'); assert.throws(() => f.prepare(f.context, 'b'.repeat(32), false));
  assert.equal(f.directories.has(`/app/files/accounts/${'b'.repeat(32)}`), false);
});

test('actual catalog preferences contain only metadata and do not reset malformed data', async () => {
  const f = fixture(), store = new f.Store(f.context); assert.equal(await store.read(), undefined);
  await store.write('metadata'); assert.equal(await store.read(), 'metadata');
  f.prefs.get('harmogram_accounts_v1').set('catalog', false); await assert.rejects(store.read());
  assert.equal(f.prefs.get('harmogram_accounts_v1').get('catalog'), false); assert.match(await store.token(), /^[a-f0-9]{32}$/);
});

test('actual offline attachment source accepts only the current account and mode directory, rejects cross-account paths and symlinks', async () => {
  let linked = false, reads = 0;
  const fs = { async lstat() { ++reads; return { size: 4, isFile: () => true, isSymbolicLink: () => linked }; } };
  const Source = new Function('accountPaths', 'safeAttachmentName', 'fs', mediaSource + '\nreturn DemoMediaSource;')(accountPaths, safeAttachmentName, fs);
  const context = { filesDir: '/app/files', cacheDir: '/app/cache' }, id = 'a'.repeat(32), source = new Source(context, id, true);
  const file = `${accountPaths(context.filesDir, context.cacheDir, id, true).outgoing}/1700000000000-1-sample.txt`;
  assert.deepEqual(await source.describe(file), { size: 4, fileName: 'sample.txt' });
  for (const path of ['/app/files/outgoing/1700000000000-1-sample.txt', file.replace('demo-accounts', 'accounts'), file.replace(id, 'b'.repeat(32)), file + '/child', file.replace('1700000000000-1-sample.txt', '..')]) await assert.rejects(source.describe(path));
  assert.equal(reads, 1); linked = true; await assert.rejects(source.describe(file));
});
