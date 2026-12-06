import test from 'node:test';
import assert from 'node:assert/strict';
import {FolderInviteLinks,decodeFolderInviteLinks,filterFolderInvites} from '../entry/src/main/ets/core/FolderInviteLinks.ts';
import {ChatFolders} from '../entry/src/main/ets/core/ChatFolders.ts';
import {ChatStore} from '../entry/src/main/ets/core/ChatStore.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {DemoFolders} from '../entry/src/main/ets/core/DemoFolders.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
const settle=async()=>{for(let i=0;i<60;i++)await Promise.resolve();};
class Probe {
 synthetic=true;owner=1000;demo=new DemoFolders();requests=[];handlers=new Map();
 start(fn){this.callback=fn;}async stop(){}event(value){this.callback(JSON.stringify(value));}respond(q,value){this.event({...value,'@extra':q['@extra']});}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);const handler=this.handlers.get(q['@type']);if(handler){const value=handler(q);if(value===null)return;if(value!==undefined){this.respond(q,value);return;}}this.respond(q,this.base(q));}
 base(q){if(q['@type']==='getMe')return {'@type':'user',id:this.owner};if(q['@type']==='getChat')return this.chat(q.chat_id);return this.demo.handle(q)||{'@type':'error',code:400,message:'PRIVATE_UNEXPECTED'};}
 chat(id){return {'@type':'chat',id,title:`Chat ${id}`,type:{'@type':'chatTypeSupergroup',supergroup_id:Math.abs(id),is_channel:false},has_protected_content:false};}
 calls(name){return this.requests.filter(q=>q['@type']===name);}
}
async function fixture(t){const tr=new Probe(),client=new TdClient(tr,2500),folders=new ChatFolders(client,new ChatStore(),()=>true),allowed={value:true},actor=new FolderInviteLinks(client,folders,()=>allowed.value);client.start();t.after(async()=>{actor.stop();folders.stop();await client.stop();assert.equal(tr.requests.some(q=>/^(create|edit|delete|join|send|openChat|viewMessages|getChatHistory)/.test(q['@type'])),false);});tr.event(tr.demo.update());await folders.openCatalog();return {tr,client,folders,actor,allowed};}
const links=(tr)=>tr.base({'@type':'getChatFolderInviteLinks',chat_folder_id:2});
const open=async s=>{await s.actor.open(2,'兴趣 · 演示');assert.equal(s.actor.snapshot().received,true,s.actor.snapshot().error);return s.actor.snapshot().scope;};

test('catalog exposes link names/counts without tokens, filters without changing complete source scope, and copies defensively',async t=>{
 const s=await fixture(t);await open(s);const state=s.actor.snapshot();assert.deepEqual(state.rows,[{scope:state.scope,key:1,name:'兴趣小组 · 演示',count:2},{scope:state.scope,key:2,name:'',count:1}]);assert.equal(JSON.stringify(state).includes('addlist'),false);assert.deepEqual(state.sources,[12,13,14,9]);
 assert.deepEqual(filterFolderInvites(state.rows,'未命名').map(row=>row.key),[2]);assert.deepEqual(filterFolderInvites(state.rows,'missing'),[]);assert.equal(filterFolderInvites(state.rows,'x'.repeat(81)).length,0);
 state.rows[0].name='forged';state.sources.length=0;assert.equal(s.actor.snapshot().rows[0].name,'兴趣小组 · 演示');assert.equal(s.actor.snapshot().sources.length,4);
});
test('explicit detail freshly rereads complete links and chats, protects even an otherwise public token, and returning removes it',async t=>{
 const s=await fixture(t),scope=await open(s);await s.actor.select(scope,1);const state=s.actor.snapshot();assert.equal(state.link,'https://t.me/addlist/HarmogramSyntheticA');assert.deepEqual(state.chats.map(row=>row.chatId),[12,14]);assert.deepEqual(state.sources,[0]);assert.equal(s.tr.calls('getChatFolderInviteLinks').length,4);
 state.chats[0].title='forged';assert.notEqual(s.actor.snapshot().chats[0].title,'forged');s.actor.list(scope);assert.equal(s.actor.snapshot().link,'');assert.deepEqual(s.actor.snapshot().chats,[]);assert.deepEqual(s.actor.snapshot().sources,[0]);await s.actor.open(2,'兴趣 · 演示');assert.deepEqual(s.actor.snapshot().sources,[0]);s.actor.close(s.actor.snapshot().scope);await s.actor.open(2,'兴趣 · 演示');assert.equal(s.actor.snapshot().sources.length,4);
});
test('a revoked or changed link is hidden instead of opening a stale token',async t=>{
 const s=await fixture(t),scope=await open(s);s.tr.handlers.set('getChatFolderInviteLinks',()=>{const value=links(s.tr);value.invite_links.shift();return value;});await s.actor.select(scope,1);assert.equal(s.actor.snapshot().received,false);assert.equal(s.actor.snapshot().link,'');assert.deepEqual(s.actor.snapshot().sources,[0]);
});
test('fresh detail binds chat identity fields beyond the displayed title and kind',async t=>{
 const s=await fixture(t),scope=await open(s);s.tr.handlers.set('getChat',q=>({...s.tr.chat(q.chat_id),type:{'@type':'chatTypeSupergroup',supergroup_id:q.chat_id+1000,is_channel:false}}));await s.actor.select(scope,1);assert.equal(s.actor.snapshot().link,'');assert.equal(s.actor.snapshot().received,false);
});
test('a protected original fixed chat outside the chosen link protects the entire catalog and filtered results',async t=>{
 const s=await fixture(t);s.tr.handlers.set('getChat',q=>({...s.tr.chat(q.chat_id),has_protected_content:q.chat_id===9}));await open(s);assert.deepEqual(s.actor.snapshot().sources,[0]);assert.equal(filterFolderInvites(s.actor.snapshot().rows,'missing').length,0);assert.deepEqual(s.actor.snapshot().sources,[0]);
});
test('unknown and secret metadata remain protected and are never treated as ordinary readable members',async t=>{
 const s=await fixture(t);s.tr.handlers.set('getChat',q=>q.chat_id===12?{'@type':'error',code:404,message:'PRIVATE_NAME'}:q.chat_id===14?{...s.tr.chat(14),type:{'@type':'chatTypeSecret',user_id:14,secret_chat_id:15}}:undefined);const scope=await open(s);assert.deepEqual(s.actor.snapshot().sources,[0]);await s.actor.select(scope,1);assert.equal(s.actor.snapshot().chats.every(row=>!row.known&&row.protected),true);assert.equal(JSON.stringify(s.actor.snapshot()).includes('PRIVATE_NAME'),false);assert.equal(s.actor.snapshot().chats[1].title,'秘密来源暂不展示');
});
test('source metadata update immediately erases a displayed token and all old private names',async t=>{
 const s=await fixture(t),scope=await open(s);await s.actor.select(scope,1);s.tr.event({'@type':'updateChatHasProtectedContent',chat_id:14,has_protected_content:true});const state=s.actor.snapshot();assert.equal(state.link,'');assert.equal(state.title,'');assert.deepEqual(state.rows,[]);assert.deepEqual(state.chats,[]);assert.deepEqual(state.sources,[0]);await assert.rejects(s.actor.select(scope,1));
});
test('catalog removal invalidates the page without relying on displayed folder members',async t=>{
 const s=await fixture(t),scope=await open(s);await s.actor.select(scope,1);const update=s.tr.demo.update();update.chat_folders=update.chat_folders.filter(info=>info.id!==2);s.tr.event(update);assert.equal(s.actor.snapshot().received,false);assert.equal(s.actor.snapshot().link,'');
});
test('an ordinary nonshareable folder is rejected before requesting its links',async t=>{
 const s=await fixture(t);await s.actor.open(1,'工作 · 演示');assert.equal(s.actor.snapshot().received,false);assert.equal(s.tr.calls('getChatFolderInviteLinks').length,0);assert.deepEqual(s.actor.snapshot().sources,[0]);
});
test('a shared folder with no links has a genuine empty result, retaining original fixed source protection',async t=>{
 const s=await fixture(t);s.tr.handlers.set('getChatFolderInviteLinks',()=>({'@type':'chatFolderInviteLinks',invite_links:[]}));const scope=await open(s);assert.deepEqual(s.actor.snapshot().rows,[]);assert.equal(s.actor.snapshot().sources.length,4);await assert.rejects(s.actor.select(scope,1));
});
test('decoder rejects duplicate URLs/IDs, spoofed hosts, controls, overlong names and unsafe IDs as whole results',()=>{
 const good={'@type':'chatFolderInviteLink',invite_link:'https://t.me/addlist/Test_Only-1',name:'',chat_ids:[-9007199254740991,1]};
 assert.equal(decodeFolderInviteLinks({'@type':'chatFolderInviteLinks',invite_links:[good]}).length,1);
 const bad=[{invite_link:'https://t.me.evil/addlist/a'},{invite_link:'https://t.me/addlist/a?x=1'},{invite_link:'tg://addlist/a'},{invite_link:'https://t.me/addlist/'+ 'x'.repeat(129)},{name:'x'.repeat(33)},{name:'hello\nworld'},{name:'x\u202ey'},{chat_ids:[1,1]},{chat_ids:['1']},{chat_ids:[0]},{chat_ids:[9007199254740992]},{chat_ids:new Array(501).fill(1)},{'@type':'wrong'}];
 for(const change of bad)assert.throws(()=>decodeFolderInviteLinks({'@type':'chatFolderInviteLinks',invite_links:[{...good,...change}]}));assert.throws(()=>decodeFolderInviteLinks({'@type':'chatFolderInviteLinks',invite_links:[good,good]}));assert.throws(()=>decodeFolderInviteLinks({'@type':'chatFolderInviteLinks',invite_links:new Array(101).fill(good)}));
});
test('complete union over 500 is refused before any chat metadata requests',async t=>{
 const s=await fixture(t);s.tr.handlers.set('getChatFolderInviteLinks',()=>({'@type':'chatFolderInviteLinks',invite_links:[{'@type':'chatFolderInviteLink',invite_link:'https://t.me/addlist/OnlySynthetic',name:'',chat_ids:Array.from({length:500},(_,i)=>1000+i)}]}));await s.actor.open(2,'兴趣 · 演示');assert.equal(s.actor.snapshot().received,false);assert.equal(s.tr.calls('getChat').length,0);
});
test('metadata batches never exceed six in-flight requests across a large complete link union',async t=>{
 const s=await fixture(t),pending=[];let max=0;s.tr.handlers.set('getChatFolderInviteLinks',()=>({'@type':'chatFolderInviteLinks',invite_links:[{'@type':'chatFolderInviteLink',invite_link:'https://t.me/addlist/OnlySynthetic',name:'',chat_ids:Array.from({length:80},(_,i)=>1000+i)}]}));s.tr.handlers.set('getChat',q=>{pending.push(q);max=Math.max(max,pending.length);return null;});
 const operation=s.actor.open(2,'兴趣 · 演示');for(let i=0;i<100;i++){await settle();if(!pending.length)break;const batch=pending.splice(0);for(const q of batch)s.tr.respond(q,s.tr.chat(q.chat_id));}await operation;assert.equal(s.actor.snapshot().received,true);assert.equal(s.tr.calls('getChat').length,84);assert.equal(max,6);
});
test('close while a response is pending clears private data and rejects every late result',async t=>{
 const s=await fixture(t),pending=[];s.tr.handlers.set('getChatFolderInviteLinks',q=>{pending.push(q);return null;});const operation=s.actor.open(2,'兴趣 · 演示');await settle();assert.equal(pending.length,1);s.actor.close(s.actor.snapshot().scope);s.tr.respond(pending[0],links(s.tr));await operation;assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().link,'');assert.deepEqual(s.actor.snapshot().rows,[]);
});
test('only one detail refresh may run and its conservative protection remains bound while pending',async t=>{
 const s=await fixture(t),scope=await open(s),pending=[];s.tr.handlers.set('getChatFolderInviteLinks',q=>{pending.push(q);return null;});const operation=s.actor.select(scope,1);await settle();await assert.rejects(s.actor.select(scope,2));assert.deepEqual(s.actor.snapshot().sources,[0]);assert.equal(s.actor.snapshot().link,'');s.tr.handlers.delete('getChatFolderInviteLinks');s.tr.respond(pending[0],links(s.tr));await operation;assert.equal(s.actor.snapshot().selected,1);
});
test('owner or transport-mode changes cannot expose a token from a previous identity',async t=>{
 const s=await fixture(t),scope=await open(s);s.tr.owner=2000;await s.actor.select(scope,1);assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().link,'');
 const b=await fixture(t),other=await open(b);await b.actor.select(other,1);b.tr.synthetic=false;await assert.rejects(b.actor.select(other,1));assert.equal(b.actor.snapshot().active,false);assert.equal(b.actor.snapshot().link,'');
});
test('continuous link changes fail a bounded initial retry without partial names or tokens',async t=>{
 const s=await fixture(t);let reads=0;s.tr.handlers.set('getChatFolderInviteLinks',()=>{const value=links(s.tr);value.invite_links[0].name=String(++reads);return value;});await s.actor.open(2,'兴趣 · 演示');assert.equal(reads,4);assert.equal(s.actor.snapshot().received,false);assert.deepEqual(s.actor.snapshot().rows,[]);assert.equal(s.actor.snapshot().link,'');
});
test('authorization loss clears a shown token and stop detaches updates',async t=>{
 const s=await fixture(t),scope=await open(s);await s.actor.select(scope,1);s.tr.event({'@type':'updateAuthorizationState',authorization_state:{'@type':'authorizationStateWaitPhoneNumber'}});assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().link,'');s.actor.stop();s.tr.event({'@type':'updateChatTitle',chat_id:12,title:'later'});await assert.rejects(s.actor.open(2,'兴趣 · 演示'));
});
test('Service-Demo integration reads existing links and backgrounding clears details without changing drafts or folder membership',async t=>{
 const client=new TdClient(new DemoTransport()),service=new TelegramService(client,{apiId:1,apiHash:'0'.repeat(32),databaseEncryptionKey:'A'.repeat(43)+'=',databaseDirectory:'/synthetic/db',filesDirectory:'/synthetic/files'});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(1);service.composer.change('Invite_other_draft');await service.openChat(4);service.composer.change('Invite_source_draft');const history=structuredClone(service.store.listMessages(4));
 await service.folders.openCatalog();await service.folders.openFolder(2);const before=service.folders.snapshot().rows.map(row=>row.chatId);await service.folderInvites.open(2,'兴趣 · 演示');const scope=service.folderInvites.snapshot().scope;assert.equal(service.folderInvites.snapshot().rows.length,2);await service.folderInvites.select(scope,2);assert.equal(service.folderInvites.snapshot().chats.length,1);assert.equal(service.folderInvites.snapshot().link,'https://t.me/addlist/HarmogramSyntheticB');service.setVisible(false);assert.equal(service.folderInvites.snapshot().active,false);assert.equal(service.folderInvites.snapshot().link,'');service.setVisible(true);await service.folders.openCatalog();await service.folders.openFolder(2);assert.deepEqual(service.folders.snapshot().rows.map(row=>row.chatId),before);assert.deepEqual(service.store.listMessages(4),history);await service.openChat(4);assert.equal(service.composer.snapshot().text,'Invite_source_draft');await service.openChat(1);assert.equal(service.composer.snapshot().text,'Invite_other_draft');
});

test('a known private chat cannot masquerade as a shareable group/channel association',async t=>{
 const s=await fixture(t);s.tr.handlers.set('getChat',q=>q.chat_id===12?{...s.tr.chat(12),type:{'@type':'chatTypePrivate',user_id:12}}:undefined);await s.actor.open(2,'兴趣 · 演示');assert.equal(s.actor.snapshot().received,false);assert.equal(s.actor.snapshot().link,'');assert.deepEqual(s.actor.snapshot().rows,[]);
});

test('rendered invite rows retain their read scope and an old row cannot select a different link after refresh',async t=>{
 const s=await fixture(t);await open(s);const old=s.actor.snapshot().rows[0];s.tr.handlers.set('getChatFolderInviteLinks',()=>{const value=links(s.tr);value.invite_links.reverse();return value;});await open(s);const next=s.actor.snapshot().rows[0];assert.notEqual(next.scope,old.scope);assert.equal(next.key,old.key);await assert.rejects(s.actor.select(old.scope,old.key));assert.equal(s.actor.snapshot().link,'');await s.actor.select(next.scope,next.key);assert.equal(s.actor.snapshot().link,'https://t.me/addlist/HarmogramSyntheticB');
});
