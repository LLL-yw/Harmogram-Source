import test from 'node:test';
import assert from 'node:assert/strict';
import { NotificationGroupSettings } from '../entry/src/main/ets/core/NotificationGroupSettings.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
const integer=value=>({'@type':'optionValueInteger',value:String(value)}),empty=()=>({'@type':'optionValueEmpty'});
class Probe {
 synthetic=true;requests=[];count=empty();size=empty();writes=0;hold=false;held;replyKind='ok';readback;afterEvent;
 start(callback){this.callback=callback;}async stop(){}
 event(request,value){this.callback(JSON.stringify({...value,'@extra':request['@extra']}));this.afterEvent?.(request);}
 send(payload){const request=JSON.parse(payload);this.requests.push(request);if(this.hold){this.held=request;return;}this.respond(request);}
 respond(request){
  if(request['@type']==='getOption'){const value=request.name==='notification_group_count_max'?(this.writes&&this.readback?this.readback:this.count):this.size;this.event(request,structuredClone(value));}
  else if(request['@type']==='setOption'){assert.equal(request.name,'notification_group_count_max');assert.deepEqual(request.value,integer(25));this.writes++;this.count=integer(25);this.event(request,this.replyKind==='ok'?{'@type':'ok'}:this.replyKind==='error'?{'@type':'error',code:500,message:'PRIVATE_ERROR'}:integer(25));}
  else throw new Error('Unexpected request');
 }
}
async function fixture(t,timeout=1000){const transport=new Probe(),client=new TdClient(transport,timeout),allowed={value:true},actor=new NotificationGroupSettings(client,()=>allowed.value);client.start();t.after(async()=>{actor.stop();await client.stop();});return {transport,actor,allowed};}
test('reading unset TDLib options uses only pinned defaults and sends no configuration write',async t=>{
 const s=await fixture(t);assert.equal(s.actor.snapshot().loaded,false);await s.actor.refresh();assert.deepEqual(s.actor.snapshot(),{loaded:true,busy:false,groupLimit:0,groupSize:10,error:''});assert.deepEqual(s.transport.requests.map(q=>q.name),['notification_group_count_max','notification_group_size_max']);assert.equal(s.transport.writes,0);
});
test('explicit enable sets only the disabled group count once then requires exact readback',async t=>{
 const s=await fixture(t);await s.actor.enable();assert.equal(s.transport.writes,1);assert.deepEqual(s.transport.requests.map(q=>[q['@type'],q.name]),[['getOption','notification_group_count_max'],['getOption','notification_group_size_max'],['setOption','notification_group_count_max'],['getOption','notification_group_count_max']]);assert.equal(s.actor.snapshot().groupLimit,25);assert.equal(s.actor.snapshot().groupSize,10);await s.actor.enable();assert.equal(s.transport.writes,1);
});
test('an already enabled count and custom size are preserved without overriding preferences',async t=>{
 const s=await fixture(t);s.transport.count=integer(4);s.transport.size=integer(7);await s.actor.enable();assert.equal(s.actor.snapshot().groupLimit,4);assert.equal(s.actor.snapshot().groupSize,7);assert.equal(s.transport.writes,0);
});
test('minimum and maximum valid option boundaries remain exact',async t=>{
 const s=await fixture(t);for(const [count,size] of [[0,1],[25,25],[1,1]]){s.transport.count=integer(count);s.transport.size=integer(size);await s.actor.refresh();assert.equal(s.actor.snapshot().groupLimit,count);assert.equal(s.actor.snapshot().groupSize,size);}assert.equal(s.transport.writes,0);
});
test('malformed or unsupported counts are not treated as disabled defaults',async t=>{
 for(const value of [integer(-1),integer(26),integer('01'),integer('1.0'),integer('1e1'),{'@type':'optionValueInteger',value:0},{'@type':'optionValueBoolean',value:false}]){const s=await fixture(t);s.transport.count=value;await assert.rejects(s.actor.enable());assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.transport.writes,0);assert.equal(s.transport.requests.length,1);}
});
test('malformed sizes prevent enabling even when group count is disabled',async t=>{
 for(const value of [integer(0),integer(26),integer(-1),{'@type':'optionValueInteger',value:10},{'@type':'optionValueString',value:'10'}]){const s=await fixture(t);s.transport.size=value;await assert.rejects(s.actor.enable());assert.equal(s.transport.writes,0);assert.equal(s.actor.snapshot().loaded,false);}
});
test('unexpected write replies and raw server errors stay sanitized and require explicit reread',async t=>{
 for(const kind of ['wrong','error']){const s=await fixture(t);s.transport.replyKind=kind;await assert.rejects(s.actor.enable(),error=>!error.message.includes('PRIVATE'));assert.equal(s.transport.writes,1);assert.equal(s.actor.snapshot().loaded,false);assert.doesNotMatch(s.actor.snapshot().error,/PRIVATE/);s.transport.replyKind='ok';await s.actor.enable();assert.equal(s.transport.writes,1);assert.equal(s.actor.snapshot().groupLimit,25);}
});
test('unconfirmed readback cannot report configuration success or automatically retry',async t=>{
 const s=await fixture(t);s.transport.readback=empty();await assert.rejects(s.actor.enable());assert.equal(s.transport.writes,1);assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.actor.snapshot().groupLimit,0);assert.equal(s.transport.requests.length,4);
});
test('same intent shares a flight and a conflicting intent cannot create another request',async t=>{
 const s=await fixture(t);s.transport.hold=true;const work=s.actor.refresh();assert.equal(s.actor.refresh(),work);await assert.rejects(s.actor.enable(),/正在核对/);assert.equal(s.transport.requests.length,1);assert.equal(s.actor.snapshot().busy,true);s.transport.hold=false;s.transport.respond(s.transport.held);await work;assert.equal(s.actor.snapshot().busy,false);assert.equal(s.transport.writes,0);
});
test('authorization and transport changes between requests prevent a configuration write',async t=>{
 for(const edit of [s=>s.allowed.value=false,s=>s.transport.synthetic=false]){const s=await fixture(t);s.transport.afterEvent=()=>{edit(s);};await assert.rejects(s.actor.enable());assert.equal(s.transport.writes,0);assert.equal(s.transport.requests.length,1);}
});
test('unavailable connection refuses initial operations without querying options',async t=>{
 const s=await fixture(t);s.allowed.value=false;await assert.rejects(s.actor.refresh());await assert.rejects(s.actor.enable());assert.equal(s.transport.requests.length,0);
});
test('suspending a pending read cannot dispatch a late write or reopen a new flight early',async t=>{
 const s=await fixture(t);s.transport.hold=true;const work=s.actor.enable();s.actor.suspend();assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.actor.enable(),work);s.transport.hold=false;s.transport.respond(s.transport.held);await assert.rejects(work);assert.equal(s.transport.writes,0);await s.actor.refresh();assert.equal(s.actor.snapshot().loaded,true);
});
test('suspending after a local option write prevents a late success result',async t=>{
 const s=await fixture(t);s.transport.afterEvent=request=>{if(request['@type']==='setOption')s.actor.suspend();};await assert.rejects(s.actor.enable());assert.equal(s.transport.writes,1);assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.actor.snapshot().error,'');
});
test('closed settings reject new calls and cannot be restored by old pending results',async t=>{
 const s=await fixture(t);s.transport.hold=true;const work=s.actor.enable();s.actor.stop();s.transport.hold=false;s.transport.respond(s.transport.held);await assert.rejects(work);await assert.rejects(s.actor.enable());assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.actor.snapshot().busy,false);assert.equal(s.transport.writes,0);
});
test('actual request timeout does not enable or automatically retry',async t=>{
 const s=await fixture(t,25);s.transport.hold=true;await assert.rejects(s.actor.enable());assert.equal(s.transport.requests.length,1);assert.equal(s.transport.writes,0);assert.equal(s.actor.snapshot().busy,false);assert.equal(s.actor.snapshot().loaded,false);
});
test('snapshot changes cannot mutate retained settings and closed subscriptions stay inert',async t=>{
 const s=await fixture(t);await s.actor.enable();s.actor.snapshot().groupLimit=0;assert.equal(s.actor.snapshot().groupLimit,25);let events=0;const unsubscribe=s.actor.subscribe(()=>events++);s.actor.stop();const before=events;s.actor.subscribe(()=>events++);s.actor.suspend();unsubscribe();assert.equal(events,before);
});
