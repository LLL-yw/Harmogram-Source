import test from 'node:test';
import assert from 'node:assert/strict';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { DEMO_VOICE } from '../entry/src/main/ets/core/DemoVoice.ts';
import { readFile } from 'node:fs/promises';
test('voice catalog byte sizes and MIME types match the actual bundled containers',async()=>{
  for(const fixture of DEMO_VOICE){const bytes=await readFile(new URL(`../entry/src/main/resources/rawfile/${fixture.rawfile}`,import.meta.url));assert.equal(bytes.length,fixture.size);if(fixture.mimeType==='audio/ogg'){assert.equal(bytes.subarray(0,4).toString(),'OggS');assert.ok(bytes.subarray(0,80).includes(Buffer.from('OpusHead')))}else{assert.equal(fixture.mimeType,'audio/mp4');assert.equal(bytes.subarray(4,8).toString(),'ftyp')}}
});
test('synthetic voice cache statistics and scoped deletion preserve the other chat voice file',async t=>{
  const cached=new Map(DEMO_VOICE.map(value=>[value.id,{id:value.id,bytes:value.size,path:`/sandbox/${value.fileName}`}])) ,removed=[];
  const source={async cached(){return [...cached.values()]},async remove(id){removed.push(id);return cached.delete(id)}};
  const service=new TelegramService(new TdClient(new DemoTransport(source)),{apiId:1,apiHash:'0'.repeat(32),databaseEncryptionKey:'A'.repeat(43)+'=',databaseDirectory:'/demo',filesDirectory:'/demo-files'});t.after(()=>service.stop());await service.start();await service.cache.refresh();
  const state=service.cache.snapshot();assert.equal(state.chats.find(chat=>chat.chatId===2).types.find(value=>value.kind==='voice').bytes,DEMO_VOICE[0].size);assert.equal(state.chats.find(chat=>chat.chatId===5).types.find(value=>value.kind==='voice').bytes,246253);
  const plan=service.cache.preview(2,'voice');assert.equal(plan.count,1);await service.cache.clear(plan.id,async()=>{});assert.deepEqual(removed,[201]);assert.equal(cached.has(202),true);assert.equal(service.cache.snapshot().chats.find(chat=>chat.chatId===5).types[0].kind,'voice');
});
