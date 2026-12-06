import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {FolderDeletion} from '../entry/src/main/ets/core/FolderDeletion.ts';
import {FolderSubmissionJournal} from '../entry/src/main/ets/core/FolderSubmissionJournal.ts';
import {ChatFolders} from '../entry/src/main/ets/core/ChatFolders.ts';
import {ChatStore} from '../entry/src/main/ets/core/ChatStore.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {DemoFolders} from '../entry/src/main/ets/core/DemoFolders.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
class Controlled{
 synthetic=true;owner=1000;demo=new DemoFolders();requests=[];handlers=new Map();
 start(fn){this.callback=fn}stop(){}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.handlers.has(q['@type'])){const result=this.handlers.get(q['@type'])(q);if(result===null)return;if(result!==undefined){this.respond(q,result);return}}if(q['@type']==='getMe'){this.respond(q,{'@type':'user',id:this.owner});return}this.respond(q,this.demo.handle(q,v=>this.event(v))||{'@type':'error',code:400,message:'Unexpected'})}
 respond(q,value){this.callback(JSON.stringify({...value,'@extra':q['@extra']}))}event(value){this.callback(JSON.stringify(value))}calls(type){return this.requests.filter(q=>q['@type']===type)}
}
async function fixture(t){const tr=new Controlled(),client=new TdClient(tr,1000),store=new ChatStore();let allowed=true,now=100000;const folders=new ChatFolders(client,store,()=>allowed),actor=new FolderDeletion(client,folders,()=>allowed,()=>now);client.start();tr.event(tr.demo.update());await folders.openCatalog();t.after(async()=>{actor.stop();folders.stop();await client.stop()});return {tr,client,folders,actor,deny:()=>allowed=false,time:value=>now=value}}
async function ready(s,id=1,title='工作 · 演示'){await s.actor.open(id,title);const scope=s.actor.snapshot().scope;await s.actor.review(scope);assert.equal(s.actor.snapshot().status,'review');return scope}
async function until(fn){for(let i=0;i<200;i++){if(fn())return;await delay(1)}assert.fail('No held request')}

test('folder removal open/review does not mutate and cancelling review retains original metadata',async t=>{
 const s=await fixture(t),scope=await ready(s);assert.equal(s.tr.calls('deleteChatFolder').length,0);assert.equal(s.actor.snapshot().title,'工作 · 演示');assert.equal(s.actor.snapshot().rules.pinned,1);s.actor.cancelReview(scope);assert.equal(s.actor.snapshot().status,'ready');await assert.rejects(s.actor.confirm(scope));assert.equal(s.tr.calls('deleteChatFolder').length,0);
});
test('folder removal confirms a fixed ID with an empty leave vector and verifies every other ID/order retained',async t=>{
 const s=await fixture(t),before=s.folders.creationCatalog(1000).ids,scope=await ready(s);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'removed');assert.deepEqual(s.folders.creationCatalog(1000).ids,before.filter(id=>id!==1));
 const request=s.tr.calls('deleteChatFolder')[0];assert.equal(request.chat_folder_id,1);assert.deepEqual(request.leave_chat_ids,[]);assert.equal(s.tr.calls('deleteChatFolder').length,1);for(const method of ['leaveChat','deleteMessages','deleteChatHistory','addChatToList','createChatFolder'])assert.equal(s.tr.calls(method).length,0);await assert.rejects(s.actor.confirm(scope));
});
test('folder removal supports an intentionally empty nonshared folder without reusing it as a create template',async t=>{
 const s=await fixture(t),scope=await ready(s,4,'空文件夹 · 演示');await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'removed');assert.deepEqual(s.folders.creationCatalog(1000).ids,[2,1,3]);
});
test('folder removal refuses shared folders and exposes no mutable plan',async t=>{
 const s=await fixture(t);await s.actor.open(2,'兴趣 · 演示');assert.equal(s.actor.snapshot().status,'unavailable');assert.match(s.actor.snapshot().error,/共享文件夹/);await assert.rejects(s.actor.review(s.actor.snapshot().scope));assert.equal(s.tr.calls('deleteChatFolder').length,0);
});
test('folder removal validates exact catalog source and original name before presenting a plan',async t=>{
 const s=await fixture(t);for(const id of [0,-1,1.5,'1',2147483648])await assert.rejects(s.actor.open(id,'工作 · 演示'));await s.actor.open(99,'不存在');assert.equal(s.actor.snapshot().status,'unavailable');await s.actor.open(1,'Wrong');assert.equal(s.actor.snapshot().status,'unavailable');assert.equal(s.tr.calls('deleteChatFolder').length,0);
});
test('folder removal unknown fields or malformed complete configuration fail closed',async t=>{
 for(const patch of [{future_rule:true},{included_chat_ids:[1,1]},{exclude_read:'false'}]){const s=await fixture(t);s.tr.handlers.set('getChatFolder',q=>({...s.tr.demo.handle(q),...patch}));await s.actor.open(1,'工作 · 演示');assert.equal(s.actor.snapshot().status,'unavailable');assert.equal(s.tr.calls('deleteChatFolder').length,0)}
});
test('folder removal all original configuration changes after review invalidate the old plan',async t=>{
 for(const patch of [{include_channels:true},{included_chat_ids:[3,1,9]},{exclude_read:true},{color_id:6},{is_shareable:true},{name:{'@type':'chatFolderName',text:{'@type':'formattedText',text:'Changed',entities:[]},animate_custom_emoji:false}}]){const s=await fixture(t),scope=await ready(s);s.tr.handlers.set('getChatFolder',q=>({...s.tr.demo.handle(q),...patch}));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'stale');assert.equal(s.tr.calls('deleteChatFolder').length,0)}
});
test('folder removal expired or backward-clock confirmation cannot dispatch',async t=>{
 for(const time of [160001,99999]){const s=await fixture(t),scope=await ready(s);s.time(time);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'stale');assert.equal(s.tr.calls('deleteChatFolder').length,0)}
});
test('folder removal account change closes old metadata and mode switch cannot mutate',async t=>{
 for(const kind of ['account','mode']){const s=await fixture(t),scope=await ready(s);if(kind==='account')s.tr.owner=2000;else s.tr.synthetic=false;if(kind==='mode')await assert.rejects(s.actor.confirm(scope));else await s.actor.confirm(scope);assert.equal(s.tr.calls('deleteChatFolder').length,0);if(kind==='account')assert.equal(s.actor.snapshot().title,'')}
});
test('folder removal catalog events invalidate review without automatically refreshing or deleting',async t=>{
 const s=await fixture(t),scope=await ready(s),before=s.tr.requests.length;s.tr.event(s.tr.demo.update());assert.equal(s.actor.snapshot().status,'stale');assert.equal(s.tr.requests.length,before);await assert.rejects(s.actor.confirm(scope));assert.equal(s.tr.calls('deleteChatFolder').length,0);
});
test('folder removal Ok without a matching catalog absence is not proof of removal',async t=>{
 const s=await fixture(t),scope=await ready(s);s.tr.handlers.set('deleteChatFolder',()=>({'@type':'ok'}));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.ok(s.folders.creationCatalog(1000).ids.includes(1));await assert.rejects(s.actor.confirm(scope));assert.equal(s.tr.calls('deleteChatFolder').length,1);
});
test('folder removal malformed receipt remains unknown even if the directory actually changed',async t=>{
 const s=await fixture(t),scope=await ready(s);s.tr.handlers.set('deleteChatFolder',q=>{s.tr.demo.handle(q,v=>s.tr.event(v));return {'@type':'chatFolderInfo',id:1}});await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.folders.creationCatalog(1000).ids.includes(1),false);assert.match(s.actor.snapshot().error,/不会自动重试/);
});
test('folder removal refuses a catalog that also removes or reorders other IDs',async t=>{
 for(const reorder of [false,true]){const s=await fixture(t),scope=await ready(s);s.tr.handlers.set('deleteChatFolder',q=>{s.tr.demo.handle(q,()=>{});const update=s.tr.demo.update();update.chat_folders=reorder?update.chat_folders.slice().reverse():update.chat_folders.filter(info=>info.id!==3);s.tr.event(update);return {'@type':'ok'}});await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed')}
});
test('folder removal a catalog update during final account barrier prevents a stale success claim',async t=>{
 const s=await fixture(t),scope=await ready(s);let held;s.tr.handlers.set('getMe',q=>{if(s.tr.calls('deleteChatFolder').length){held=q;return null}});const work=s.actor.confirm(scope);await until(()=>held);s.tr.event(s.tr.demo.update());s.tr.respond(held,{'@type':'user',id:1000});await work;assert.equal(s.actor.snapshot().status,'unconfirmed');
});
test('folder removal duplicate confirmations/reopens cannot dispatch another request while one is pending',async t=>{
 const s=await fixture(t),scope=await ready(s);let held;s.tr.handlers.set('deleteChatFolder',q=>{held=q;return null});const work=s.actor.confirm(scope);await until(()=>held);await assert.rejects(s.actor.confirm(scope));await assert.rejects(s.actor.open(1,'工作 · 演示'));s.tr.respond(held,s.tr.demo.handle(held,v=>s.tr.event(v)));await work;assert.equal(s.actor.snapshot().status,'removed');assert.equal(s.tr.calls('deleteChatFolder').length,1);
});
test('folder removal background/authorization/close during preflight suppresses mutation and clears private metadata',async t=>{
 for(const kind of ['background','auth','close']){const s=await fixture(t),scope=await ready(s);let held;s.tr.handlers.set('getChatFolder',q=>{held=q;return null});const work=s.actor.confirm(scope);await until(()=>held);if(kind==='auth')s.tr.event({'@type':'updateAuthorizationState',authorization_state:{'@type':'authorizationStateClosed'}});else if(kind==='background'){s.deny();s.actor.suspend()}else s.actor.close(scope);s.tr.respond(held,s.tr.demo.handle(held));await work;assert.equal(s.tr.calls('deleteChatFolder').length,0);assert.equal(s.actor.snapshot().title,'')}
});
test('folder removal late receipt after close cannot republish success',async t=>{
 const s=await fixture(t),scope=await ready(s);let held;s.tr.handlers.set('deleteChatFolder',q=>{held=q;return null});const work=s.actor.confirm(scope);await until(()=>held);s.actor.close(scope);s.tr.respond(held,s.tr.demo.handle(held,v=>s.tr.event(v)));await work;assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().title,'');
});
test('folder removal synthetic adapter refuses any nonempty leave vector and preserves independent member lists',()=>{
 const demo=new DemoFolders(),before=demo.update();assert.equal(demo.handle({'@type':'deleteChatFolder',chat_folder_id:1,leave_chat_ids:[8]})['@type'],'error');assert.deepEqual(demo.update(),before);assert.equal(demo.handle({'@type':'deleteChatFolder',chat_folder_id:2,leave_chat_ids:[]})['@type'],'error');assert.equal(demo.handle({'@type':'deleteChatFolder',chat_folder_id:1,leave_chat_ids:[]})['@type'],'ok');demo.handle({'@type':'loadChats',chat_list:{'@type':'chatListFolder',chat_folder_id:3}});assert.deepEqual(demo.handle({'@type':'getChats',chat_list:{'@type':'chatListFolder',chat_folder_id:3},limit:20}).chat_ids,[5,2]);demo.reset();assert.equal(demo.update().chat_folders.length,4);
});
test('folder removal synthetic creation IDs are never reused after deleting a newly created folder',async t=>{
 const s=await fixture(t);const folder={...s.tr.demo.handle({'@type':'getChatFolder',chat_folder_id:1}),icon:null,color_id:-1,pinned_chat_ids:[],included_chat_ids:[]};const five=s.tr.demo.handle({'@type':'createChatFolder',folder},v=>s.tr.event(v));assert.equal(five.id,5);const scope=await ready(s,5,'工作 · 演示');await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'removed');assert.equal(s.tr.demo.handle({'@type':'createChatFolder',folder}).id,6);
});
test('folder removal integrated normal/unknown samples preserve chats, messages, positions and ordinary drafts',async t=>{
 const storage={rows:new Map(),sequence:0,async read(k){return this.rows.get(k)},async write(k,v){this.rows.set(k,v)},async token(){return (++this.sequence).toString(16).padStart(32,'0')}};
 const service=new TelegramService(new TdClient(new DemoTransport()),{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='},new ChatStore(),undefined,undefined,new FolderSubmissionJournal(storage));t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(1);service.composer.change('Delete_other');await service.openChat(8);service.composer.change('Delete_source');await service.folders.openCatalog();const before=service.store.listMessages(8).map(m=>m.id),beforeChat=service.store.getChat(8),position=[beforeChat.order,beforeChat.archiveOrder,beforeChat.isPinned,beforeChat.archivePinned,beforeChat.kind,beforeChat.peerId];
 const deletion=service.folderDeletion;let scope=await ready({actor:deletion});await deletion.confirm(scope);assert.equal(deletion.snapshot().status,'removed');assert.deepEqual(service.store.listMessages(8).map(m=>m.id),before);const afterChat=service.store.getChat(8);assert.deepEqual([afterChat.order,afterChat.archiveOrder,afterChat.isPinned,afterChat.archivePinned,afterChat.kind,afterChat.peerId],position);await service.folders.openFolder(3);assert.deepEqual(service.folders.snapshot().rows.map(r=>r.chatId),[5,2]);assert.equal(service.composer.snapshot().text,'Delete_source');await service.openChat(1);assert.equal(service.composer.snapshot().text,'Delete_other');
 const creation=service.folderCreation;await creation.open();scope=creation.snapshot().scope;creation.setName(scope,'移除回执演示');creation.setKinds(scope,true,false);await creation.review(scope);await creation.confirm(scope);assert.equal(creation.snapshot().folderId,5);scope=await ready({actor:deletion},5,'移除回执演示');await deletion.confirm(scope);assert.equal(deletion.snapshot().status,'unconfirmed');assert.equal(service.folders.creationCatalog(1000).ids.includes(5),false);service.setVisible(false);assert.equal(deletion.snapshot().active,false);
});

