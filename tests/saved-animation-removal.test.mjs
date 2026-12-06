import test from 'node:test';
import assert from 'node:assert/strict';
import {SavedAnimationRemoval} from '../entry/src/main/ets/core/SavedAnimationRemoval.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
const item=(id,mime='video/mp4')=>({'@type':'animation',duration:4,width:100,height:100,mime_type:mime,file_name:`synthetic-${id}.${mime==='video/mp4'?'mp4':'gif'}`,has_stickers:false,thumbnail:null,animation:{'@type':'file',id,size:100,expected_size:100,local:{'@type':'localFile',path:'',can_be_downloaded:true,is_downloading_active:false,is_downloading_completed:false,downloaded_size:0},remote:{'@type':'remoteFile'}}});

class Probe {
 synthetic=true;owner=1000;items=[item(501),item(502,'image/gif')];writes=0;mode='ok';
 start(fn){this.callback=fn;}async stop(){}
 event(value){this.callback(JSON.stringify(value));}
 send(payload){const q=JSON.parse(payload);let result;
  if(q['@type']==='getMe')result={'@type':'user',id:this.owner};
  else if(q['@type']==='getSavedAnimations')result={'@type':'animations',animations:structuredClone(this.items)};
  else if(q['@type']==='removeSavedAnimation'){
   this.writes++;assert.deepEqual(q.animation,{'@type':'inputFileId',id:501});
   if(this.mode==='hold'){this.held=q;return;}
   if(this.mode!=='unchanged')this.items=this.items.filter(m=>m.animation.id!==501);
   this.event({'@type':'updateSavedAnimations',animation_ids:this.items.map(m=>m.animation.id)});
   result=this.mode==='error'?{'@type':'error',code:500,message:'PRIVATE_ERROR'}:this.mode==='wrong'?{'@type':'animations',animations:[]}:{'@type':'ok'};
  } else throw new Error('Unexpected request');
  this.event({...result,'@extra':q['@extra']});
 }
}
async function fixture(t){const tr=new Probe(),client=new TdClient(tr,1000),allowed={value:true};client.start();const actor=new SavedAnimationRemoval(client,()=>allowed.value);t.after(async()=>{actor.close();await client.stop();});return {tr,client,allowed,actor};}
test('removal accepts synchronous update before Ok and verifies full catalog afterward',async t=>{const s=await fixture(t),ticket=await s.actor.prepare(501);ticket.name='tamper';assert.equal(await s.actor.confirm(ticket.token),'removed');assert.equal(s.tr.writes,1);assert.deepEqual(s.tr.items.map(m=>m.animation.id),[502]);await assert.rejects(s.actor.confirm(ticket.token));});
test('cancel and stale confirmation cannot write',async t=>{const s=await fixture(t),a=await s.actor.prepare(501);s.actor.cancel(a.token);await assert.rejects(s.actor.confirm(a.token));const b=await s.actor.prepare(501);await assert.rejects(s.actor.confirm(a.token));s.actor.cancel(b.token);assert.equal(s.tr.writes,0);});
test('unknown IDs and account or complete descriptor changes cannot write',async t=>{for(const edit of [s=>s.tr.owner=2000,s=>s.tr.items[1].file_name='changed',s=>s.tr.items.reverse()]){const s=await fixture(t);await assert.rejects(s.actor.prepare(999));const a=await s.actor.prepare(501);edit(s);await assert.rejects(s.actor.confirm(a.token));assert.equal(s.tr.writes,0);}});
test('catalog update after preparation invalidates confirmation',async t=>{const s=await fixture(t),a=await s.actor.prepare(501);s.tr.event({'@type':'updateSavedAnimations',animation_ids:[501]});await assert.rejects(s.actor.confirm(a.token));assert.equal(s.tr.writes,0);});
test('uncertain response or unverified final state locks further writes for this connection',async t=>{for(const mode of ['error','unchanged','wrong']){const s=await fixture(t),a=await s.actor.prepare(501);s.tr.mode=mode;assert.equal(await s.actor.confirm(a.token),'unknown');await assert.rejects(s.actor.prepare(501));await assert.rejects(s.actor.confirm(a.token));assert.equal(s.tr.writes,1);}});
test('duplicate clicks and close while write held never issue a second write or restore success',async t=>{const s=await fixture(t),a=await s.actor.prepare(501);s.tr.mode='hold';const work=s.actor.confirm(a.token);for(let i=0;i<30;i++)await Promise.resolve();assert.ok(s.tr.held);await assert.rejects(s.actor.confirm(a.token));s.actor.close();s.tr.event({'@type':'ok','@extra':s.tr.held['@extra']});assert.equal(await work,'unknown');assert.equal(s.tr.writes,1);});
test('visibility loss and transport changes reject confirmation before sending',async t=>{for(const edit of [s=>s.allowed.value=false,s=>s.tr.synthetic=false]){const s=await fixture(t),a=await s.actor.prepare(501);edit(s);await assert.rejects(s.actor.confirm(a.token));assert.equal(s.tr.writes,0);}});

test('a real client timeout keeps the write uncertain and never retries automatically',async t=>{const tr=new Probe(),client=new TdClient(tr,20);client.start();const actor=new SavedAnimationRemoval(client,()=>true);t.after(async()=>{actor.close();await client.stop();});const ticket=await actor.prepare(501);tr.mode='hold';assert.equal(await actor.confirm(ticket.token),'unknown');await assert.rejects(actor.prepare(501));assert.equal(tr.writes,1);tr.event({'@type':'ok','@extra':tr.held['@extra']});await assert.rejects(actor.confirm(ticket.token));});
