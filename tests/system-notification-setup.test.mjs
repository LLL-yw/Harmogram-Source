import test from 'node:test';
import assert from 'node:assert/strict';
import { SystemNotificationSetup, systemNotificationTestContent } from '../entry/src/main/ets/core/SystemNotificationSetup.ts';
const gate=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const drain=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
class Adapter {
 enabledValue=false;reads=0;permissionCalls=0;settingsCalls=0;settingsError=false;settingsGate;grant=true;permissionError=false;publishError=false;cancelError=false;prepareCalls=0;published=[];cancelled=[];readGate;permissionGate;prepareGate;completeGate;
 async enabled(){this.reads++;if(this.readGate)await this.readGate.promise;return this.enabledValue;}
 async requestPermission(){this.permissionCalls++;if(this.permissionGate)await this.permissionGate.promise;this.enabledValue=this.grant;if(this.permissionError)throw new Error('PRIVATE_PERMISSION_ERROR');}
 async openSettings(){this.settingsCalls++;if(this.settingsGate)await this.settingsGate.promise;if(this.settingsError)throw new Error('PRIVATE_SETTINGS_ERROR');}
 async publishTest(current){this.prepareCalls++;if(this.prepareGate)await this.prepareGate.promise;if(!current())throw new Error('Closed');this.published.push(systemNotificationTestContent());if(this.completeGate)await this.completeGate.promise;if(this.publishError)throw new Error('PRIVATE_PUBLISH_ERROR');}
 async cancelTest(){this.cancelled.push(systemNotificationTestContent());if(this.cancelError)throw new Error('PRIVATE_CANCEL_ERROR');}
}
function fixture(t){const adapter=new Adapter(),actor=new SystemNotificationSetup(adapter);t.after(()=>actor.stop());return {adapter,actor};}
test('reading system permission never requests it or publishes a test',async t=>{
 const s=fixture(t);assert.equal(s.actor.snapshot().enabled,null);await s.actor.refresh();assert.equal(s.actor.snapshot().enabled,false);assert.equal(s.adapter.permissionCalls,0);assert.equal(s.adapter.published.length,0);assert.equal(s.adapter.cancelled.length,0);
});
test('explicit permission grant is read back and never automatically sends a test',async t=>{
 const s=fixture(t);await s.actor.requestPermission();assert.equal(s.adapter.permissionCalls,1);assert.equal(s.adapter.reads,2);assert.equal(s.actor.snapshot().enabled,true);assert.equal(s.adapter.published.length,0);assert.equal(s.actor.snapshot().error,'');
});
test('an already enabled OS permission is not prompted again',async t=>{
 const s=fixture(t);s.adapter.enabledValue=true;await s.actor.requestPermission();assert.equal(s.adapter.permissionCalls,0);assert.equal(s.adapter.reads,1);assert.equal(s.actor.snapshot().enabled,true);
});
test('a denied permission is not inferred from a successful request API reply',async t=>{
 const s=fixture(t);s.adapter.grant=false;await s.actor.requestPermission();assert.equal(s.actor.snapshot().enabled,false);assert.match(s.actor.snapshot().notice,/尚未开启/);assert.equal(s.adapter.published.length,0);
});
test('a permission API error still uses actual OS readback rather than inferring denial or consent',async t=>{
 for(const grant of [false,true]){const s=fixture(t);s.adapter.permissionError=true;s.adapter.grant=grant;await s.actor.requestPermission();assert.equal(s.actor.snapshot().enabled,grant);assert.doesNotMatch(JSON.stringify(s.actor.snapshot()),/PRIVATE/);assert.equal(s.adapter.published.length,0);}
});
test('test send without permission does not prompt or publish',async t=>{
 const s=fixture(t);await s.actor.test();assert.equal(s.actor.snapshot().enabled,false);assert.match(s.actor.snapshot().notice,/先允许/);assert.equal(s.adapter.permissionCalls,0);assert.equal(s.adapter.prepareCalls,0);
});
test('test always checks fresh permission instead of trusting a previously allowed snapshot',async t=>{
 const s=fixture(t);s.adapter.enabledValue=true;await s.actor.refresh();s.adapter.enabledValue=false;await s.actor.test();assert.equal(s.actor.snapshot().enabled,false);assert.equal(s.adapter.prepareCalls,0);assert.equal(s.adapter.permissionCalls,0);
});
test('explicit test sends one fixed local-only notification and claims submission rather than visible delivery',async t=>{
 const s=fixture(t);s.adapter.enabledValue=true;await s.actor.test();assert.equal(s.adapter.published.length,1);const content=s.adapter.published[0];assert.equal(content.label,'harmogram.system-test.v1');assert.ok(Number.isInteger(content.id)&&content.id>0&&content.id<=2147483647);assert.deepEqual(Object.keys(content),['id','label','title','text']);assert.match(content.text,/不是 Telegram/);assert.match(s.actor.snapshot().notice,/请求已提交/);assert.match(s.actor.snapshot().notice,/系统通知设置/);assert.equal(s.adapter.permissionCalls,0);
});
test('fixed test content is copied rather than retained as a mutable global payload',()=>{
 const first=systemNotificationTestContent();first.title='PRIVATE_REPLACEMENT';first.label='other';const second=systemNotificationTestContent();assert.notEqual(second.title,first.title);assert.equal(second.label,'harmogram.system-test.v1');
});
test('duplicate test clicks share one flight while conflicting intent cannot replace it',async t=>{
 const s=fixture(t);s.adapter.enabledValue=true;s.adapter.readGate=gate();const work=s.actor.test();assert.equal(s.actor.test(),work);await assert.rejects(s.actor.requestPermission(),/正在进行/);assert.equal(s.actor.snapshot().busy,true);s.adapter.readGate.resolve();await work;assert.equal(s.adapter.published.length,1);assert.equal(s.actor.snapshot().busy,false);
});
test('duplicate permission requests do not open a second consent flow',async t=>{
 const s=fixture(t);s.adapter.permissionGate=gate();const work=s.actor.requestPermission();await drain();assert.equal(s.actor.requestPermission(),work);assert.equal(s.adapter.permissionCalls,1);s.adapter.permissionGate.resolve();await work;assert.equal(s.adapter.permissionCalls,1);
});
test('closing during a permission read prevents both later consent and test operations',async t=>{
 const s=fixture(t);s.adapter.readGate=gate();const work=s.actor.requestPermission();s.actor.stop();s.adapter.readGate.resolve();await assert.rejects(work);assert.equal(s.adapter.permissionCalls,0);assert.equal(s.adapter.published.length,0);await assert.rejects(s.actor.test());assert.equal(s.actor.snapshot().enabled,null);
});
test('closing during consent cannot resurrect state or automatically publish after OS grant',async t=>{
 const s=fixture(t);s.adapter.permissionGate=gate();const work=s.actor.requestPermission();await drain();assert.equal(s.adapter.permissionCalls,1);s.actor.stop();s.adapter.permissionGate.resolve();await assert.rejects(work);assert.equal(s.actor.snapshot().enabled,null);assert.equal(s.adapter.published.length,0);
});
test('a late launch-agent preparation cannot publish after its page has closed',async t=>{
 const s=fixture(t);s.adapter.enabledValue=true;s.adapter.prepareGate=gate();const work=s.actor.test();await drain();assert.equal(s.adapter.prepareCalls,1);s.actor.stop();s.adapter.prepareGate.resolve();await assert.rejects(work);assert.equal(s.adapter.published.length,0);assert.equal(s.actor.snapshot().notice,'');
});
test('closing after dispatch suppresses late success without repeating or cancelling the explicit test',async t=>{
 const s=fixture(t);s.adapter.enabledValue=true;s.adapter.completeGate=gate();const work=s.actor.test();await drain();assert.equal(s.adapter.published.length,1);s.actor.stop();s.adapter.completeGate.resolve();await assert.rejects(work);assert.equal(s.actor.snapshot().notice,'');assert.equal(s.adapter.published.length,1);assert.equal(s.adapter.cancelled.length,0);
});
test('unknown publish result stays sanitized and does not automatically replay',async t=>{
 const s=fixture(t);s.adapter.enabledValue=true;s.adapter.publishError=true;await assert.rejects(s.actor.test(),error=>!error.message.includes('PRIVATE'));assert.equal(s.adapter.published.length,1);assert.match(s.actor.snapshot().error,/先检查系统通知栏/);assert.doesNotMatch(JSON.stringify(s.actor.snapshot()),/PRIVATE/);assert.equal(s.adapter.permissionCalls,0);
});
test('clear is restricted to the same fixed local test and needs no permission prompt',async t=>{
 const s=fixture(t);await s.actor.clearTest();assert.deepEqual(s.adapter.cancelled,[systemNotificationTestContent()]);assert.equal(s.adapter.reads,0);assert.equal(s.adapter.permissionCalls,0);assert.equal(s.adapter.published.length,0);assert.match(s.actor.snapshot().notice,/测试提醒已清除/);
});
test('clear failure cannot claim success or expose raw system details',async t=>{
 const s=fixture(t);s.adapter.cancelError=true;await assert.rejects(s.actor.clearTest());assert.equal(s.actor.snapshot().notice,'');assert.doesNotMatch(JSON.stringify(s.actor.snapshot()),/PRIVATE/);assert.equal(s.adapter.cancelled.length,1);
});
test('malformed permission responses fail closed and snapshots cannot mutate retained state',async t=>{
 const s=fixture(t);s.adapter.enabledValue='yes';await assert.rejects(s.actor.refresh());assert.equal(s.actor.snapshot().enabled,null);assert.equal(s.adapter.permissionCalls,0);s.adapter.enabledValue=true;await s.actor.refresh();s.actor.snapshot().enabled=false;assert.equal(s.actor.snapshot().enabled,true);
});
test('stopping clears state and releases listeners permanently',async t=>{
 const s=fixture(t);let changes=0;const unsubscribe=s.actor.subscribe(()=>changes++);await s.actor.refresh();s.actor.stop();const before=changes;s.actor.stop();s.actor.subscribe(()=>changes++);unsubscribe();await assert.rejects(s.actor.refresh());assert.equal(changes,before);assert.equal(s.actor.snapshot().busy,false);assert.equal(s.actor.snapshot().enabled,null);
});
test('explicit system settings opening neither infers permission nor publishes a test',async t=>{
 const s=fixture(t);s.adapter.enabledValue=true;await s.actor.refresh();const reads=s.adapter.reads;await s.actor.openSettings();assert.equal(s.adapter.settingsCalls,1);assert.equal(s.actor.snapshot().enabled,null);assert.match(s.actor.snapshot().notice,/重新读取许可/);assert.equal(s.adapter.reads,reads);assert.equal(s.adapter.permissionCalls,0);assert.equal(s.adapter.published.length,0);
});
test('system settings errors stay sanitized without retaining a stale permission',async t=>{
 const s=fixture(t);s.adapter.enabledValue=true;await s.actor.refresh();s.adapter.settingsError=true;await assert.rejects(s.actor.openSettings());assert.equal(s.actor.snapshot().enabled,null);assert.doesNotMatch(JSON.stringify(s.actor.snapshot()),/PRIVATE/);assert.equal(s.adapter.published.length,0);
});
test('opening system settings is serialized with permission and publish operations',async t=>{
 const s=fixture(t);s.adapter.settingsGate=gate();const work=s.actor.openSettings();assert.equal(s.actor.openSettings(),work);await assert.rejects(s.actor.test(),/正在进行/);assert.equal(s.adapter.settingsCalls,1);s.adapter.settingsGate.resolve();await work;assert.equal(s.adapter.published.length,0);
});
test('closing while the system settings window opens suppresses late UI success',async t=>{
 const s=fixture(t);s.adapter.settingsGate=gate();const work=s.actor.openSettings();s.actor.stop();s.adapter.settingsGate.resolve();await assert.rejects(work);assert.equal(s.actor.snapshot().notice,'');assert.equal(s.actor.snapshot().enabled,null);assert.equal(s.adapter.published.length,0);
});
