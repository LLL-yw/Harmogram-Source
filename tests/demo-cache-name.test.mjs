import test from 'node:test';import assert from 'node:assert/strict';
import {demoCacheName} from '../entry/src/main/ets/core/DemoCacheName.ts';
import {DEMO_ANIMATIONS} from '../entry/src/main/ets/core/DemoAnimations.ts';
test('long multibyte display name retains GIF extension in a bounded ASCII cache component',()=>{const item=DEMO_ANIMATIONS.find(x=>x.id===402);assert.ok(Buffer.byteLength(item.fileName)>255);const name=demoCacheName(item.id,item.fileName);assert.ok(Buffer.byteLength(name)<80);assert.match(name,/^[a-z0-9.-]+\.gif$/);assert.equal(item.fileName.length>200,true);assert.notEqual(demoCacheName(403,item.fileName),name);});
test('ordinary existing fixture cache components remain compatible',()=>{assert.equal(demoCacheName(401,'animation-401.mp4'),'animation-401.mp4');assert.equal(demoCacheName(102,'video.mp4'),'video.mp4');});
test('unsafe path components and invalid identities cannot reach the demo cache',()=>{for(const name of ['../file.gif','a/b.gif','a\\b.gif','x\0.gif',''])assert.throws(()=>demoCacheName(402,name));for(const id of [0,-1,NaN,1.5])assert.throws(()=>demoCacheName(id,'x.gif'));});
