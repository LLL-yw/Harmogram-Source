import test from 'node:test';
import assert from 'node:assert/strict';
import { AppLock } from '../entry/src/main/ets/core/AppLock.ts';

function fixture(enabled = false) {
  const storage = { value: enabled, writes: [], failRead: false, failWrite: false,
    async read() { if (this.failRead) throw new Error('read'); return this.value; },
    async write(value) { this.writes.push(value); this.value = value; if (this.failWrite) throw new Error('uncertain flush'); } };
  const auth = { calls: 0, cancels: 0, availableValue: true, result: true, pending: undefined,
    async available() { return this.availableValue; }, async authenticate() { ++this.calls; return this.pending ? this.pending : this.result; }, cancel() { ++this.cancels; } };
  return { actor: new AppLock(storage, auth), storage, auth };
}

test('cold start loads the saved lock policy without starting authentication; an enabled policy starts locked', async () => {
  const f = fixture(true); assert.equal(f.actor.snapshot().locked, true); assert.equal(f.actor.snapshot().ready, false);
  await f.actor.load(); assert.equal(f.actor.snapshot().locked, true); assert.equal(f.auth.calls, 0);
  await f.actor.unlock(); assert.equal(f.actor.snapshot().locked, false);
  await f.actor.load(); assert.equal(f.actor.snapshot().locked, false); assert.equal(f.auth.calls, 1);
});

test('enable and disable both require new system proof and confirmed persistence', async () => {
  const f = fixture(); await f.actor.load(); assert.equal(f.actor.snapshot().locked, false);
  await f.actor.change(true, () => true);
  assert.equal(f.actor.snapshot().enabled, true); assert.equal(f.actor.snapshot().locked, false); assert.deepEqual(f.storage.writes, [true]);
  await f.actor.change(false, () => true); assert.equal(f.actor.snapshot().enabled, false); assert.equal(f.auth.calls, 2); assert.deepEqual(f.storage.writes, [true, false]);
});

test('failed authentication, canceled page and repeated requests never save or unlock', async () => {
  const f = fixture(); await f.actor.load(); f.auth.result = false;
  await assert.rejects(f.actor.change(true, () => true)); assert.deepEqual(f.storage.writes, []);
  f.auth.result = true; let release, active = true;
  f.auth.pending = new Promise(resolve => { release = resolve; });
  const work = f.actor.change(true, () => active);
  await assert.rejects(f.actor.change(true, () => true), /等待/);
  active = false; release(true); await assert.rejects(work); assert.deepEqual(f.storage.writes, []);
  const locked = fixture(true); await locked.actor.load(); locked.auth.result = false;
  await assert.rejects(locked.actor.unlock()); assert.equal(locked.actor.snapshot().locked, true);
});

test('backgrounding cancels authentication and ignores a late success after foregrounding', async () => {
  const f = fixture(true); await f.actor.load(); let release;
  f.auth.pending = new Promise(resolve => { release = resolve; });
  const work = f.actor.unlock(); f.actor.visibility(false); f.actor.visibility(true); release(true);
  await assert.rejects(work); assert.equal(f.actor.snapshot().locked, true); assert.ok(f.auth.cancels > 0);
  f.auth.pending = undefined; await f.actor.unlock(); assert.equal(f.actor.snapshot().locked, false);
  f.actor.visibility(false); assert.equal(f.actor.snapshot().locked, true);
});

test('unreadable startup policy fails closed and explicit retry can recover; missing credentials never disable an enabled lock', async () => {
  const f = fixture(true); f.storage.failRead = true;
  await assert.rejects(f.actor.load()); assert.equal(f.actor.snapshot().ready, false); assert.equal(f.actor.snapshot().locked, true);
  f.storage.failRead = false; f.auth.availableValue = false; await f.actor.load();
  assert.equal(f.actor.snapshot().available, false); assert.equal(f.actor.snapshot().enabled, true); assert.equal(f.actor.snapshot().locked, true);
});

test('a write that may have committed remains locked until a new explicit proof and successful write', async () => {
  const f = fixture(); await f.actor.load(); f.storage.failWrite = true;
  await assert.rejects(f.actor.change(true, () => true));
  assert.equal(f.actor.snapshot().enabled, true); assert.equal(f.actor.snapshot().locked, true);
  await f.actor.load(); assert.equal(f.actor.snapshot().locked, true);
  f.storage.failWrite = false; await f.actor.unlock(); await f.actor.change(false, () => true);
  assert.equal(f.actor.snapshot().enabled, false);
});

test('a background transition during an already dispatched enable write preserves the policy and stays locked', async () => {
  const f = fixture(); await f.actor.load(); let release, started;
  const waiting = new Promise(resolve => { started = resolve; });
  f.storage.write = value => new Promise(resolve => { f.storage.value = value; release = resolve; started(); });
  const work = f.actor.change(true, () => true); await waiting; f.actor.visibility(false); release(); await work;
  assert.equal(f.actor.snapshot().enabled, true); assert.equal(f.actor.snapshot().locked, true);
  f.actor.visibility(true); assert.equal(f.actor.snapshot().locked, true);
});
