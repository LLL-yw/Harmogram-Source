import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { notificationSoundReadPaths } from '../entry/src/main/ets/core/NotificationPcmWav.ts';

// Runs actual ETS ownership code with fake AVPlayer/fs only. Does not open a device, codec or audio output.
const source = ts.transpileModule(await readFile('entry/src/main/ets/platform/PrivatePlayer.ets', 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText.replace(/^import .*;\r?\n/gm, '').replace('export class ', 'class ');
function fixture(kind = 'video') {
  const root = '/app/account/media', path = root + '/private/once.mp4', calls = [], handlers = new Map(), flags = { linked: false, replaced: false, releaseFail: false, closeFail: false }, events = [];
  const stat = (dir = false, inode = 8) => ({ ino: inode, size: 1000, mtimeNs: 10, isFile: () => !dir, isDirectory: () => dir, isSymbolicLink: () => flags.linked });
  const fs = { OpenMode: { READ_ONLY: 1, NOFOLLOW: 4 }, async lstat(p) { return stat(p !== path, flags.replaced ? 9 : 8); },
    async open(p, mode) { assert.equal(p, path); assert.equal(mode, 5); calls.push('open'); return { fd: 20 }; }, async stat(fd) { assert.equal(fd, 20); return stat(); },
    async close(file) { assert.equal(file.fd, 20); calls.push('close'); if (flags.closeFail) throw new Error('uncertain file close'); } };
  const emit = state => { player.state = state; handlers.get('stateChange')?.(state); };
  const player = { state: 'idle', duration: 8000, width: 480, height: 270, loop: true,
    on(type, callback) { handlers.set(type, callback); },
    set fdSrc(value) { assert.deepEqual(value, { fd: 20, offset: 0, length: 1000 }); calls.push('fdSrc'); queueMicrotask(() => emit('initialized')); },
    async prepare() { calls.push('prepare'); queueMicrotask(() => emit('prepared')); },
    setVolume(value) { calls.push(`volume:${value}`); }, async play() { calls.push('play'); emit('playing'); }, async pause() { calls.push('pause'); emit('paused'); },
    async release() { calls.push('release'); if (flags.releaseFail) throw new Error('uncertain player release'); emit('released'); } };
  const media = { async createAVPlayer() { calls.push('create'); return player; } }, audio = { StreamUsage: { STREAM_USAGE_MUSIC: 1 } };
  const Port = new Function('fs', 'media', 'audio', 'notificationSoundReadPaths', source + '\nreturn NativePrivatePlayer;')(fs, media, audio, notificationSoundReadPaths);
  const port = new Port(root, kind === 'voice' ? '' : 'secure-surface-1', () => events.push('ended'));
  const descriptor = { kind, chatId: 4, messageId: 1, senderId: 2, fileId: 99, bytes: 1000, width: kind === 'voice' ? 0 : 480, height: kind === 'voice' ? 0 : 270, duration: 8, seconds: 13, immediate: true };
  return { port, path, descriptor, flags, calls, handlers, player, events, emit };
}
test('private video owns one NOFOLLOW FD, configures a surface, stays silent until explicit play and releases player before FD', async () => {
  const f = fixture(); await f.port.prepare(f.path, f.descriptor);
  assert.equal(f.player.surfaceId, 'secure-surface-1'); assert.equal(f.player.loop, false); assert.equal(f.calls.includes('play'), false); assert.equal(f.calls.includes('close'), false);
  await f.port.show(); await assert.rejects(f.port.show()); f.port.hide(); await f.port.release();
  assert.ok(f.calls.indexOf('release') < f.calls.indexOf('close')); assert.equal(f.calls.filter(call => call === 'play').length, 1);
});
test('private voice does not assign a video surface or publish an OS media session and closes on any focus interruption', async () => {
  const f = fixture('voice'); await f.port.prepare(f.path, f.descriptor); await f.port.show();
  assert.equal(f.player.surfaceId, undefined); f.handlers.get('audioInterrupt')({ hintType: 'resume' }); assert.equal(f.events.length, 1);
  await assert.rejects(f.port.show()); await f.port.release(); assert.equal(f.calls.filter(call => call === 'play').length, 1);
  assert.doesNotMatch(source, /createAVSession|setAVMetadata|startBackgroundRunning|\.seek\(/);
});
test('completion or decode failure revokes playback and never accepts a subsequent play', async () => {
  const f = fixture(); await f.port.prepare(f.path, f.descriptor); await f.port.show(); f.emit('completed');
  assert.equal(f.events.length, 1); await assert.rejects(f.port.show()); await f.port.release();
  const g = fixture(); g.player.width = 481; await assert.rejects(g.port.prepare(g.path, g.descriptor)); await assert.rejects(g.port.show()); await g.port.release();
  assert.equal(g.calls.includes('play'), false);
});
test('cross-account, symlink and replaced-file paths fail before media is accepted and retained FDs are released explicitly', async () => {
  const a = fixture(); await assert.rejects(a.port.prepare('/other/once.mp4', a.descriptor)); assert.deepEqual(a.calls, []);
  const b = fixture(); b.flags.linked = true; await assert.rejects(b.port.prepare(b.path, b.descriptor)); assert.equal(b.calls.includes('open'), false);
  const c = fixture(); c.flags.replaced = true; await assert.rejects(c.port.prepare(c.path, c.descriptor)); assert.equal(c.calls.includes('create'), false); await c.port.release(); assert.equal(c.calls.at(-1), 'close');
});
test('uncertain player release retains the FD for an explicit retry and uncertain FD close is never repeated', async () => {
  const f = fixture(); await f.port.prepare(f.path, f.descriptor); f.flags.releaseFail = true;
  await assert.rejects(f.port.release()); assert.equal(f.calls.includes('close'), false);
  f.flags.releaseFail = false; f.flags.closeFail = true; await assert.rejects(f.port.release()); await assert.rejects(f.port.release());
  assert.equal(f.calls.filter(call => call === 'close').length, 1); assert.equal(f.calls.filter(call => call === 'release').length, 2);
});
test('leaving while the decoder is preparing rejects preparation and releases its player and FD without playing', async () => {
  const f = fixture(); let entered;
  const preparing = new Promise(resolve => { entered = resolve; }); f.player.prepare = async () => { entered(); };
  const work = f.port.prepare(f.path, f.descriptor); await preparing; f.port.hide(); await assert.rejects(work); await f.port.release();
  assert.equal(f.calls.includes('play'), false); assert.ok(f.calls.indexOf('release') < f.calls.indexOf('close'));
});
