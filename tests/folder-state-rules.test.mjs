import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {FolderStateRules,stateFolderConfiguration} from '../entry/src/main/ets/core/FolderStateRules.ts';
import {FolderCreation} from '../entry/src/main/ets/core/FolderCreation.ts';
import {FolderSubmissionJournal} from '../entry/src/main/ets/core/FolderSubmissionJournal.ts';
import {ChatFolders} from '../entry/src/main/ets/core/ChatFolders.ts';
import {ChatStore} from '../entry/src/main/ets/core/ChatStore.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {DemoFolders} from '../entry/src/main/ets/core/DemoFolders.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
const original=()=>new DemoFolders().handle({'@type':'getChatFolder',chat_folder_id:1});
class Controlled{
 synthetic=true;owner=1000;demo=new DemoFolders();requests=[];handlers=new Map();
 start(fn){this.callback=fn}stop(){}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.handlers.has(q['@type'])){const result=this.handlers.get(q['@type'])(q);if(result===null)return;if(result!==undefined){this.respond(q,result);return}}if(q['@type']==='getMe'){this.respond(q,{'@type':'user',id:this.owner});return}this.respond(q,this.demo.handle(q,v=>this.event(v))||{'@type':'error',code:400,message:'Unexpected'})}
 respond(q,value){this.callback(JSON.stringify({...value,'@extra':q['@extra']}))}event(value){this.callback(JSON.stringify(value))}calls(type){return this.requests.filter(q=>q['@type']===type)}
}
async function fixture(t){const tr=new Controlled(),client=new TdClient(tr,1000),store=new ChatStore();let allowed=true,now=100000;const folders=new ChatFolders(client,store,()=>allowed),actor=new FolderStateRules(client,folders,()=>allowed,()=>now);client.start();tr.event(tr.demo.update());await folders.openCatalog();t.after(async()=>{actor.stop();folders.stop();await client.stop()});return {tr,client,folders,actor,deny:()=>allowed=false,time:value=>now=value}}
async function ready(s){await s.actor.open(1,'工作 · 演示');const scope=s.actor.snapshot().scope;s.actor.set(scope,true,true,true);await s.actor.review(scope);assert.equal(s.actor.snapshot().status,'review');return scope}
async function until(fn){for(let i=0;i<200;i++){if(fn())return;await delay(1)}assert.fail('No held request')}

test('state edit changes only three exclusions while preserving all lists, title formatting, types, icon/color',()=>{
 const before=original(),after=stateFolderConfiguration(before,true,true,true);assert.deepEqual(after,{...before,exclude_muted:true,exclude_read:true,exclude_archived:true});before.included_chat_ids.push(99);assert.deepEqual(after.included_chat_ids,[3,1]);
});
test('state edit rejects shared, empty, Main-equivalent ranges and unknown fields without normalizing them away',()=>{
 const before=original();for(const raw of [{...before,is_shareable:true},{...before,include_groups:false,pinned_chat_ids:[],included_chat_ids:[]},{...before,future_rule:true}])assert.throws(()=>stateFolderConfiguration(raw,false,false,true));
 const all={...before,include_contacts:true,include_non_contacts:true,include_bots:true,include_channels:true};assert.throws(()=>stateFolderConfiguration(all,false,false,true));assert.doesNotThrow(()=>stateFolderConfiguration(all,false,true,true));assert.throws(()=>stateFolderConfiguration(before,'true',false,false));
});
test('state edit preserves precise custom-emoji IDs and animation in an unchanged original name',()=>{
 const before=original();before.name={...before.name,animate_custom_emoji:true,text:{'@type':'formattedText',text:'😀A',entities:[{'@type':'textEntity',offset:0,length:2,type:{'@type':'textEntityTypeCustomEmoji',custom_emoji_id:'9223372036854775807'}}]}};
 assert.deepEqual(stateFolderConfiguration(before,true,false,false).name,before.name);
});
test('state open/stage/review do not mutate; same-value callbacks keep review and later edits invalidate it',async t=>{
 const s=await fixture(t),scope=await ready(s);assert.equal(s.tr.calls('editChatFolder').length,0);s.actor.set(scope,true,true,true);assert.equal(s.actor.snapshot().status,'review');s.actor.set(scope,false,true,true);assert.equal(s.actor.snapshot().status,'editing');await assert.rejects(s.actor.confirm(scope));
});
test('state explicit confirmation verifies typed fixed ID and every preserved configuration field',async t=>{
 const s=await fixture(t),scope=await ready(s);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'accepted');assert.deepEqual(s.tr.calls('editChatFolder')[0].folder,{...original(),exclude_muted:true,exclude_read:true,exclude_archived:true});assert.equal(s.tr.calls('createChatFolder').length,0);assert.equal(s.tr.calls('deleteChatFolder').length,0);await assert.rejects(s.actor.confirm(scope));
});
test('state fresh title, catalog owner and valid IDs are required before editing',async t=>{
 const s=await fixture(t);for(const id of [0,-1,1.5,'1',2147483648])await assert.rejects(s.actor.open(id,'工作 · 演示'));await s.actor.open(1,'错误名称');assert.equal(s.actor.snapshot().status,'unavailable');s.tr.owner=2000;await s.actor.open(1,'工作 · 演示');assert.equal(s.actor.snapshot().status,'unavailable');assert.equal(s.tr.calls('editChatFolder').length,0);
});
test('state shared and empty synthetic folders explain unsupported status without a mutation',async t=>{
 const s=await fixture(t);await s.actor.open(2,'兴趣 · 演示');assert.equal(s.actor.snapshot().status,'unavailable');assert.match(s.actor.snapshot().error,/共享文件夹/);await s.actor.open(4,'空文件夹 · 演示');assert.equal(s.actor.snapshot().status,'unavailable');assert.match(s.actor.snapshot().error,/范围为空/);assert.equal(s.tr.calls('editChatFolder').length,0);
});
test('state refuses malformed or too-small dynamic chosen limits before editing',async t=>{
 for(const option of [{'@type':'optionValueEmpty'},{'@type':'optionValueInteger',value:'100x'},{'@type':'optionValueInteger',value:100},{'@type':'optionValueInteger',value:'2'}]){const s=await fixture(t);s.tr.handlers.set('getOption',()=>option);await s.actor.open(1,'工作 · 演示');assert.equal(s.actor.snapshot().status,'unavailable');assert.equal(s.tr.calls('editChatFolder').length,0)}
});
test('state no-change plan cannot mutate and a staged unsupported Main combination cannot review',async t=>{
 const s=await fixture(t);await s.actor.open(1,'工作 · 演示');await assert.rejects(s.actor.review(s.actor.snapshot().scope));assert.equal(s.tr.calls('editChatFolder').length,0);
});
test('state changes to any old list/type/name/color/icon field between review and confirm abort',async t=>{
 for(const patch of [{included_chat_ids:[3,1,9]},{include_channels:true},{color_id:6},{icon:{'@type':'chatFolderIcon',name:'Study'}},{name:{...original().name,text:{'@type':'formattedText',text:'Changed',entities:[]}}}]){const s=await fixture(t),scope=await ready(s);s.tr.handlers.set('getChatFolder',()=>({...original(),...patch}));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'stale');assert.equal(s.tr.calls('editChatFolder').length,0)}
});
test('state quota, expiration and backward clock changes invalidate reviewed rules',async t=>{
 for(const kind of ['quota','expired','backward']){const s=await fixture(t),scope=await ready(s);if(kind==='quota')s.tr.handlers.set('getOption',()=>({'@type':'optionValueInteger',value:'99'}));else s.time(kind==='expired'?160001:99999);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'stale');assert.equal(s.tr.calls('editChatFolder').length,0)}
});
test('state account or mode switch after review suppresses mutation',async t=>{
 for(const kind of ['account','mode']){const s=await fixture(t),scope=await ready(s);if(kind==='account')s.tr.owner=2000;else s.tr.synthetic=false;if(kind==='mode')await assert.rejects(s.actor.confirm(scope));else await s.actor.confirm(scope);assert.equal(s.tr.calls('editChatFolder').length,0);if(kind==='account'){assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().title,'')}}
});
test('state catalog event invalidates review without performing an automatic refresh or mutation',async t=>{
 const s=await fixture(t),scope=await ready(s),before=s.tr.requests.length;s.tr.event(s.tr.demo.update());assert.equal(s.actor.snapshot().status,'stale');assert.equal(s.tr.requests.length,before);await assert.rejects(s.actor.confirm(scope));
});
test('state Ok/wrong ID/name/color receipt stays unknown and cannot be confirmed again',async t=>{
 for(const patch of [{'@type':'ok'},{id:2},{name:{...original().name,text:{'@type':'formattedText',text:'Wrong',entities:[]}}},{color_id:6}]){const s=await fixture(t),scope=await ready(s);s.tr.handlers.set('editChatFolder',q=>({...s.tr.demo.handle(q,v=>s.tr.event(v)),...patch}));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');await assert.rejects(s.actor.confirm(scope));assert.equal(s.tr.calls('editChatFolder').length,1)}
});
test('state full readback rejects old flags, changed included lists and unknown new fields',async t=>{
 for(const patch of [{exclude_read:false},{included_chat_ids:[1]},{future:true}]){const s=await fixture(t),scope=await ready(s);s.tr.handlers.set('editChatFolder',q=>{const result=s.tr.demo.handle(q,v=>s.tr.event(v));s.tr.handlers.set('getChatFolder',g=>({...s.tr.demo.handle(g),...patch}));return result});await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed')}
});
test('state an update arriving during full readback cannot be ignored even with unchanged Info fields',async t=>{
 const s=await fixture(t),scope=await ready(s);let held;s.tr.handlers.set('getChatFolder',q=>{if(s.tr.calls('editChatFolder').length){held=q;return null}});const work=s.actor.confirm(scope);await until(()=>held);s.tr.event(s.tr.demo.update());s.tr.respond(held,s.tr.demo.handle(held));await work;assert.equal(s.actor.snapshot().status,'unconfirmed');
});
test('state duplicate confirm/reopen is blocked during mutation; close ignores a late response',async t=>{
 const s=await fixture(t),scope=await ready(s);let held;s.tr.handlers.set('editChatFolder',q=>{held=q;return null});const work=s.actor.confirm(scope);await until(()=>held);await assert.rejects(s.actor.confirm(scope));await assert.rejects(s.actor.open(1,'工作 · 演示'));s.actor.close(scope);s.tr.respond(held,s.tr.demo.handle(held,v=>s.tr.event(v)));await work;assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().title,'');assert.equal(s.tr.calls('editChatFolder').length,1);
});
test('state background/authorization loss suppresses held preflight and clears old metadata',async t=>{
 for(const kind of ['background','auth']){const s=await fixture(t),scope=await ready(s);let held;s.tr.handlers.set('getChatFolder',q=>{held=q;return null});const work=s.actor.confirm(scope);await until(()=>held);if(kind==='auth')s.tr.event({'@type':'updateAuthorizationState',authorization_state:{'@type':'authorizationStateClosed'}});else{s.deny();s.actor.suspend()}s.tr.respond(held,original());await work;assert.equal(s.tr.calls('editChatFolder').length,0);assert.equal(s.actor.snapshot().title,'')}
});
test('state synthetic fixed included/pinned members override status exclusions and rules reset with demo',()=>{
 const demo=new DemoFolders(()=>({muted:true,unread:false,archived:true,mentioned:false})),folder=stateFolderConfiguration(original(),true,true,true);const result=demo.handle({'@type':'editChatFolder',chat_folder_id:1,folder});assert.equal(result.id,1);demo.handle({'@type':'loadChats',chat_list:{'@type':'chatListFolder',chat_folder_id:1}});assert.deepEqual(demo.handle({'@type':'getChats',chat_list:{'@type':'chatListFolder',chat_folder_id:1},limit:20}).chat_ids,[8,3,1]);demo.reset();assert.deepEqual(demo.handle({'@type':'getChatFolder',chat_folder_id:1}),original());
});
test('state synthetic type membership respects live local unread/mute/archive with mentioned exceptions',()=>{
 const statuses=new Map([[2,{muted:false,unread:true,archived:false,mentioned:false}],[3,{muted:true,unread:false,archived:false,mentioned:true}]]),demo=new DemoFolders(id=>statuses.get(id)||{muted:true,unread:false,archived:true,mentioned:false});
 const create={'@type':'chatFolder',...original(),name:original().name,icon:null,color_id:-1,pinned_chat_ids:[],included_chat_ids:[]};const id=demo.handle({'@type':'createChatFolder',folder:create}).id;assert.equal(id,5);const folder=stateFolderConfiguration(create,true,true,true);demo.handle({'@type':'editChatFolder',chat_folder_id:id,folder});demo.handle({'@type':'loadChats',chat_list:{'@type':'chatListFolder',chat_folder_id:id}});
 assert.deepEqual(demo.handle({'@type':'getChats',chat_list:{'@type':'chatListFolder',chat_folder_id:id},limit:20}).chat_ids,[2,3]);statuses.get(3).archived=true;assert.deepEqual(demo.handle({'@type':'getChats',chat_list:{'@type':'chatListFolder',chat_folder_id:id},limit:20}).chat_ids,[2]);
});
test('state integrated edits preserve drafts and fixed work members while a type-only folder filters actual local unread state',async t=>{
 const memory={rows:new Map(),sequence:0,async read(k){return this.rows.get(k)},async write(k,v){this.rows.set(k,v)},async token(){return (++this.sequence).toString(16).padStart(32,'0')}};
 const service=new TelegramService(new TdClient(new DemoTransport()),{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='},new ChatStore(),undefined,undefined,new FolderSubmissionJournal(memory));t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(1);service.composer.change('State_other');await service.openChat(8);service.composer.change('State_source');await service.folders.openCatalog();
 const creation=service.folderCreation;await creation.open();let scope=creation.snapshot().scope;creation.setName(scope,'未读群组');creation.setKinds(scope,true,false);await creation.review(scope);await creation.confirm(scope);assert.equal(creation.snapshot().status,'created');
 const actor=service.folderStateRules;await actor.open(5,'未读群组');scope=actor.snapshot().scope;actor.set(scope,false,true,false);await actor.review(scope);await actor.confirm(scope);assert.equal(actor.snapshot().status,'accepted');await service.folders.openFolder(5);assert.deepEqual(service.folders.snapshot().rows.map(r=>r.chatId),[2]);assert.equal(service.composer.snapshot().text,'State_source');await service.openChat(1);assert.equal(service.composer.snapshot().text,'State_other');service.setVisible(false);assert.equal(actor.snapshot().active,false);
});
