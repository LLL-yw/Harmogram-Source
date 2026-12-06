import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { MusicPlayer, musicTrack } from '../entry/src/main/ets/core/MusicPlayer.ts';
import { decodeMedia } from '../entry/src/main/ets/core/Models.ts';

const track = id => ({ id: `${id}`, title: `track ${id}`, artist: 'synthetic', path: `/test/${id}.m4a`, duration: 45000 });
class Backend {
  actions = []; observer; current; ready = true; background = false; gate; fail = false; snapshots = [];
  controls(value) { this.commands = value; }
  async load(value, observer) { this.actions.push(`load:${value.id}`); this.current = value; this.observer = observer; await this.gate;
    if (this.fail) throw new Error('private path'); observer({ state: 'paused', position: 0, duration: value.duration }); }
  async play() { this.actions.push('play'); this.background = true; this.emit('playing', 0); }
  async pause() { this.actions.push('pause'); this.background = false; this.emit('paused', 5000); }
  async seek(position) { this.actions.push(`seek:${position}`); this.emit('paused', position); }
  async release() { this.actions.push('release'); this.ready = false; this.background = false; }
  publish(state) { this.snapshots.push(state); }
  sessionReady() { return this.ready; }
  backgroundReady() { return this.background; }
  emit(state, position = 0) { this.observer?.({ state, position, duration: this.current.duration }); }
}
function fixture(t) { const backend = new Backend(), player = new MusicPlayer(backend); t.after(() => player.close()); return { backend, player }; }
test('audio decoding preserves title, performer, duration, caption and the actual downloaded file', () => {
  const value = decodeMedia({ '@type': 'messageAudio', audio: { title: 'Test music', performer: 'Original synthetic', duration: 45,
    file_name: 'test.m4a', audio: { id: 103, local: { path: '/test/103.m4a', is_downloading_completed: true } } }, caption: { text: 'caption' } });
  assert.equal(value.kind, 'audio'); assert.equal(value.caption, 'caption');
  assert.deepEqual(musicTrack(value), { id: '103', title: 'Test music', artist: 'Original synthetic', path: '/test/103.m4a', duration: 45000 });
  assert.equal(decodeMedia({ '@type': 'messageAudio', is_secret: true }), undefined);
  assert.throws(() => musicTrack({ ...value, file: { ...value.file, completed: false } }));
});
test('music playback retains ordered queue, de-duplicates tracks and exposes session capability', async t => {
  const { backend, player } = fixture(t); await player.select(track(2), [track(1), track(2), track(2), track(3)]);
  assert.deepEqual(player.snapshot().queue.map(value => value.id), ['1', '2', '3']); assert.equal(player.snapshot().index, 1);
  assert.equal(player.snapshot().state, 'playing'); assert.equal(player.snapshot().sessionReady, true); assert.equal(player.snapshot().backgroundReady, true);
  assert.deepEqual(backend.actions, ['load:2', 'play']);
});
test('music conversion preserves valid source-chat provenance for automatic window policy',()=>{
  const media={kind:'audio',file:{id:5,completed:true,path:'/test/audio.m4a'},duration:3,fileName:'demo',sourceChatId:-123};
  assert.equal(musicTrack(media).sourceChatId,-123);
  for(const id of [undefined,0,1.5,9007199254740992]) assert.equal(musicTrack({...media,sourceChatId:id}).sourceChatId,undefined);
});
test('music conversion carries real export permission and snapshot metadata remains isolated',t=>{
  const {backend,player}=fixture(t);const media={kind:'audio',file:{id:5,completed:true,path:'/test/audio.m4a'},duration:3,fileName:'demo',canSave:false};assert.equal(musicTrack(media).sourceCanSave,false);assert.equal(musicTrack({...media,canSave:'true'}).sourceCanSave,undefined);const metadata={private:true,title:'generic',artist:'app',confirmed:true,busy:false,error:''};backend.systemMetadata=()=>metadata;player.snapshot().systemMetadata.title='forged';assert.equal(player.snapshot().systemMetadata.title,'generic');
});
test('system playback commands invoke the same play, pause and seek operations', async t => {
  const { backend, player } = fixture(t); await player.select(track(1));
  backend.commands.pause(); await tick(); assert.equal(player.snapshot().state, 'paused'); assert.equal(player.snapshot().backgroundReady, false);
  backend.commands.seek(9000); await tick(); assert.ok(backend.actions.includes('seek:9000'));
  backend.commands.play(); await tick(); assert.equal(player.snapshot().state, 'playing');
});
test('seek clamps to real duration and ignores non-finite positions', async t => {
  const { backend, player } = fixture(t); await player.select(track(1)); await player.seek(90000); await player.seek(-20); await player.seek(NaN);
  assert.deepEqual(backend.actions.filter(value => value.startsWith('seek:')), ['seek:45000', 'seek:0']);
});
test('previous restarts after three seconds and otherwise selects the preceding track', async t => {
  const { backend, player } = fixture(t); await player.select(track(2), [track(1), track(2)]);
  backend.emit('playing', 7000); await player.previous(); assert.equal(player.snapshot().track.id, '2'); assert.ok(backend.actions.includes('seek:0'));
  await player.previous(); assert.equal(player.snapshot().track.id, '1');
});
test('completion advances once and the last track remains completed', async t => {
  const { backend, player } = fixture(t); await player.select(track(1), [track(1), track(2)]);
  const old = backend.observer; backend.emit('completed', 45000); old({ state: 'completed', position: 45000, duration: 45000 });
  await tick(); assert.equal(player.snapshot().track.id, '2');
  backend.emit('completed', 45000); await tick(); assert.equal(player.snapshot().state, 'completed'); assert.equal(backend.actions.filter(value => value === 'load:2').length, 1);
});
test('rapid track selection ignores late callbacks from the old player', async t => {
  const { backend, player } = fixture(t); await player.select(track(1), [track(1), track(2)]); const old = backend.observer;
  await player.next(); old({ state: 'error', position: 0, duration: 1 });
  assert.equal(player.snapshot().track.id, '2'); assert.equal(player.snapshot().state, 'playing'); assert.equal(player.snapshot().error, '');
});
test('stop during preparation waits for load, skips auto play, then releases resources', async t => {
  const { backend, player } = fixture(t); let ready; backend.gate = new Promise(resolve => { ready = resolve; });
  const loading = player.select(track(1)); await tick(); const stopping = player.stop(); ready(); await loading; await stopping;
  assert.equal(backend.actions.includes('play'), false); assert.equal(backend.actions.at(-1), 'release');
  assert.equal(player.snapshot().track, undefined); assert.equal(player.snapshot().backgroundReady, false);
});
test('playback errors do not expose file paths and a later selection can recover', async t => {
  const { backend, player } = fixture(t); backend.fail = true; await player.select(track(1));
  assert.equal(player.snapshot().state, 'error'); assert.doesNotMatch(player.snapshot().error, /private path/);
  backend.fail = false; await player.select(track(2)); assert.equal(player.snapshot().state, 'playing'); assert.equal(player.snapshot().error, '');
});
test('queue is bounded, snapshots are isolated and close prevents future playback', async t => {
  const { backend, player } = fixture(t); await player.select(track(1), Array.from({ length: 150 }, (_, i) => track(i + 1)));
  assert.equal(player.snapshot().queue.length, 100); const copy = player.snapshot(); copy.track.title = 'changed'; copy.queue[0].path = '/changed';
  assert.equal(player.snapshot().track.title, 'track 1'); await assert.rejects(player.select({ ...track(1), path: 'relative' }));
  await player.close(); const count = backend.actions.length; await player.play(); await player.select(track(2)); assert.equal(backend.actions.length, count);
});

test('timestamp selection prepares and seeks using the native position callback, without autoplay', async t => {
  const {backend,player}=fixture(t);await player.selectPausedAt(track(1),12000);
  assert.deepEqual(backend.actions,['load:1','seek:12000']);assert.equal(player.snapshot().state,'paused');assert.equal(player.snapshot().position,12000);
  await player.play();assert.equal(backend.actions.at(-1),'play');
});
test('invalid timestamps leave an existing playback queue untouched',async t=>{
  const {backend,player}=fixture(t);await player.select(track(2));const previous=player.snapshot(),actions=backend.actions.slice();
  for(const value of [-1,NaN,Infinity,1.5,45000,45001])await assert.rejects(player.selectPausedAt(track(1),value));
  assert.deepEqual(player.snapshot(),previous);assert.deepEqual(backend.actions,actions);
});
test('timestamp zero still requires valid actual duration and remains paused',async t=>{
  const {backend,player}=fixture(t);await player.selectPausedAt(track(1),0);assert.deepEqual(backend.actions,['load:1','seek:0']);assert.equal(player.snapshot().state,'paused');
});
test('a timestamp beyond the decoded duration releases the backend and never seeks or plays',async t=>{
  const {backend,player}=fixture(t);const original=backend.load.bind(backend);backend.load=async(value,notify)=>original(value,event=>notify({...event,duration:8000}));
  await player.selectPausedAt(track(1),12000);assert.deepEqual(backend.actions,['load:1','release']);assert.equal(player.snapshot().state,'error');assert.doesNotMatch(player.snapshot().error,/test\/1/);
});
test('a stale timed load cannot seek or autoplay after stop or a newer selection',async t=>{
  const {backend,player}=fixture(t);let ready;backend.gate=new Promise(resolve=>{ready=resolve});
  const loading=player.selectPausedAt(track(1),12000);await tick();const newer=player.select(track(2));ready();await loading;await newer;
  assert.deepEqual(backend.actions,['load:1','load:2','play']);assert.equal(player.snapshot().track.id,'2');
  let stoppedReady;backend.gate=new Promise(resolve=>{stoppedReady=resolve});const pending=player.selectPausedAt(track(1),12000);await tick();const stop=player.stop();stoppedReady();await pending;await stop;
  assert.equal(backend.actions.includes('seek:12000'),false);assert.equal(player.snapshot().track,undefined);
});
test('playback ownership changes on selection/stop but remains stable during pause and seek',async t=>{
  const {player}=fixture(t);await player.select(track(1));const first=player.snapshot().playbackId;assert.ok(first>0);await player.pause();await player.seek(1000);assert.equal(player.snapshot().playbackId,first);await player.select(track(1));const next=player.snapshot().playbackId;assert.notEqual(next,first);await player.stopOwned(first);assert.equal(player.snapshot().track.id,'1');await player.stopOwned(next);assert.equal(player.snapshot().track,undefined);assert.notEqual(player.snapshot().playbackId,next);
});
test('old detached cleanup cannot stop a newer selection of the exact same file',async t=>{
  const {backend,player}=fixture(t);let ready;backend.gate=new Promise(resolve=>ready=resolve);const old=player.selectPausedAt(track(1),12000),oldId=player.snapshot().playbackId;await tick();const current=player.selectPausedAt(track(1),15000),currentId=player.snapshot().playbackId;assert.notEqual(oldId,currentId);ready();await old;await player.stopOwned(oldId);await current;assert.equal(player.snapshot().track.id,'1');assert.equal(player.snapshot().playbackId,currentId);assert.equal(player.snapshot().position,15000);assert.equal(backend.actions.includes('release'),false);for(const id of [undefined,NaN,0,-1,1.5])await player.stopOwned(id);assert.equal(player.snapshot().track.id,'1');
});
