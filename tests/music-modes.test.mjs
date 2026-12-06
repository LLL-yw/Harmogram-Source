import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { MusicPlayer, systemMusicMode, musicModeFromSystem } from '../entry/src/main/ets/core/MusicPlayer.ts';
const track = id => ({ id: `${id}`, title: `Track ${id}`, artist: 'Synthetic', path: `/test/${id}.m4a`, duration: 45000 });
class Backend {
  actions = []; observer; current; gate; snapshots = [];
  controls(value) { this.commands = value; }
  async load(value, observer) { this.actions.push(`load:${value.id}`); this.current = value; this.observer = observer;
    await this.gate; observer({ state: 'paused', position: 0, duration: value.duration }); }
  async play() { this.actions.push('play'); this.emit('playing'); }
  async pause() { this.actions.push('pause'); this.emit('paused'); }
  async seek(position) { this.actions.push(`seek:${position}`); this.emit('paused', position); }
  async release() { this.actions.push('release'); }
  publish(value) { this.snapshots.push(value); }
  sessionReady() { return true; } backgroundReady() { return false; }
  emit(state, position = 0) { this.observer?.({ state, position, duration: 45000 }); }
}
function fixture(t, random = () => 0) {
  const backend = new Backend(), player = new MusicPlayer(backend, random); t.after(() => player.close()); return { backend, player };
}
test('music modes round-trip the actual AVSession enum and reject unsupported values', () => {
  ['sequence', 'single', 'list', 'shuffle'].forEach((mode, index) => {
    assert.equal(systemMusicMode(mode), index); assert.equal(musicModeFromSystem(index), mode);
  });
  for (const value of [NaN, Infinity, -1, 1.5, 4]) assert.equal(musicModeFromSystem(value), undefined);
  assert.throws(() => systemMusicMode('custom'));
});
test('mode changes publish immediately without reloading or changing playback position', async t => {
  const { backend, player } = fixture(t); await player.select(track(1)); backend.emit('playing', 15000);
  const count = backend.actions.length; player.setMode('list');
  assert.equal(backend.actions.length, count); assert.equal(player.snapshot().position, 15000);
  assert.equal(backend.snapshots.at(-1).mode, 'list'); player.setMode('invalid'); assert.equal(player.snapshot().mode, 'list');
  assert.equal(player.snapshot().canNext, true);
});
test('single repeat restarts exactly once despite duplicate completion callbacks', async t => {
  const { backend, player } = fixture(t); player.setMode('single'); await player.select(track(1), [track(1), track(2)]);
  const old = backend.observer; old({ state: 'completed', position: 45000, duration: 45000 }); old({ state: 'completed', position: 45000, duration: 45000 });
  await tick(); assert.equal(player.snapshot().track.id, '1'); assert.equal(player.snapshot().state, 'playing');
  assert.equal(backend.actions.filter(value => value === 'load:1').length, 2);
});
test('list repeat wraps on automatic completion and manual previous/next', async t => {
  const { backend, player } = fixture(t); player.setMode('list'); await player.select(track(2), [track(1), track(2)]);
  backend.emit('completed', 45000); await tick(); assert.equal(player.snapshot().track.id, '1');
  await player.previous(); assert.equal(player.snapshot().track.id, '2'); await player.next(); assert.equal(player.snapshot().track.id, '1');
});
test('manual next in single repeat still changes tracks and sequential boundaries remain bounded', async t => {
  const { player } = fixture(t); player.setMode('single'); await player.select(track(1), [track(1), track(2)]);
  await player.next(); assert.equal(player.snapshot().track.id, '2'); player.setMode('sequence');
  assert.equal(player.snapshot().canNext, false); await player.next(); assert.equal(player.snapshot().track.id, '2');
  await player.previous(); assert.equal(player.snapshot().track.id, '1'); await player.previous(); assert.equal(player.snapshot().track.id, '1');
});
test('shuffle exhausts a cycle without repeats and avoids repeating at cycle boundaries', async t => {
  const { player } = fixture(t); player.setMode('shuffle'); await player.select(track(1), [track(1), track(2), track(3), track(4)]);
  const ids = [player.snapshot().track.id]; for (let i = 0; i < 3; i++) { await player.next(); ids.push(player.snapshot().track.id); }
  assert.equal(new Set(ids).size, 4); const last = player.snapshot().track.id; await player.next(); assert.notEqual(player.snapshot().track.id, last);
});
test('shuffle previous follows actual history and next redoes the forward history', async t => {
  const { player, backend } = fixture(t, () => 0.99); player.setMode('shuffle'); await player.select(track(1), [track(1), track(2), track(3)]);
  await player.next(); assert.equal(player.snapshot().track.id, '3'); await player.next(); assert.equal(player.snapshot().track.id, '2');
  await player.previous(); assert.equal(player.snapshot().track.id, '3'); await player.next(); assert.equal(player.snapshot().track.id, '2');
  backend.emit('playing', 5000); await player.previous(); assert.equal(player.snapshot().track.id, '2'); assert.equal(backend.actions.at(-1), 'seek:0');
});
test('shuffle tolerates a one-song queue and non-finite or out-of-range random sources', async t => {
  const { player } = fixture(t, () => Infinity); player.setMode('shuffle'); await player.select(track(1)); await player.next();
  assert.equal(player.snapshot().track.id, '1'); await player.select(track(1), [track(1), track(2)]); await player.next(); assert.equal(player.snapshot().track.id, '2');
});
test('system loop commands share the same mode state and invalid modes are ignored', async t => {
  const { backend, player } = fixture(t); await player.select(track(1)); backend.commands.setMode('shuffle');
  assert.equal(player.snapshot().mode, 'shuffle'); assert.equal(backend.snapshots.at(-1).mode, 'shuffle');
  backend.commands.setMode('custom'); assert.equal(player.snapshot().mode, 'shuffle');
});
test('legacy system loop cycles independently of exact target mode commands', async t => {
  const { player, backend } = fixture(t); await player.select(track(1)); backend.emit('paused', 9000);
  for (const mode of ['single', 'list', 'shuffle', 'sequence']) {
    backend.commands.cycleMode(); assert.equal(player.snapshot().mode, mode); assert.equal(player.snapshot().position, 9000);
    assert.equal(player.snapshot().state, 'paused');
  }
  backend.commands.setMode('list'); assert.equal(player.snapshot().mode, 'list');
});
test('queue reorder preserves current identity, clock and player without loading another file', async t => {
  const { backend, player } = fixture(t); await player.select(track(2), [track(1), track(2), track(3)]); backend.emit('playing', 12000);
  const before = backend.actions.length; player.move('2', -1);
  assert.deepEqual(player.snapshot().queue.map(value => value.id), ['2', '1', '3']); assert.equal(player.snapshot().index, 0);
  assert.equal(player.snapshot().position, 12000); assert.equal(backend.actions.length, before); player.move('3', 99); player.move('missing', 1);
  assert.equal(backend.actions.length, before);
});
test('removing another queued track preserves playback, but removing the current paused song stays paused', async t => {
  const { backend, player } = fixture(t); await player.select(track(2), [track(1), track(2), track(3)]); backend.emit('paused', 10000);
  const before = backend.actions.length; await player.remove('1'); assert.equal(backend.actions.length, before); assert.equal(player.snapshot().position, 10000);
  await player.remove('2'); assert.equal(player.snapshot().track.id, '3'); assert.equal(player.snapshot().state, 'paused');
  assert.equal(backend.actions.filter(value => value === 'play').length, 1);
});
test('removing the playing track continues its successor and the last removal releases all resources', async t => {
  const { backend, player } = fixture(t); await player.select(track(1), [track(1), track(2)]); await player.remove('1');
  assert.equal(player.snapshot().track.id, '2'); assert.equal(player.snapshot().state, 'playing');
  await player.remove('2'); assert.equal(player.snapshot().queue.length, 0); assert.equal(player.snapshot().state, 'idle'); assert.equal(backend.actions.at(-1), 'release');
});
test('removing the loading song discards its stale observer and prepares the successor once', async t => {
  const { backend, player } = fixture(t); let ready; backend.gate = new Promise(resolve => { ready = resolve; });
  const loading = player.select(track(1), [track(1), track(2)]); await tick(); const old = backend.observer;
  const removed = player.remove('1'); ready(); await loading; await removed; old({ state: 'completed', position: 45000, duration: 45000 });
  assert.equal(player.snapshot().track.id, '2'); assert.equal(backend.actions.filter(value => value === 'play').length, 1);
});
test('queue mutations reset shuffle history without reviving removed tracks, and close freezes mode', async t => {
  const { player } = fixture(t); player.setMode('shuffle'); await player.select(track(1), [track(1), track(2), track(3)]);
  await player.next(); await player.remove('1'); await player.previous(); assert.equal(player.snapshot().track.id, '2');
  for (let i = 0; i < 8; i++) { await player.next(); assert.notEqual(player.snapshot().track.id, '1'); }
  await player.close(); player.setMode('list'); assert.equal(player.snapshot().mode, 'shuffle'); assert.equal(player.snapshot().canNext, false);
});
