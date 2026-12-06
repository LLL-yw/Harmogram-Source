import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { VoiceRecording, VOICE_RECORDING_LIMIT, VOICE_RECORDING_SHORT_LIMIT } from '../entry/src/main/ets/core/VoiceRecording.ts';
import { encodeVoiceWaveform, decodeVoiceWaveform } from '../entry/src/main/ets/core/VoiceWaveform.ts';
import { validateAttachment, attachmentContent } from '../entry/src/main/ets/core/OutgoingAttachment.ts';
const file=()=>({id:'record-1',kind:'voice',path:'/managed/1-1-voice.m4a',fileName:'voice.m4a',size:12000,width:0,height:0,duration:2,mimeType:'audio/mp4; codecs=mp4a.40.2'});
function fixture(t){let clock=1000;const released=[],actions=[];const backend={gate:undefined,finishGate:undefined,fail:false,value:file(),async start(level,interrupted,completed,limitMs){actions.push('start');this.level=level;this.interrupted=interrupted;this.completed=completed;this.limitMs=limitMs;await this.gate;if(this.fail)throw new Error('/private/mic')},async finish(){actions.push('finish');await this.finishGate;return this.value},async cancel(){actions.push('cancel')}};const recording=new VoiceRecording(backend,{async release(value){released.push(value.id)}},()=>clock);t.after(()=>recording.close());return {recording,backend,actions,released,advance(ms){clock+=ms}}}
test('waveform encoder matches an independently hand-packed eight-sample vector',()=>{
  assert.equal(encodeVoiceWaveform([0,6,0,0,0,0,0,0]),'IAIAAAA=');assert.deepEqual(decodeVoiceWaveform('IAIAAAA='),[0,6,0,0,0,0,0,0]);
  const source=Array.from({length:80},(_,i)=>(i*7)%32);assert.deepEqual(decodeVoiceWaveform(encodeVoiceWaveform(source)),source);
  for(const values of [[],[1],Array(408).fill(1),Array(8).fill(32),Array(8).fill(-1),Array(8).fill(NaN)])assert.equal(encodeVoiceWaveform(values),'');
});
test('voice attachment emits the pinned typed inputVoiceNote and rejects invalid formats and waveforms',()=>{
  const value=file();validateAttachment(value);const content=attachmentContent({...value,waveform:'IAIAAAA='},'caption',[]);assert.equal(content['@type'],'inputMessageVoiceNote');assert.deepEqual(content.voice_note,{'@type':'inputVoiceNote',voice_note:{'@type':'inputFileLocal',path:value.path},duration:2,waveform:'IAIAAAA='});assert.equal(content.self_destruct_type,null);
  for(const patch of [{duration:0},{duration:1.5},{duration:601},{mimeType:'audio/ogg'},{size:8*1024*1024+1},{waveform:'AB=='},{waveform:123},{waveform:'garbage!'}])assert.throws(()=>validateAttachment({...value,...patch}));
});
test('recording starts its clock only after native preparation, and real levels are bounded and isolated',async t=>{
  const s=fixture(t);let ready;s.backend.gate=new Promise(resolve=>ready=resolve);const starting=s.recording.start();await tick();s.advance(20000);s.recording.tick();assert.equal(s.recording.snapshot().state,'preparing');assert.equal(s.recording.snapshot().elapsed,0);ready();await starting;s.advance(1500);s.recording.tick();assert.equal(s.recording.snapshot().elapsed,1500);
  for(const value of [NaN,-1,2,'1'])s.backend.level(value);assert.equal(s.recording.snapshot().levels.length,0);for(let i=0;i<400;i++)s.backend.level(0.5);assert.equal(s.recording.snapshot().levels.length,320);s.recording.snapshot().levels[0]=0;assert.equal(s.recording.snapshot().levels[0],16);
});
test('explicit finish creates a voice draft with genuine sampled waveform and single ownership transfer',async t=>{
  const s=fixture(t);await s.recording.start();for(const value of [0,0.2,0.4,0.6,0.8,1,0.5,0])s.backend.level(value);s.advance(2000);await s.recording.finish();assert.equal(s.recording.snapshot().state,'ready');assert.deepEqual(decodeVoiceWaveform(s.recording.snapshot().file.waveform),[0,6,12,19,25,31,16,0]);s.recording.snapshot().file.path='/changed';const selected=s.recording.take();assert.equal(selected.path,file().path);assert.equal(s.recording.take(),undefined);await s.recording.close();assert.deepEqual(s.released,[]);
});
test('a permission failure is recoverable and cannot expose native paths or create a draft',async t=>{
  const s=fixture(t);s.backend.fail=true;await s.recording.start();assert.equal(s.recording.snapshot().state,'error');assert.match(s.recording.snapshot().error,/麦克风权限/);assert.doesNotMatch(s.recording.snapshot().error,/private/);assert.equal(s.recording.take(),undefined);assert.ok(s.actions.includes('cancel'));s.backend.fail=false;await s.recording.start();assert.equal(s.recording.snapshot().state,'recording');
});
test('cancel during a permission prompt cleans a late native start and never changes the new scope',async t=>{
  const s=fixture(t);let ready,invalidated=false;s.backend.invalidate=()=>{invalidated=true};s.backend.gate=new Promise(resolve=>ready=resolve);const starting=s.recording.start();await tick();const cancel=s.recording.cancel();assert.equal(invalidated,true);ready();await starting;await cancel;assert.equal(s.recording.snapshot().state,'idle');assert.deepEqual(s.released,[]);assert.ok(s.actions.includes('cancel'));s.backend.gate=undefined;await s.recording.start();assert.equal(s.recording.snapshot().state,'recording');
});
test('cancelling a pending finish releases its late file and never revives the recording panel',async t=>{
  const s=fixture(t);await s.recording.start();s.advance(2000);let ready;s.backend.finishGate=new Promise(resolve=>ready=resolve);const finishing=s.recording.finish();await tick();const cancel=s.recording.cancel();ready();await finishing;await cancel;assert.equal(s.recording.snapshot().state,'idle');assert.equal(s.recording.take(),undefined);assert.deepEqual(s.released,['record-1']);
});
test('a completed draft is released on cancel, and closing suppresses late notifications',async t=>{
  const s=fixture(t);await s.recording.start();s.advance(2000);await s.recording.finish();await s.recording.cancel();assert.deepEqual(s.released,['record-1']);let notified=0;s.recording.subscribe(()=>notified++);await s.recording.close();const count=notified;await s.recording.start();s.backend.level(1);s.recording.tick();assert.equal(notified,count);assert.equal(s.recording.snapshot().state,'idle');
});
test('subsecond recordings are cancelled and cannot be submitted as empty or zero-second voices',async t=>{
  const s=fixture(t);await s.recording.start();s.advance(999);await s.recording.finish();assert.equal(s.recording.snapshot().state,'error');assert.match(s.recording.snapshot().error,/至少一秒/);assert.equal(s.actions.includes('finish'),false);assert.equal(s.recording.take(),undefined);
});
test('the one-minute foreground limit finishes exactly once despite repeated ticks and button taps',async t=>{
  const s=fixture(t);await s.recording.start();s.advance(VOICE_RECORDING_LIMIT+1000);s.recording.tick();s.recording.tick();await s.recording.finish();await tick();assert.equal(s.recording.snapshot().state,'ready');assert.equal(s.recording.snapshot().elapsed,VOICE_RECORDING_LIMIT);assert.equal(s.actions.filter(x=>x==='finish').length,1);assert.equal(s.recording.snapshot().file.waveform,'');
});
test('an interruption cancels the current capture while old callbacks cannot cancel a subsequent recording',async t=>{
  const s=fixture(t);await s.recording.start();const old=s.backend.interrupted;s.backend.interrupted();await tick();assert.equal(s.recording.snapshot().state,'error');assert.match(s.recording.snapshot().error,/中断/);await s.recording.start();old();assert.equal(s.recording.snapshot().state,'recording');
});
test('native finish failure and malformed output cannot leave a usable recording or retained unowned file',async t=>{
  const s=fixture(t);await s.recording.start();s.advance(2000);s.backend.value={...file(),kind:'document'};await s.recording.finish();assert.equal(s.recording.snapshot().state,'error');assert.equal(s.recording.take(),undefined);assert.deepEqual(s.released,['record-1']);assert.match(s.recording.snapshot().error,/保存失败/);
});
test('an explicit sample prepares a clearly synthetic ready draft without touching the microphone backend',async t=>{
  const s=fixture(t);await s.recording.prepareSample(async()=>({...file(),duration:45}));assert.equal(s.recording.snapshot().state,'ready');assert.equal(s.recording.snapshot().source,'synthetic');assert.equal(s.recording.snapshot().elapsed,45000);assert.deepEqual(s.actions,[]);s.advance(90000);s.recording.tick();assert.equal(s.recording.snapshot().state,'ready');const chosen=s.recording.take();assert.equal(chosen.kind,'voice');assert.equal(s.recording.snapshot().source,'');assert.equal(s.recording.snapshot().elapsed,0);await s.recording.close();assert.deepEqual(s.released,[]);
});
test('cancelling or closing a pending sample releases its late managed file without reviving the panel',async t=>{
  const s=fixture(t);let ready;const preparing=s.recording.prepareSample(()=>new Promise(resolve=>ready=resolve));await tick();const cancel=s.recording.cancel();ready(file());await preparing;await cancel;assert.equal(s.recording.snapshot().state,'idle');assert.deepEqual(s.released,['record-1']);assert.equal(s.actions.includes('start'),false);
  let later;const pending=s.recording.prepareSample(()=>new Promise(resolve=>later=resolve));await tick();const closing=s.recording.close();later({...file(),id:'record-2'});await pending;await closing;assert.deepEqual(s.released,['record-1','record-2']);
});
test('preparing a sample serializes ownership and cannot accidentally start microphone capture',async t=>{
  const s=fixture(t);let ready,calls=0;const preparing=s.recording.prepareSample(()=>{calls++;return new Promise(resolve=>ready=resolve)});await tick();await s.recording.start();await s.recording.prepareSample(async()=>{calls++;return file()});assert.equal(calls,1);assert.equal(s.actions.includes('start'),false);ready(file());await preparing;await s.recording.cancel();assert.deepEqual(s.released,['record-1']);assert.equal(s.recording.snapshot().source,'');
});
test('invalid or failed sample preparation exposes no native details and safely permits a later real recording',async t=>{
  const s=fixture(t);await s.recording.prepareSample(async()=>{throw new Error('/private/sample')});assert.equal(s.recording.snapshot().state,'error');assert.doesNotMatch(s.recording.snapshot().error,/private/);await s.recording.prepareSample(async()=>({...file(),kind:'document'}));assert.deepEqual(s.released,['record-1']);await s.recording.start();assert.equal(s.recording.snapshot().source,'microphone');assert.equal(s.recording.snapshot().state,'recording');
});
test('the explicit two-second option reaches the native backend and auto-finishes once without a UI button',async t=>{
  const s=fixture(t);await s.recording.start(VOICE_RECORDING_SHORT_LIMIT);assert.equal(s.backend.limitMs,2000);assert.equal(s.recording.snapshot().limitMs,2000);
  s.advance(2300);s.recording.tick();s.recording.tick();await s.recording.finish();await tick();assert.equal(s.recording.snapshot().state,'ready');assert.equal(s.recording.snapshot().elapsed,2000);assert.equal(s.actions.filter(x=>x==='finish').length,1);assert.equal(s.recording.snapshot().source,'microphone');assert.equal(s.recording.take().kind,'voice');assert.equal(s.recording.snapshot().limitMs,VOICE_RECORDING_LIMIT);
});
test('native duration completion finishes a short recording even when UI ticks are delayed',async t=>{
  const s=fixture(t);await s.recording.start(2000);s.advance(2000);s.backend.completed();s.backend.completed();await tick();assert.equal(s.recording.snapshot().state,'ready');assert.equal(s.recording.snapshot().elapsed,2000);assert.equal(s.actions.filter(x=>x==='finish').length,1);
});
test('native duration completion before the start promise settles is not lost or deadlocked',async t=>{
  const s=fixture(t);let ready;s.backend.gate=new Promise(resolve=>ready=resolve);const work=s.recording.start(2000);await tick();s.backend.completed(2000);ready();await work;await tick();assert.equal(s.recording.snapshot().state,'ready');assert.equal(s.recording.snapshot().elapsed,2000);assert.equal(s.actions.filter(x=>x==='finish').length,1);
});
test('late native completion from a cancelled short recording cannot finish a new ordinary recording',async t=>{
  const s=fixture(t);await s.recording.start(2000);const old=s.backend.completed;await s.recording.cancel();await s.recording.start();assert.equal(s.backend.limitMs,60000);old();await tick();assert.equal(s.recording.snapshot().state,'recording');assert.equal(s.actions.filter(x=>x==='finish').length,0);
});
test('unsupported limits fail before microphone preparation rather than silently using a larger native cap',async t=>{
  const s=fixture(t);for(const value of [0,1,1000,1999,3000,65000,NaN,Infinity,'2000'])await assert.rejects(s.recording.start(value));assert.deepEqual(s.actions,[]);assert.equal(s.recording.snapshot().state,'idle');assert.equal(s.recording.snapshot().source,'');
});
test('cancellation during a short native finish releases its late file and cannot expose a ready draft',async t=>{
  const s=fixture(t);await s.recording.start(2000);s.advance(2000);let ready;s.backend.finishGate=new Promise(resolve=>ready=resolve);s.backend.completed();await tick();const cancelling=s.recording.cancel();ready();await cancelling;assert.equal(s.recording.snapshot().state,'idle');assert.equal(s.recording.snapshot().limitMs,VOICE_RECORDING_LIMIT);assert.deepEqual(s.released,['record-1']);
});
test('an unexpectedly early native stop cannot manufacture the requested two-second elapsed time',async t=>{
  const s=fixture(t);await s.recording.start(2000);s.advance(400);s.backend.completed(2000);await tick();assert.equal(s.recording.snapshot().state,'error');assert.equal(s.actions.includes('finish'),false);assert.equal(s.recording.snapshot().elapsed,0);assert.match(s.recording.snapshot().error,/至少一秒/);
});
test('unknown or invalid completion timing during start fails closed instead of inventing a completed duration',async t=>{
  for(const elapsed of [undefined,NaN,-1,Infinity]){const s=fixture(t);let ready;s.backend.gate=new Promise(resolve=>ready=resolve);const work=s.recording.start(2000);await tick();s.backend.completed(elapsed);ready();await work;await tick();assert.equal(s.recording.snapshot().state,'error');assert.equal(s.actions.includes('finish'),false)}
});

