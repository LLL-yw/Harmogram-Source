import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {FolderTypeRules} from '../entry/src/main/ets/core/FolderTypeRules.ts';
import {ChatFolders} from '../entry/src/main/ets/core/ChatFolders.ts';
import {ChatStore} from '../entry/src/main/ets/core/ChatStore.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {DemoFolders} from '../entry/src/main/ets/core/DemoFolders.ts';

const changed=()=>({contacts:false,nonContacts:false,bots:false,groups:false,channels:true});
class Probe {
 synthetic=true;owner=1000;demo=new DemoFolders();requests=[];handlers=new Map();folder;
 start(fn){this.callback=fn}stop(){}
 event(value){this.callback(JSON.stringify(value))}
 respond(q,value){this.event({...value,'@extra':q['@extra']})}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.handlers.has(q['@type'])){const result=this.handlers.get(q['@type'])(q);if(result===null)return;if(result!==undefined){this.respond(q,result);return}}this.respond(q,this.base(q));}
 base(q){if(q['@type']==='getMe')return {'@type':'user',id:this.owner};if(q['@type']==='getChatFolder'&&this.folder)return structuredClone(this.folder);if(q['@type']==='editChatFolder'){this.folder=structuredClone(q.folder);this.event(this.demo.update());return this.demo.update().chat_folders.find(v=>v.id===q.chat_folder_id)}return this.demo.handle(q,v=>this.event(v))||{'@type':'error',code:400,message:'Unexpected'};}
 calls(type){return this.requests.filter(q=>q['@type']===type)}
}
async function fixture(t){const tr=new Probe(),client=new TdClient(tr,1000),folders=new ChatFolders(client,new ChatStore(),()=>allowed);let allowed=true,now=100000;const actor=new FolderTypeRules(client,folders,()=>allowed,()=>now);client.start();tr.event(tr.demo.update());await folders.openCatalog();t.after(async()=>{actor.stop();folders.stop();await client.stop()});return {tr,actor,deny:()=>allowed=false,time:value=>now=value};}
async function ready(s){await s.actor.open(1,'工作 · 演示');const scope=s.actor.snapshot().scope;s.actor.set(scope,changed());await s.actor.review(scope);assert.equal(s.actor.snapshot().status,'review');return scope;}
async function held(fn){for(let i=0;i<100;i++){if(fn())return;await delay(1)}assert.fail('Held request not reached');}

test('type actor starts unchanged; staging/review do not mutate and external selection copies cannot change it',async t=>{
 const s=await fixture(t);await s.actor.open(1,'工作 · 演示');const scope=s.actor.snapshot().scope;await assert.rejects(s.actor.review(scope));const chosen=changed();s.actor.set(scope,chosen);chosen.channels=false;const snapshot=s.actor.snapshot();snapshot.selection.channels=false;snapshot.original.groups=false;assert.equal(s.actor.snapshot().selection.channels,true);assert.equal(s.actor.snapshot().original.groups,true);await s.actor.review(scope);assert.equal(s.tr.calls('editChatFolder').length,0);s.actor.set(scope,changed());assert.equal(s.actor.snapshot().status,'review');s.actor.set(scope,{...changed(),bots:true});assert.equal(s.actor.snapshot().status,'editing');await assert.rejects(s.actor.confirm(scope));
});
test('type actor fixed-ID confirmation changes only types and verifies full exact configuration',async t=>{
 const s=await fixture(t),scope=await ready(s);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'accepted');const request=s.tr.calls('editChatFolder')[0],original=s.tr.demo.handle({'@type':'getChatFolder',chat_folder_id:1});assert.equal(request.chat_folder_id,1);assert.deepEqual(request.folder,{...original,include_groups:false,include_channels:true});assert.equal(s.tr.calls('createChatFolder').length,0);assert.equal(s.tr.calls('deleteChatFolder').length,0);await assert.rejects(s.actor.confirm(scope));
});
test('type actor can repair an empty nonshared source but cannot review an empty target',async t=>{
 const s=await fixture(t);await s.actor.open(4,'空文件夹 · 演示');const scope=s.actor.snapshot().scope;assert.equal(s.actor.snapshot().status,'editing');s.actor.set(scope,changed());await s.actor.review(scope);assert.equal(s.actor.snapshot().status,'review');s.actor.edit(scope);s.actor.set(scope,{contacts:false,nonContacts:false,bots:false,groups:false,channels:false});await assert.rejects(s.actor.review(scope));assert.equal(s.tr.calls('editChatFolder').length,0);
});
test('type actor rejects shared source and malformed limits without a write',async t=>{
 const s=await fixture(t);await s.actor.open(2,'兴趣 · 演示');assert.equal(s.actor.snapshot().status,'unavailable');for(const value of [100,'01','1001','2']){s.tr.handlers.set('getOption',()=>({'@type':'optionValueInteger',value}));await s.actor.open(1,'工作 · 演示');assert.equal(s.actor.snapshot().status,'unavailable')}assert.equal(s.tr.calls('editChatFolder').length,0);
});
test('type actor source changes and catalog events invalidate previously reviewed types',async t=>{
 for(const kind of ['name','state','list','catalog','limit']){const s=await fixture(t),scope=await ready(s);if(kind==='catalog')s.tr.event(s.tr.demo.update());else if(kind==='limit')s.tr.handlers.set('getOption',()=>({'@type':'optionValueInteger',value:'99'}));else{s.tr.folder=s.tr.demo.handle({'@type':'getChatFolder',chat_folder_id:1});if(kind==='state')s.tr.folder.exclude_read=true;if(kind==='list')s.tr.folder.included_chat_ids=[1];if(kind==='name')s.tr.folder.name.text.text='changed'}if(kind==='catalog')await assert.rejects(s.actor.confirm(scope));else await s.actor.confirm(scope);assert.equal(s.tr.calls('editChatFolder').length,0);assert.equal(s.actor.snapshot().status,'stale');}
});
test('type actor rejects expired or backward review clocks and account/mode changes',async t=>{
 for(const kind of ['expired','backward','account','mode']){const s=await fixture(t),scope=await ready(s);if(kind==='expired')s.time(160001);if(kind==='backward')s.time(99999);if(kind==='account')s.tr.owner=2000;if(kind==='mode')s.tr.synthetic=false;if(kind==='mode')await assert.rejects(s.actor.confirm(scope));else await s.actor.confirm(scope);assert.equal(s.tr.calls('editChatFolder').length,0);if(kind==='account')assert.equal(s.actor.snapshot().active,false);}
});
test('type actor wrong receipt or altered full readback remains unknown without automatic retry',async t=>{
 for(const kind of ['ok','wrongId','readback']){const s=await fixture(t),scope=await ready(s);s.tr.handlers.set('editChatFolder',q=>{const value=s.tr.base(q);if(kind==='ok')return {'@type':'ok'};if(kind==='wrongId')return {...value,id:9};s.tr.folder.exclude_archived=true;return value;});await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');await assert.rejects(s.actor.confirm(scope));assert.equal(s.tr.calls('editChatFolder').length,1);}
});
test('type actor guards a pending confirmation and ignores its response after closing',async t=>{
 const s=await fixture(t),scope=await ready(s);let pending;s.tr.handlers.set('editChatFolder',q=>{pending=q;return null});const first=s.actor.confirm(scope);await held(()=>pending);await assert.rejects(s.actor.confirm(scope));await assert.rejects(s.actor.open(1,'工作 · 演示'));s.actor.close(scope);s.tr.respond(pending,s.tr.base(pending));await first;assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().title,'');assert.equal(s.tr.calls('editChatFolder').length,1);
});
test('type actor background clears private source and rejects a stale review token',async t=>{const s=await fixture(t),scope=await ready(s);s.actor.suspend();assert.equal(s.actor.snapshot().title,'');assert.equal(s.actor.snapshot().active,false);await assert.rejects(s.actor.confirm(scope));assert.equal(s.tr.calls('editChatFolder').length,0);});
