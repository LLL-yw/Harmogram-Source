import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { PlaybackRateAck, playbackRates, playbackRateEnum, playbackRateFromEnum } from '../entry/src/main/ets/core/PlaybackRates.ts';
import { MusicPlayer } from '../entry/src/main/ets/core/MusicPlayer.ts';
const track=(id,voice=true)=>({id:`${id}`,kind:voice?'voice':undefined,title:'synthetic',artist:'synthetic',path:`/sandbox/${id}`,duration:45000});
class Backend {
  actions=[]; known=true; rate=1; gate; loadGate; fail=false;
  controls(value){this.commands=value} speeds(){return this.known?[1,1.5,2]:[]} speedKnown(){return this.known}
  async load(track,notify){this.actions.push(`load:${track.id}`);this.notify=notify;this.known=true;this.rate=1;await this.loadGate;this.emit('paused')}
  emit(state){this.state=state;this.notify?.({state,position:5000,duration:45000})}
  async setSpeed(rate){this.actions.push(`speed:${rate}`);await this.gate;if(this.fail){this.known=false;this.emit('paused');throw new Error('private native data')}this.rate=rate;return rate}
  async play(){this.actions.push('play');this.emit('playing')} async pause(){this.actions.push('pause');this.emit('paused')}
  async seek(){} async release(){this.actions.push('release')} publish(){} sessionReady(){return true} backgroundReady(){return false}
}
function fixture(t){const backend=new Backend(),player=new MusicPlayer(backend);t.after(()=>player.close());return {backend,player}}
test('native rate enumerators are explicitly mapped and older capability does not offer 1.5x',()=>{
  assert.deepEqual(playbackRates(false),[1,2]);assert.deepEqual(playbackRates(true),[1,1.5,2]);
  for(const [rate,value] of [[1,1],[1.5,6],[2,4]]){assert.equal(playbackRateEnum(rate),value);assert.equal(playbackRateFromEnum(value),rate)}
  for(const value of [undefined,'2',NaN,Infinity,0,0.5,1.25,4,6])assert.equal(playbackRateEnum(value),undefined);
  for(const value of [-1,0,2,3,5,7,'6',NaN])assert.equal(playbackRateFromEnum(value),undefined);
});
test('native rate acknowledgement waits for the exact speedDone, not a void return or mismatched event',async()=>{
  const ack=new PlaybackRateAck();let applied,settled=false;const result=ack.request(1.5,value=>{applied=value}).then(rate=>{settled=true;return rate});
  await tick();assert.equal(applied,6);assert.equal(settled,false);assert.equal(ack.confirm(4),false);assert.equal(settled,false);
  assert.equal(ack.confirm(6),true);assert.equal(await result,1.5);assert.equal(ack.confirm(6),false);ack.cancel();
});
test('rate acknowledgement timeout retires the native instance and ignores all late callbacks',async()=>{
  const ack=new PlaybackRateAck();await assert.rejects(ack.request(2,()=>{},5),/倍速未确认/);assert.equal(ack.usable(),false);assert.equal(ack.confirm(4),false);
  let applied=false;await assert.rejects(ack.request(2,()=>{applied=true}));assert.equal(applied,false);
});
test('native cancellation and synchronous failure retire requests without hanging or exposing internals',async()=>{
  const old=new PlaybackRateAck(),pending=old.request(2,()=>{});old.cancel();await assert.rejects(pending,/倍速未确认/);assert.equal(old.confirm(4),false);
  const current=new PlaybackRateAck(),next=current.request(1.5,()=>{});assert.equal(current.confirm(6),true);assert.equal(await next,1.5);
  const failing=new PlaybackRateAck();await assert.rejects(failing.request(2,()=>{throw new Error('/secret/file')}),error=>!/secret/.test(error.message));assert.equal(failing.usable(),false);current.cancel();
});
test('a pending native request cannot be overwritten by another request',async()=>{
  const ack=new PlaybackRateAck(),pending=ack.request(2,()=>{});await assert.rejects(ack.request(1.5,()=>{}));assert.equal(ack.confirm(4),true);assert.equal(await pending,2);ack.cancel();
});
test('paused voice rate updates only after native confirmation and does not autoplay',async t=>{
  const {backend,player}=fixture(t);await player.selectPausedAt(track(1),1000);let ready;backend.gate=new Promise(resolve=>ready=resolve);
  const changing=player.setSpeed(1.5);await tick();assert.equal(player.snapshot().speed,1);assert.equal(player.snapshot().speedBusy,true);assert.equal(player.snapshot().state,'paused');
  ready();await changing;assert.equal(player.snapshot().speed,1.5);assert.equal(player.snapshot().speedBusy,false);assert.equal(player.snapshot().state,'paused');assert.equal(backend.actions.includes('play'),false);
});
test('voice preference is applied before autoplay across selection and stop, independently of music',async t=>{
  const {backend,player}=fixture(t);await player.select(track(1));await player.setSpeed(2);await player.select(track(2,false));assert.equal(player.snapshot().speed,1);
  await player.setSpeed(1.5);await player.select(track(3));assert.deepEqual(backend.actions.slice(-3),['load:3','speed:2','play']);assert.equal(player.snapshot().speed,2);
  await player.stop();await player.select(track(4,false));assert.deepEqual(backend.actions.slice(-3),['load:4','speed:1.5','play']);assert.equal(player.snapshot().speed,1.5);
});
test('unsupported, nonnumeric and redundant rates cannot modify native playback or a remembered preference',async t=>{
  const {backend,player}=fixture(t);await player.select(track(1));const actions=backend.actions.slice();
  for(const value of [1,'2',0,NaN,Infinity,0.5,1.25,6])await player.setSpeed(value);assert.deepEqual(backend.actions,actions);assert.equal(player.snapshot().speed,1);
  const rates=player.snapshot().speeds;rates.length=0;assert.deepEqual(player.snapshot().speeds,[1,1.5,2]);
});
test('system speed commands and rapid changes use the same serial native queue',async t=>{
  const {backend,player}=fixture(t);await player.select(track(1));let ready;backend.gate=new Promise(resolve=>ready=resolve);
  backend.commands.setSpeed(1.5);await tick();const second=player.setSpeed(2);await tick();assert.deepEqual(backend.actions.slice(-1),['speed:1.5']);assert.equal(player.snapshot().speedBusy,true);
  ready();await second;assert.deepEqual(backend.actions.slice(-2),['speed:1.5','speed:2']);assert.equal(player.snapshot().speed,2);assert.equal(player.snapshot().speedBusy,false);
});
test('a late rate confirmation cannot alter a newer track or its own preference',async t=>{
  const {backend,player}=fixture(t);await player.select(track(1));let ready;backend.gate=new Promise(resolve=>ready=resolve);const changing=player.setSpeed(2);await tick();
  const newer=player.select(track(2,false));ready();await changing;await newer;assert.equal(player.snapshot().speed,1);assert.equal(player.snapshot().speedBusy,false);assert.equal(player.snapshot().track.id,'2');
  await player.select(track(3));assert.equal(player.snapshot().speed,1);
});
test('stopping during a rate request leaves no track, busy flag or late autoplay',async t=>{
  const {backend,player}=fixture(t);await player.select(track(1));let ready;backend.gate=new Promise(resolve=>ready=resolve);const changing=player.setSpeed(2);await tick();const stop=player.stop();ready();await changing;await stop;
  assert.equal(player.snapshot().track,undefined);assert.equal(player.snapshot().speedBusy,false);assert.equal(backend.actions.at(-1),'release');assert.equal(player.snapshot().speed,1);
});
test('uncertain native rate retains the file and last confirmed value, pauses and requires reopen',async t=>{
  const {backend,player}=fixture(t);await player.select(track(1));await player.setSpeed(1.5);backend.fail=true;await player.setSpeed(2);
  const value=player.snapshot();assert.equal(value.state,'paused');assert.equal(value.speed,1.5);assert.equal(value.speedConfirmed,false);assert.equal(value.error,'');assert.match(value.speedError,/倍速未确认/);assert.doesNotMatch(value.speedError,/private/);assert.equal(value.track.id,'1');assert.deepEqual(value.speeds,[]);
  const before=backend.actions.length;await player.play();assert.equal(backend.actions.length,before);backend.fail=false;await player.select(track(1));assert.equal(player.snapshot().speed,1.5);assert.equal(player.snapshot().state,'playing');assert.equal(player.snapshot().speedError,'');
});
test('an unconfirmed restored rate never autoplays and cannot become a file failure',async t=>{
  const {backend,player}=fixture(t);await player.select(track(1));await player.setSpeed(2);backend.fail=true;const before=backend.actions.length;await player.select(track(2));
  assert.deepEqual(backend.actions.slice(before),['load:2','speed:2']);assert.equal(player.snapshot().state,'paused');assert.equal(player.snapshot().error,'');assert.equal(player.snapshot().speedConfirmed,false);
});
test('preparation canceled by a newer selection never applies an old voice rate',async t=>{
  const {backend,player}=fixture(t);await player.select(track(1));await player.setSpeed(2);let ready;backend.loadGate=new Promise(resolve=>ready=resolve);
  const pending=player.select(track(2));await tick();const newer=player.select(track(3,false));const before=backend.actions.length;ready();await pending;await newer;
  assert.deepEqual(backend.actions.slice(before),['load:3','play']);assert.equal(player.snapshot().speed,1);
});
