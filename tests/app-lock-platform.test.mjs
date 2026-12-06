import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { AppLock } from '../entry/src/main/ets/core/AppLock.ts';
import { SessionHost } from '../entry/src/main/ets/core/SessionHost.ts';
import { ContentWindowPolicy } from '../entry/src/main/ets/core/ContentWindowPolicy.ts';
import { ContentProtection } from '../entry/src/main/ets/core/ContentProtection.ts';
import { IncomingLinks } from '../entry/src/main/ets/core/IncomingLinks.ts';
import { MessageNotificationRecovery } from '../entry/src/main/ets/core/MessageNotificationRecovery.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';

// Actual ETS lifecycle/adapters under fake OS calls. No device authentication, biometric capture or native window is exercised.
const compile = async file => ts.transpileModule(await readFile(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText.replace(/^import .*;\r?\n/gm, '').replaceAll('export class ', 'class ');
const native = await compile('entry/src/main/ets/platform/SystemAppLock.ets');
const session = await compile('entry/src/main/ets/platform/AppSession.ets');
const makeNative = new Function('preferences', 'userAuth', 'cryptoFramework', 'setTimeout', 'clearTimeout', native + '\nreturn {AppLockStorage,SystemLockAuthentication};');
function nativeFixture() {
  const instances = [], requests = [], random = { pending: undefined, sequence: 0 }, store = { value: false, flushes: 0, async get(_key, initial) { return this.value ?? initial; }, async put(_key, value) { this.value = value; }, async flush() { ++this.flushes; } };
  const userAuth = { UserAuthType: { PIN: 1, FINGERPRINT: 2, FACE: 4 }, AuthTrustLevel: { ATL3: 30000 }, UserAuthResultCode: { SUCCESS: 12500000 },
    getAvailableStatus(type, level) { assert.equal(level, 30000); if (type === 4) throw new Error('face unavailable'); },
    getUserAuthInstance(param, widget) {
      requests.push({ param, widget }); const instance = { callback: undefined, starts: 0, cancels: 0, offs: 0,
        on(kind, callback) { assert.equal(kind, 'result'); this.callback = callback; }, off() { ++this.offs; }, start() { ++this.starts; }, cancel() { ++this.cancels; } };
      instances.push(instance); return instance;
    } };
  const cryptoFramework = { createRandom() { return { async generateRandom(size) { assert.equal(size, 32); return random.pending ? random.pending : { data: new Uint8Array(32).fill(++random.sequence) }; } }; } };
  const classes = makeNative({ async getPreferences() { return store; } }, userAuth, cryptoFramework, setTimeout, clearTimeout);
  return { ...classes, instances, requests, random, store, auth: new classes.SystemLockAuthentication() };
}
const tick = () => new Promise(resolve => setImmediate(resolve));

test('actual system auth adapter accepts only the OS success code with a requested auth type and uses fresh challenges', async () => {
  const f = nativeFixture(); assert.equal(await f.auth.available(), true);
  for (const [result, authType, accepted] of [[0, 1, false], [12500000, undefined, false], [12500000, 4, false], [12500000, 1, true]]) {
    const work = f.auth.authenticate(); await tick(); f.instances.at(-1).callback.onResult({ result, authType }); assert.equal(await work, accepted);
    assert.equal(f.instances.at(-1).offs, 1);
  }
  assert.deepEqual(f.requests[0].param.authType, [1, 2]);
  assert.equal(f.requests[0].param.authTrustLevel, 30000); assert.equal(f.requests[0].param.reuseUnlockResult, undefined);
  assert.notDeepEqual(f.requests[0].param.challenge, f.requests[1].param.challenge);
});

test('actual adapter ignores canceled and late callbacks, including cancel during challenge generation', async () => {
  const f = nativeFixture(); let release;
  f.random.pending = new Promise(resolve => { release = resolve; });
  const before = f.auth.authenticate(); f.auth.cancel(); release({ data: new Uint8Array(32) });
  assert.equal(await before, false); assert.equal(f.instances.length, 0);
  f.random.pending = undefined;
  const work = f.auth.authenticate(); await tick(); const instance = f.instances.at(-1), callback = instance.callback;
  f.auth.cancel(); assert.equal(await work, false); assert.equal(instance.cancels, 1);
  callback.onResult({ result: 12500000, authType: 1 });
  assert.equal(instance.offs, 1);
});

test('actual policy storage persists and flushes a boolean and rejects malformed stored values', async () => {
  const f = nativeFixture(), storage = new f.AppLockStorage({});
  assert.equal(await storage.read(), false); await storage.write(true); assert.equal(await storage.read(), true); assert.equal(f.store.flushes, 1);
  f.store.value = 'false'; await assert.rejects(storage.read());
});

test('actual AppSession gates service visibility on authentication and confirmed window privacy, then locks on background', async () => {
  const policy = { value: false, async read() { return this.value; }, async write(value) { this.value = value; } };
  const auth = { calls: 0, cancels: 0, async available() { return true; }, async authenticate() { ++this.calls; return true; }, cancel() { ++this.cancels; } };
  class Storage { constructor() { return policy; } }
  class Authentication { constructor() { return auth; } }
  const make = new Function('SessionHost', 'ContentWindowPolicy', 'IncomingLinks', 'MessageNotificationRecovery', 'AppLock', 'AppLockStorage', 'SystemLockAuthentication', 'ContentProtection', session + '\nreturn AppSession;');
  const App = make(SessionHost, ContentWindowPolicy, IncomingLinks, MessageNotificationRecovery, AppLock, Storage, Authentication, ContentProtection);
  let confirm, block = false;
  App.privacy.attach({ async setPrivacy(enabled) { if (enabled && block) await new Promise(resolve => { confirm = resolve; }); } });
  assert.equal(App.visible, false); await App.initializeLock({}); assert.equal(App.visible, true);
  const service = { store: new ChatStore(), savedNotificationSounds: { suspend() {} }, visibility: [], async start() {}, async stop() {}, setVisible(value) { this.visibility.push(value); } };
  await App.connect(service);
  block = true; await App.lock.change(true, () => App.visible);
  assert.equal(App.lock.snapshot().locked, false); assert.equal(App.visible, false); assert.equal(service.visibility.at(-1), false);
  confirm(); await tick(); assert.equal(App.visible, true); assert.equal(service.visibility.at(-1), true);
  let mediaCanceled = 0; App.recordingCancel = () => { ++mediaCanceled; };
  App.visible = false; assert.equal(App.lock.snapshot().locked, true); assert.equal(service.visibility.at(-1), false); assert.ok(mediaCanceled > 0);
  App.visible = true; assert.equal(App.visible, false); assert.equal(service.visibility.at(-1), false);
  await App.lock.unlock(); assert.equal(App.visible, true); assert.equal(service.visibility.at(-1), true);
  await App.stop();
});
