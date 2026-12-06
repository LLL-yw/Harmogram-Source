import test from 'node:test';
import assert from 'node:assert/strict';
import { FolderFixedAdding } from '../entry/src/main/ets/core/FolderFixedAdding.ts';
import { ChatFolders } from '../entry/src/main/ets/core/ChatFolders.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { DemoFolders } from '../entry/src/main/ets/core/DemoFolders.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
const config={apiId:1,apiHash:'0'.repeat(32),databaseEncryptionKey:'A'.repeat(43)+'=',databaseDirectory:'/synthetic/db',filesDirectory:'/synthetic/files'};
const settle=async()=>{for(let i=0;i<60;i++)await Promise.resolve();};
class Probe {
 synthetic=true;owner=1000;demo=new DemoFolders();requests=[];handlers=new Map();folder;
 start(fn){this.callback=fn;}async stop(){}event(v){this.callback(JSON.stringify(v));}respond(q,v){this.event({...v,'@extra':q['@extra']});}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);const handler=this.handlers.get(q['@type']);if(handler){const v=handler(q);if(v===null)return;if(v!==undefined){this.respond(q,v);return;}}this.respond(q,this.base(q));}
 base(q){if(q['@type']==='getMe')return {'@type':'user',id:this.owner};if(q['@type']==='getChat')return this.chat(q.chat_id);
  if(q['@type']==='getChatFolder'&&this.folder)return structuredClone(this.folder);
  if(q['@type']==='editChatFolder'){this.folder=structuredClone(q.folder);this.event(this.demo.update());return this.demo.update().chat_folders.find(v=>v.id===q.chat_folder_id);}
  return this.demo.handle(q,v=>this.event(v))||{'@type':'error',code:400,message:'PRIVATE_UNEXPECTED'};}
 chat(id){return {'@type':'chat',id,title:`Chat ${id}`,type:{'@type':'chatTypePrivate',user_id:id>0?id:1001},has_protected_content:id===5,positions:[{list:{'@type':id===92?'chatListArchive':'chatListMain'},order:'1000',is_pinned:false}]};}
 calls(name){return this.requests.filter(q=>q['@type']===name);}
}
async function fixture(t){const tr=new Probe(),client=new TdClient(tr,1500),store=new ChatStore(),clock={now:10000};client.start();const folders=new ChatFolders(client,store,()=>true),actor=new FolderFixedAdding(client,folders,store,()=>true,()=>clock.now);
 for(const id of [90,91,5])store.apply({'@type':'updateNewChat',chat:{...tr.chat(id),positions:[{list:{'@type':'chatListMain'},order:String(1000-id),is_pinned:false}]}});
 store.apply({'@type':'updateNewChat',chat:{...tr.chat(92),positions:[{list:{'@type':'chatListArchive'},order:'1000',is_pinned:false}]}});
 t.after(async()=>{actor.stop();folders.stop();await client.stop();});tr.event(tr.demo.update());await folders.openCatalog();return {tr,client,store,folders,actor,clock};}
async function staged(t,kind='included'){const s=await fixture(t);await s.actor.open(1,'工作 · 演示');const scope=s.actor.snapshot().scope;s.actor.select(scope,90);s.actor.set(scope,kind);await s.actor.review(scope);assert.equal(s.actor.snapshot().status,'review',s.actor.snapshot().error);return {...s,scope};}

test('chooser binds only current loaded range, excludes configured IDs and protects all candidates independent of query',async t=>{
 const s=await fixture(t);await s.actor.open(1,'工作 · 演示');const state=s.actor.snapshot();assert.equal(state.status,'editing',state.error);assert.deepEqual(state.rows.map(r=>r.chatId).sort((a,b)=>a-b),[5,90,91]);assert.deepEqual(state.sources,[0]);
 assert.equal(s.tr.calls('getChat').some(q=>q.chat_id===92),false);for(const id of [1,3,8,92,999,'90'])assert.throws(()=>s.actor.select(state.scope,id));assert.equal(s.tr.calls('editChatFolder').length,0);
 const copy=s.actor.snapshot();copy.rows[0].title='forged';copy.sources.length=0;assert.notEqual(s.actor.snapshot().rows[0].title,'forged');assert.deepEqual(s.actor.snapshot().sources,[0]);
});
test('switching to archive creates a new scope and only fresh archived candidates',async t=>{
 const s=await fixture(t);await s.actor.open(1,'工作 · 演示');const old=s.actor.snapshot().scope;await s.actor.open(1,'工作 · 演示','archive');const state=s.actor.snapshot();assert.ok(state.scope>old);assert.deepEqual(state.rows.map(r=>r.chatId),[92]);assert.equal(state.sources.includes(0),false);assert.throws(()=>s.actor.select(old,90));assert.throws(()=>s.actor.select(state.scope,90));
});
test('choice, position and review are read-only and cancel preserves complete configuration',async t=>{
 const s=await staged(t,'pinned'),before=structuredClone(s.tr.demo.handle({'@type':'getChatFolder',chat_folder_id:1}));s.actor.edit(s.scope);assert.equal(s.actor.snapshot().status,'editing');await assert.rejects(s.actor.confirm(s.scope));s.actor.chooseAgain(s.scope);assert.equal(s.actor.snapshot().chatId,0);assert.equal(s.tr.calls('editChatFolder').length,0);s.actor.close(s.scope);assert.equal(s.actor.snapshot().title,'');assert.deepEqual(s.tr.demo.handle({'@type':'getChatFolder',chat_folder_id:1}),before);
});
for(const kind of ['pinned','included','excluded'])test(`one confirmed ${kind} addition preserves every other configuration field`,async t=>{
 const s=await staged(t,kind),before=s.tr.demo.handle({'@type':'getChatFolder',chat_folder_id:1});await s.actor.confirm(s.scope);assert.equal(s.actor.snapshot().status,'accepted',s.actor.snapshot().error);const q=s.tr.calls('editChatFolder')[0];assert.deepEqual(q.folder,{...before,[`${kind}_chat_ids`]:before[`${kind}_chat_ids`].concat(90)});await assert.rejects(s.actor.confirm(s.scope));assert.equal(s.tr.calls('editChatFolder').length,1);
 assert.equal(s.tr.requests.some(q=>['sendMessage','openChat','viewMessages','getChatHistory','leaveChat','createPrivateChat','createNewSupergroupChat'].includes(q['@type'])),false);
});
test('a target already added by another operation cannot be confirmed again',async t=>{
 const s=await staged(t);s.tr.folder=s.tr.demo.handle({'@type':'getChatFolder',chat_folder_id:1});s.tr.folder.included_chat_ids.push(90);await s.actor.confirm(s.scope);assert.equal(s.actor.snapshot().status,'stale');assert.equal(s.tr.calls('editChatFolder').length,0);
});
test('shared folder cannot expose a writable chooser',async t=>{const s=await fixture(t);await s.actor.open(2,'兴趣 · 演示');assert.equal(s.actor.snapshot().status,'unavailable');assert.equal(s.actor.snapshot().rows.length,0);assert.equal(s.tr.calls('editChatFolder').length,0);});
test('secret, unknown and malformed candidate metadata never become selectable',async t=>{
 const s=await fixture(t);s.tr.handlers.set('getChat',q=>q.chat_id===90?{...s.tr.chat(90),type:{'@type':'chatTypeSecret',secret_chat_id:1,user_id:90}}:q.chat_id===91?{...s.tr.chat(91),has_protected_content:undefined}:undefined);
 await s.actor.open(1,'工作 · 演示');assert.equal(s.actor.snapshot().status,'editing');assert.deepEqual(s.actor.snapshot().rows.map(r=>r.chatId),[5]);assert.equal(s.actor.snapshot().skipped,2);assert.deepEqual(s.actor.snapshot().sources,[0]);assert.throws(()=>s.actor.select(s.actor.snapshot().scope,90));
});
test('unknown original fixed identity refuses the whole operation',async t=>{const s=await fixture(t);s.tr.handlers.set('getChat',q=>q.chat_id===8?{...s.tr.chat(8),type:{'@type':'unknown'}}:undefined);await s.actor.open(1,'工作 · 演示');assert.equal(s.actor.snapshot().status,'unavailable');assert.deepEqual(s.actor.snapshot().sources,[0]);});
test('typed limit cannot be silently coerced or ignored',async t=>{
 const s=await fixture(t);s.tr.handlers.set('getOption',q=>q.name==='chat_folder_chosen_chat_count_max'?{'@type':'optionValueInteger',value:100}:undefined);await s.actor.open(1,'工作 · 演示');assert.equal(s.actor.snapshot().status,'unavailable');
});
test('reaching the chosen limit rejects review before a mutation',async t=>{
 const s=await fixture(t);s.tr.handlers.set('getOption',q=>q.name==='chat_folder_chosen_chat_count_max'?{'@type':'optionValueInteger',value:'3'}:undefined);await s.actor.open(1,'工作 · 演示');const scope=s.actor.snapshot().scope;s.actor.select(scope,90);await assert.rejects(s.actor.review(scope));assert.equal(s.tr.calls('editChatFolder').length,0);
});
test('candidate metadata update invalidates the selection and conservatively hides names immediately',async t=>{
 const s=await staged(t);s.tr.event({'@type':'updateChatHasProtectedContent',chat_id:90,has_protected_content:true});assert.equal(s.actor.snapshot().status,'stale');assert.equal(s.actor.snapshot().targetTitle,'');assert.equal(s.actor.snapshot().rows.length,0);assert.deepEqual(s.actor.snapshot().sources,[0]);await assert.rejects(s.actor.confirm(s.scope));
});
test('selected chat leaving the loaded range is rejected by a fresh check even without a client event',async t=>{
 const s=await staged(t);s.store.apply({'@type':'updateChatPosition',chat_id:90,position:{list:{'@type':'chatListMain'},order:'0',is_pinned:false}});await s.actor.confirm(s.scope);assert.equal(s.actor.snapshot().status,'stale');assert.equal(s.tr.calls('editChatFolder').length,0);
});
test('fresh metadata cannot certify stale cached list membership',async t=>{
 const s=await staged(t);s.tr.handlers.set('getChat',q=>q.chat_id===90?{...s.tr.chat(90),positions:[{list:{'@type':'chatListArchive'},order:'500'}]}:undefined);await s.actor.confirm(s.scope);assert.equal(s.actor.snapshot().status,'stale');assert.equal(s.tr.calls('editChatFolder').length,0);
});
test('a folder-position update from the accepted mutation is distinct from source main/archive membership',async t=>{
 const s=await staged(t);s.tr.handlers.set('editChatFolder',q=>{s.tr.event({'@type':'updateChatPosition',chat_id:90,position:{list:{'@type':'chatListFolder',chat_folder_id:1},order:'9000',is_pinned:false}});return s.tr.base(q);});await s.actor.confirm(s.scope);assert.equal(s.actor.snapshot().status,'accepted',s.actor.snapshot().error);
});
test('another owner invalidates private picker state and prevents dispatch',async t=>{const s=await staged(t);s.tr.owner=2000;await s.actor.confirm(s.scope);assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().targetTitle,'');assert.equal(s.tr.calls('editChatFolder').length,0);});
test('expired or reversed confirmation clocks refuse submission',async t=>{const s=await staged(t);s.clock.now+=60001;await s.actor.confirm(s.scope);assert.equal(s.actor.snapshot().status,'stale');assert.equal(s.tr.calls('editChatFolder').length,0);});
test('a malformed acknowledgement is unconfirmed and is never automatically replayed',async t=>{
 const s=await staged(t);s.tr.handlers.set('editChatFolder',()=>({'@type':'ok'}));await s.actor.confirm(s.scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.deepEqual(s.actor.snapshot().sources,[0]);await assert.rejects(s.actor.confirm(s.scope));assert.equal(s.tr.calls('editChatFolder').length,1);
});
test('complete readback rejects changes to unrelated configuration',async t=>{
 const s=await staged(t);s.tr.handlers.set('editChatFolder',q=>{const r=s.tr.base(q);s.tr.folder.color_id=5;return r;});await s.actor.confirm(s.scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.tr.calls('editChatFolder').length,1);
});
test('late mutation acknowledgement after close cannot restore old names or accepted state',async t=>{
 const s=await staged(t);let pending;s.tr.handlers.set('editChatFolder',q=>{pending=q;return null;});const work=s.actor.confirm(s.scope);await settle();assert.ok(pending);s.actor.close(s.scope);s.tr.respond(pending,s.tr.base(pending));await work;assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().title,'');
});
test('a metadata update during dispatch keeps sources protected and prevents a false confirmed result',async t=>{
 const s=await staged(t);let pending;s.tr.handlers.set('editChatFolder',q=>{pending=q;return null;});const work=s.actor.confirm(s.scope);await settle();assert.ok(pending);s.tr.event({'@type':'updateChatTitle',chat_id:90,title:'Changed'});assert.deepEqual(s.actor.snapshot().sources,[0]);assert.equal(s.actor.snapshot().targetTitle,'');s.tr.respond(pending,s.tr.base(pending));await work;assert.equal(s.actor.snapshot().status,'unconfirmed');
});
test('chooser reads at most 200 loaded candidates with at most six metadata requests in flight',async t=>{
 const s=await fixture(t);for(let id=200;id<450;id++)s.store.apply({'@type':'updateNewChat',chat:{...s.tr.chat(id),positions:[{list:{'@type':'chatListMain'},order:String(100000-id),is_pinned:false}]}});
 let active=0,max=0;s.tr.handlers.set('getChat',q=>{active++;max=Math.max(max,active);queueMicrotask(()=>{active--;s.tr.respond(q,s.tr.chat(q.chat_id));});return null;});await s.actor.open(1,'工作 · 演示');assert.equal(s.actor.snapshot().limited,true);assert.equal(s.actor.snapshot().rows.length,200);assert.ok(max<=6);assert.equal(s.tr.calls('getChat').some(q=>q.chat_id===449),false);
});
test('actual service adds an archived existing chat without changing two drafts, history or main/archive placement',async t=>{
 const service=new TelegramService(new TdClient(new DemoTransport()),config);t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(1);service.composer.change('Addition_other_draft');await service.openChat(4);service.composer.change('Addition_source_draft');const history=structuredClone(service.store.listMessages(4));await service.archive.set(4,true);await service.archive.load();await service.folders.openCatalog();
 const actor=service.folderFixedAdding;await actor.open(4,'空文件夹 · 演示','archive');const scope=actor.snapshot().scope;assert.deepEqual(actor.snapshot().rows.map(r=>r.chatId),[4]);actor.select(scope,4);actor.set(scope,'pinned');await actor.review(scope);await actor.confirm(scope);assert.equal(actor.snapshot().status,'accepted',actor.snapshot().error);
 await service.folderFixed.open(4,'空文件夹 · 演示');assert.deepEqual(service.folderFixed.snapshot().rows.map(r=>[r.chatId,r.kind,r.rank]),[[4,'pinned',1]]);await service.folders.restore(4);assert.deepEqual(service.folders.snapshot().rows.map(r=>r.chatId),[4]);assert.deepEqual(service.store.listMessages(4),history);assert.equal(service.composer.snapshot().text,'Addition_source_draft');assert.ok(service.store.listChats('','archive').some(c=>c.id===4));assert.equal(service.store.listChats().some(c=>c.id===4),false);await service.openChat(1);assert.equal(service.composer.snapshot().text,'Addition_other_draft');
});
test('application suspension clears private new-target state and rejects stale operations',async t=>{
 const service=new TelegramService(new TdClient(new DemoTransport()),config);t.after(()=>service.stop());await service.start();await service.loadChats();await service.folders.openCatalog();await service.folderFixedAdding.open(1,'工作 · 演示');const scope=service.folderFixedAdding.snapshot().scope;service.folderFixedAdding.select(scope,4);service.setVisible(false);assert.equal(service.folderFixedAdding.snapshot().active,false);assert.deepEqual(service.folderFixedAdding.snapshot().rows,[]);assert.throws(()=>service.folderFixedAdding.select(scope,4));
});
test('synthetic folder server cannot invent a public-discovery or unknown chat as a new listed member',()=>{
 for(const id of [6,7,999]){const demo=new DemoFolders(),before=demo.handle({'@type':'getChatFolder',chat_folder_id:1}),folder={...before,included_chat_ids:before.included_chat_ids.concat(id)};const result=demo.handle({'@type':'editChatFolder',chat_folder_id:1,folder});assert.equal(result['@type'],'error');assert.deepEqual(demo.handle({'@type':'getChatFolder',chat_folder_id:1}),before);}
});
