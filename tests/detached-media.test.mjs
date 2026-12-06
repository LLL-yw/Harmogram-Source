import test from 'node:test';
import assert from 'node:assert/strict';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
const media = id => ({kind:'video',file:{id,size:8,expectedSize:8,downloadedSize:0,path:'',canDownload:true,downloading:false,completed:false,error:''},duration:8,width:8,height:8,caption:'',fileName:'video.mp4',spoiler:false});
test('out-of-history media publishes coalesced file changes without inventing chat changes', t => {
  const store=new ChatStore(), changes=[];t.after(()=>store.clear());const release=store.retainMedia(media(102));store.subscribe(change=>changes.push(change));
  store.patchFile(102,{downloading:true});store.patchFile(102,{completed:true,downloading:false,path:'/sandbox/video.mp4'});store.flush();
  assert.equal(changes.length,1);assert.deepEqual(changes[0],{chatsChanged:false,messageChatIds:[],fileIds:[102]});assert.equal(store.getFile(102).completed,true);release();
});
test('visible detached cards survive unrelated history eviction and release independently',t=>{
  const store=new ChatStore(2,1);t.after(()=>store.clear());const first=store.retainMedia(media(102)), second=store.retainMedia(media(102));
  store.touchWindow(1);store.touchWindow(2);assert.ok(store.getFile(102));first();assert.ok(store.getFile(102));second();assert.equal(store.getFile(102),undefined);
  const stale=store.retainMedia(media(103));store.clear();const current=store.retainMedia(media(103));stale();store.touchWindow(3);assert.ok(store.getFile(103));current();assert.equal(store.getFile(103),undefined);
});
