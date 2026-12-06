import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { notificationSoundReadPaths } from '../entry/src/main/ets/core/NotificationPcmWav.ts';
import { SessionHost } from '../entry/src/main/ets/core/SessionHost.ts';
import { MessageNotificationRecovery } from '../entry/src/main/ets/core/MessageNotificationRecovery.ts';

// Executes actual ETS ownership/read/release logic under fake fs and image services. No native decoder, file or PixelMap is used.
const compiled = ts.transpileModule(await readFile('entry/src/main/ets/platform/PrivatePhoto.ets', 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText.replace(/^import .*;\r?\n/gm, '').replace('export class ', 'class ');
const make = new Function('fs', 'image', 'notificationSoundReadPaths', compiled + '\nreturn NativePrivatePhoto;');
function fixture() {
  const root = '/app/profile/media', path = root + '/photo/once.jpg', bytes = new Uint8Array(128).fill(77), flags = { linked: false, closeFail: false, releaseFail: false, wrongSize: false, changed: false }, calls = [];
  let read = false, sourceBuffer;
  const stat = (kind, ino = 7) => ({ ino, size: 128, mtimeNs: 10, isFile: () => kind === 'file', isDirectory: () => kind === 'dir', isSymbolicLink: () => flags.linked });
  const fs = { OpenMode: { READ_ONLY: 1, NOFOLLOW: 4 },
    async lstat(value) { calls.push('lstat'); return stat(value === path ? 'file' : 'dir', flags.changed && read ? 8 : 7); },
    async open(value, mode) { calls.push('open'); assert.equal(value, path); assert.equal(mode, 5); return { fd: 9 }; }, async stat(fd) { assert.equal(fd, 9); return stat('file'); },
    async read(fd, buffer, options) { calls.push('read'); assert.equal(fd, 9); assert.equal(options.length, 128); new Uint8Array(buffer).set(bytes); read = true; return 128; },
    async close(file) { calls.push('close'); assert.equal(file.fd, 9); if (flags.closeFail) throw new Error('unknown fd close'); }
  };
  const pixels = { async release() { calls.push('release-pixels'); if (flags.releaseFail) throw new Error('uncertain bitmap release'); } };
  const image = { createImageSource(buffer) { sourceBuffer = buffer; calls.push('create-source'); assert.ok(new Uint8Array(buffer).every(value => value === 77));
    return { async getImageInfo() { return { size: { width: flags.wrongSize ? 99 : 10, height: 10 } }; }, async createPixelMap(options) { calls.push('decode'); assert.equal(options.editable, false); return pixels; }, async release() { calls.push('release-source'); } };
  } };
  const Port = make(fs, image, notificationSoundReadPaths), port = new Port(root), descriptor = { chatId: 4, messageId: 1, senderId: 2, fileId: 99, bytes: 128, width: 10, height: 10, seconds: 3, immediate: false };
  return { port, descriptor, path, flags, calls, pixels, buffer: () => sourceBuffer };
}

test('actual private photo reader validates and closes the file before decoding, clears input bytes and exposes a frame only for the active view', async () => {
  const f = fixture(); await f.port.prepare(f.path, f.descriptor);
  assert.equal(f.port.frame(), undefined); assert.ok(f.calls.indexOf('close') < f.calls.indexOf('create-source'));
  assert.ok(new Uint8Array(f.buffer()).every(value => value === 0));
  f.port.show(); assert.equal(f.port.frame(), f.pixels); f.port.hide(); assert.equal(f.port.frame(), undefined);
  await f.port.release(); assert.equal(f.port.frame(), undefined); assert.equal(f.calls.filter(call => call === 'release-pixels').length, 1);
});

test('cross-root, symlink, replaced file and wrong decoded dimensions never produce an exposed photo', async () => {
  const a = fixture(); await assert.rejects(a.port.prepare('/other/profile/once.jpg', a.descriptor)); assert.deepEqual(a.calls, []);
  const b = fixture(); b.flags.linked = true; await assert.rejects(b.port.prepare(b.path, b.descriptor)); assert.equal(b.calls.includes('open'), false);
  const c = fixture(); c.flags.changed = true; await assert.rejects(c.port.prepare(c.path, c.descriptor)); assert.equal(c.calls.includes('create-source'), false); await c.port.release();
  const d = fixture(); d.flags.wrongSize = true; await assert.rejects(d.port.prepare(d.path, d.descriptor)); assert.equal(d.port.frame(), undefined); await d.port.release(); assert.ok(new Uint8Array(d.buffer()).every(value => value === 0));
});

test('uncertain native file close is retained without retrying a potentially reused descriptor', async () => {
  const f = fixture(); f.flags.closeFail = true; await assert.rejects(f.port.prepare(f.path, f.descriptor));
  assert.equal(f.calls.includes('decode'), false); await assert.rejects(f.port.release()); await assert.rejects(f.port.release());
  assert.equal(f.calls.filter(call => call === 'close').length, 1); assert.equal(f.port.frame(), undefined);
});

test('failed PixelMap release hides the view and retains the same owned resource for an explicit cleanup retry', async () => {
  const f = fixture(); await f.port.prepare(f.path, f.descriptor); f.port.show(); f.flags.releaseFail = true;
  await assert.rejects(f.port.release()); assert.equal(f.port.frame(), undefined);
  f.flags.releaseFail = false; await f.port.release(); assert.equal(f.calls.filter(call => call === 'release-pixels').length, 2);
});

test('actual AppSession retains the old client when private-photo cleanup fails and closes it only after cleanup succeeds', async () => {
  const source = ts.transpileModule(await readFile('entry/src/main/ets/platform/AppSession.ets', 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText.replace(/^import .*;\r?\n/gm, '').replace('export class ', 'class ');
  class Empty { discardNotifications() {} }
  const App = new Function('SessionHost', 'ContentWindowPolicy', 'IncomingLinks', 'MessageNotificationRecovery', source + '\nreturn AppSession;')(SessionHost, Empty, Empty, MessageNotificationRecovery);
  let owned = true, fail = true, stopped = false;
  const service = { ephemeralPhotos: { hasResource() { return owned; }, async close() { if (fail) throw new Error('owned resource pending'); owned = false; } },
    savedNotificationSounds: { suspend() {} }, async start() {}, async stop() { assert.equal(owned, false); stopped = true; } };
  await App.host.connect(service); await assert.rejects(App.stop()); assert.equal(App.current, service); assert.equal(stopped, false);
  fail = false; await App.stop(); assert.equal(stopped, true); assert.equal(App.current, undefined);
});
