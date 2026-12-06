import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as turn } from 'node:timers/promises';
import { ContentWindowPolicy } from '../entry/src/main/ets/core/ContentWindowPolicy.ts';
function windowFixture(){const calls=[],pending=[];return {calls,pending,setPrivacy(value){calls.push(value);return new Promise((resolve,reject)=>pending.push({resolve,reject}))}};}
test('protected content waits for confirmed window mode; multiple surfaces form a union',async()=>{
  const p=new ContentWindowPolicy(),w=windowFixture();p.attach(w);assert.deepEqual(w.calls,[]);
  p.require('chat');p.require('media');assert.equal(p.snapshot().canRevealProtected,false);assert.deepEqual(w.calls,[true]);
  w.pending.shift().resolve();await turn();assert.equal(p.snapshot().canRevealProtected,true);
  p.release('chat');assert.equal(p.snapshot().required,true);assert.deepEqual(w.calls,[true]);
  p.release('media');assert.equal(p.snapshot().canRevealProtected,false);assert.deepEqual(w.calls,[true,false]);
  w.pending.shift().resolve();await turn();assert.equal(p.snapshot().applied,false);p.stop();
});
test('in-flight disabling hides a newly protected surface until the subsequent enable succeeds',async()=>{
  const p=new ContentWindowPolicy(),w=windowFixture();p.attach(w);p.require('chat');w.pending.shift().resolve();await turn();
  p.release('chat');p.require('forum');assert.equal(p.snapshot().canRevealProtected,false);assert.deepEqual(w.calls,[true,false]);
  w.pending.shift().resolve();await turn();assert.deepEqual(w.calls,[true,false,true]);assert.equal(p.snapshot().canRevealProtected,false);
  w.pending.shift().resolve();await turn();assert.equal(p.snapshot().canRevealProtected,true);p.stop();
});
test('a permission failure never claims protection and needs an explicit retry',async()=>{
  const p=new ContentWindowPolicy(),w=windowFixture();p.attach(w);p.require('unknown');
  w.pending.shift().reject(new Error('201: secret details'));await turn();
  assert.equal(p.snapshot().applied,null);assert.equal(p.snapshot().canRevealProtected,false);assert.ok(p.snapshot().error);assert.doesNotMatch(p.snapshot().error,/secret|201/);
  await turn();assert.equal(w.calls.length,1);p.retry();assert.equal(w.calls.length,2);w.pending.shift().resolve();await turn();assert.equal(p.snapshot().canRevealProtected,true);p.stop();
});
test('old window completion cannot confirm a replacement window or end its pending operation',async()=>{
  const p=new ContentWindowPolicy(),old=windowFixture(),next=windowFixture();p.require('chat');p.attach(old);p.attach(next);
  old.pending.shift().resolve();await turn();assert.equal(p.snapshot().busy,true);assert.equal(p.snapshot().applied,null);assert.equal(p.snapshot().canRevealProtected,false);
  next.pending.shift().resolve();await turn();assert.equal(p.snapshot().canRevealProtected,true);p.attach(undefined);assert.equal(p.snapshot().canRevealProtected,false);p.stop();
});
test('stop and detached windows cannot expose protected content after late success',async()=>{
  const p=new ContentWindowPolicy(),w=windowFixture();p.require('chat');assert.equal(p.snapshot().canRevealProtected,false);p.attach(w);p.stop();
  w.pending.shift().resolve();await turn();p.attach(w);p.require('other');p.retry();assert.equal(p.snapshot().canRevealProtected,false);assert.equal(p.snapshot().attached,false);assert.deepEqual(w.calls,[true]);
});
test('rebinding the same window cannot start a concurrent operation during disabling',async()=>{
  const p=new ContentWindowPolicy(),w=windowFixture();p.attach(w);p.require('chat');w.pending.shift().resolve();await turn();
  p.release('chat');p.attach(w);p.require('next-chat');assert.deepEqual(w.calls,[true,false]);assert.equal(p.snapshot().canRevealProtected,false);
  w.pending.shift().resolve();await turn();assert.deepEqual(w.calls,[true,false,true]);w.pending.shift().resolve();await turn();assert.equal(p.snapshot().canRevealProtected,true);p.stop();
});
