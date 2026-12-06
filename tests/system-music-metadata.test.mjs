import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as turn } from 'node:timers/promises';
import { SystemMusicMetadata, musicNeedsPrivacy, systemMusicData } from '../entry/src/main/ets/core/SystemMusicMetadata.ts';
const track={id:'103',title:'Private title',artist:'Private artist',path:'/private/audio.m4a',duration:45000,sourceChatId:2,sourceCanSave:true};
const chat={id:2,kind:'group',hasProtectedContent:false};
const data=(hidden=false,title='Public title')=>systemMusicData({...track,title},hidden,45000);
function fixture(t){const calls=[],mode={writeGate:undefined,bad:false,throwRead:false};let remote;
  const publisher=new SystemMusicMetadata({async write(value){calls.push({...value});if(mode.writeGate&&calls.length===1)await mode.writeGate;remote={...value}},async read(){if(mode.throwRead)throw new Error('/private/key');return mode.bad?{...remote,title:'wrong'}:{...remote}}});t.after(()=>publisher.stop());return {publisher,calls,mode};}
test('system title policy requires known source, export permission and an explicitly unprotected chat',()=>{
  assert.equal(musicNeedsPrivacy(track,false,chat),false);
  for(const [value,manual,source] of [[track,true,chat],[{...track,sourceCanSave:false},false,chat],[{...track,sourceCanSave:undefined},false,chat],[{...track,sourceChatId:0},false,chat],[track,false,undefined],[track,false,{...chat,id:3}],[track,false,{...chat,hasProtectedContent:undefined}],[track,false,{...chat,kind:'secret'}]])assert.equal(musicNeedsPrivacy(value,manual,source),true);
});
test('redacted metadata exposes no private title, artist, path or asset identifier',()=>{
  assert.deepEqual(data(true),{private:true,assetId:'harmogram-private-audio',title:'受保护的音频',artist:'Harmogram',duration:45000});assert.doesNotMatch(JSON.stringify(data(true)),/Private title|Private artist|\/private\/|103/);
});
test('public system fields are sanitized and bounded without inventing a duration',()=>{
  const value=systemMusicData({...track,title:'\u202eA\u0000'+'x'.repeat(200),artist:'\u2066Artist\u2069'},false,NaN);assert.equal(value.duration,0);assert.ok(value.title.length<=128);assert.doesNotMatch(value.title,/[\u202e\u0000]/);assert.equal(value.artist,'Artist');
});
test('a local preview identifier never publishes a sandbox path or URI as a public system asset ID',()=>{
  for(const id of ['recording:/private/voice.m4a','file:///private/voice.m4a','C:\\private\\voice.m4a','user@example.com','x'.repeat(97),'\u202e103']){
    const value=systemMusicData({...track,id},false,45000);assert.equal(value.assetId,'harmogram-audio');assert.doesNotMatch(value.assetId,/private|voice|@/);
  }
  assert.equal(systemMusicData({...track,id:'local-voice-preview-42'},false,45000).assetId,'local-voice-preview-42');assert.equal(data().assetId,'103');
});
test('a metadata request is confirmed only after actual adapter readback matches all written fields',async t=>{
  const {publisher,calls}=fixture(t);const work=publisher.set(data());assert.equal(publisher.snapshot().confirmed,false);assert.equal(publisher.snapshot().title,'');await work;assert.equal(calls.length,1);assert.equal(publisher.snapshot().confirmed,true);assert.equal(publisher.snapshot().title,'Public title');
});
test('readback mismatch and system errors never become a successful private-title indication',async t=>{
  const {publisher,mode}=fixture(t);mode.bad=true;await assert.rejects(publisher.set(data(true)));assert.equal(publisher.snapshot().confirmed,false);assert.equal(publisher.snapshot().title,'');mode.bad=false;mode.throwRead=true;await assert.rejects(publisher.set(data(true)));assert.doesNotMatch(publisher.snapshot().error,/private|key/);
});
test('a newer redaction waits behind the old in-flight write and old data is never reported confirmed',async t=>{
  const {publisher,calls,mode}=fixture(t);let done;mode.writeGate=new Promise(resolve=>done=resolve);const states=[];publisher.subscribe(()=>states.push(publisher.snapshot()));const a=publisher.set(data());await turn();const b=publisher.set(data(true));done();await Promise.all([a,b]);assert.equal(calls.length,2);assert.equal(calls[1].title,'受保护的音频');assert.ok(states.filter(s=>s.confirmed).every(s=>s.private));
});
test('rapid queued changes coalesce to the latest value without concurrent old writes',async t=>{
  const {publisher,calls}=fixture(t);await Promise.all([publisher.set(data(false,'A')),publisher.set(data(true)),publisher.set(data(false,'C'))]);assert.equal(calls.length,1);assert.equal(calls[0].title,'C');assert.equal(publisher.snapshot().title,'C');
});
test('duplicate metadata does not issue another system write',async t=>{
  const {publisher,calls}=fixture(t);const a=publisher.set(data(true)),b=publisher.set(data(true));await Promise.all([a,b]);await publisher.set(data(true));assert.equal(calls.length,1);
});
test('reentrant listeners cannot start two writers or confirm superseded data',async t=>{
  const {publisher,calls}=fixture(t);let nested,once=false;publisher.subscribe(()=>{if(!once&&publisher.snapshot().busy){once=true;nested=publisher.set(data(true))}});const first=publisher.set(data());await first;await nested;assert.equal(calls.length,1);assert.equal(publisher.snapshot().private,true);
});
test('a new requirement from a confirmation listener is processed before old waiters finish',async t=>{
  const {publisher,calls}=fixture(t);let nested,once=false;publisher.subscribe(()=>{const s=publisher.snapshot();if(s.confirmed&&!s.private&&!once){once=true;nested=publisher.set(data(true))}});await publisher.set(data());await nested;assert.equal(calls.length,2);assert.equal(publisher.snapshot().private,true);
});
test('an obsolete write error cannot block a queued newer redaction',async t=>{
  const {publisher,calls,mode}=fixture(t);let fail;mode.writeGate=new Promise((_,reject)=>fail=reject);const first=publisher.set(data());await turn();const next=publisher.set(data(true));fail(new Error('old failure'));await Promise.all([first,next]);assert.equal(calls.length,2);assert.equal(publisher.snapshot().confirmed,true);assert.equal(publisher.snapshot().private,true);
});
test('explicit retry after failure can confirm the same desired value',async t=>{
  const {publisher,mode}=fixture(t);mode.bad=true;await assert.rejects(publisher.set(data(true)));mode.bad=false;await publisher.set(data(true));assert.equal(publisher.snapshot().confirmed,true);
});
test('stopping during a write rejects pending requests and ignores late readback',async t=>{
  const {publisher,mode}=fixture(t);let done;mode.writeGate=new Promise(resolve=>done=resolve);const rejected=assert.rejects(publisher.set(data(true)),/已关闭/);await turn();publisher.stop();done();await rejected;await turn();assert.equal(publisher.snapshot().confirmed,false);assert.equal(publisher.snapshot().title,'');await assert.rejects(publisher.set(data()));
});
test('metadata input and exposed snapshots are copied',async t=>{
  const {publisher}=fixture(t);const input=data();const work=publisher.set(input);input.title='changed';await work;publisher.snapshot().title='forged';assert.equal(publisher.snapshot().title,'Public title');
});
