import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {ChatFolders,decodeFolderInfo} from '../entry/src/main/ets/core/ChatFolders.ts';
import {ChatStore} from '../entry/src/main/ets/core/ChatStore.ts';
import {DemoFolders} from '../entry/src/main/ets/core/DemoFolders.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {ContentProtection} from '../entry/src/main/ets/core/ContentProtection.ts';
import {ContentWindowPolicy} from '../entry/src/main/ets/core/ContentWindowPolicy.ts';
class Controlled extends DemoTransport {
 requests=[];handlers=new Map();callback;
 start(fn){this.callback=fn;super.start(fn)}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.handlers.has(q['@type'])){const r=this.handlers.get(q['@type'])(q);if(r===null)return;if(r!==undefined){this.respond(q,r);return}}super.send(payload)}
 respond(q,value){this.callback(JSON.stringify({...value,'@extra':q['@extra']}))}
 event(value){this.callback(JSON.stringify(value))}
 calls(type){return this.requests.filter(q=>q['@type']===type)}
}
const catalog=()=>new DemoFolders().update();
const raw=(id=8,folder=1,extra={})=>({'@type':'chat',id,title:`Chat_${id}`,type:{'@type':'chatTypeBasicGroup',basic_group_id:id},has_protected_content:false,unread_count:0,is_marked_as_unread:false,positions:[{'@type':'chatPosition',list:{'@type':'chatListFolder',chat_folder_id:folder},order:'9223372036854775807',is_pinned:false}],...extra});
async function fixture(t){const transport=new Controlled(),client=new TdClient(transport,1200),service=new TelegramService(client,{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.folders.openCatalog();return {transport,client,service,folders:service.folders,store:service.store}}
async function until(check){for(let i=0;i<150;i++){if(check())return;await delay(1)}assert.fail('Request was not dispatched')}
test('catalog decoder requires a typed name, exact positive int32 and explicit sharing flag',()=>{
 const good=catalog().chat_folders[0];assert.equal(decodeFolderInfo(good).name,'兴趣 · 演示');for(const patch of [{id:0},{id:-1},{id:1.5},{id:2147483648},{is_shareable:undefined},{name:{text:{text:'Untyped'}}},{name:{'@type':'chatFolderName',text:{'@type':'formattedText',text:'Bad\nName'}}}])assert.equal(decodeFolderInfo({...good,...patch}),undefined);assert.equal(decodeFolderInfo({...good,color_id:99}).color,-1);
});
test('catalog preserves server order and sharing metadata without inventing getChatFolders',async t=>{
 const s=await fixture(t);assert.deepEqual(s.folders.snapshot().folders.map(f=>f.id),[2,1,3,4]);assert.equal(s.folders.snapshot().folders[0].shared,true);assert.equal(s.transport.calls('getChatFolders').length,0);assert.equal(s.folders.snapshot().received,true);
});
test('an unsynchronized catalog differs from a valid empty catalog',async t=>{
 const tr=new Controlled(),client=new TdClient(tr,1200),actor=new ChatFolders(client,new ChatStore(),()=>true);t.after(async()=>{actor.stop();await client.stop()});await client.start();await actor.openCatalog();assert.match(actor.snapshot().error,/尚未同步/);tr.event({...catalog(),chat_folders:[],main_chat_list_position:0});await actor.openCatalog();assert.equal(actor.snapshot().received,true);assert.deepEqual(actor.snapshot().folders,[]);assert.equal(actor.snapshot().error,'');
});
test('invalid duplicate or malformed folder catalogs clear prior public directory',async t=>{
 const s=await fixture(t);for(const patch of [{chat_folders:[catalog().chat_folders[0],catalog().chat_folders[0]]},{main_chat_list_position:99},{are_tags_enabled:undefined},{chat_folders:new Array(101).fill(catalog().chat_folders[0])}]){s.transport.event({...catalog(),...patch});await s.folders.openCatalog();assert.equal(s.folders.snapshot().received,false);assert.equal(s.folders.snapshot().folders.length,0);assert.match(s.folders.snapshot().error,/无效/)}
});
test('folder membership comes only from its independent loadChats/getChats list and keeps returned order',async t=>{
 const s=await fixture(t),before=s.service.chatsExhausted;await s.folders.openFolder(1);assert.deepEqual(s.folders.snapshot().rows.map(r=>r.chatId),[8,3,1]);assert.equal(s.folders.snapshot().rows[0].pinned,true);assert.equal(s.folders.snapshot().rows[0].order,'9007199254742003');assert.equal(s.service.chatsExhausted,before);assert.deepEqual(s.transport.calls('getChats').at(-1).chat_list,{'@type':'chatListFolder',chat_folder_id:1});assert.equal(s.folders.snapshot().exhausted,false);
});
test('short pages do not imply exhaustion and explicit loadChats 404 proves end',async t=>{
 const s=await fixture(t);await s.folders.openFolder(1);assert.equal(s.folders.snapshot().exhausted,false);await s.folders.more(s.folders.snapshot().scope);assert.equal(s.folders.snapshot().exhausted,true);assert.deepEqual(s.folders.snapshot().rows.map(r=>r.chatId),[8,3,1]);assert.equal(s.transport.calls('getChats').at(-1).limit,40);
});
test('an empty folder is independent of nonempty Main and uses explicit exhaustion',async t=>{
 const s=await fixture(t);assert.ok(s.store.listChats().length);await s.folders.openFolder(4);assert.deepEqual(s.folders.snapshot().rows,[]);assert.equal(s.folders.snapshot().exhausted,true);assert.equal(s.folders.snapshot().error,'');
});
test('wrong folder configuration readback cannot publish members',async t=>{
 const s=await fixture(t);s.transport.handlers.set('getChatFolder',()=>({'@type':'chatFolder',name:catalog().chat_folders[0].name,is_shareable:true}));await s.folders.openFolder(1);assert.deepEqual(s.folders.snapshot().rows,[]);assert.match(s.folders.snapshot().error,/资料已变化/);assert.equal(s.transport.calls('getChats').length,0);
});
test('duplicate, zero, unsafe or over-limit chat IDs invalidate the entire folder page',async t=>{
 const s=await fixture(t);for(const ids of [[8,8],[0],[9007199254740992],['8'],new Array(21).fill(8)]){s.transport.handlers.set('getChats',()=>({'@type':'chats',chat_ids:ids}));await s.folders.openFolder(1);assert.equal(s.folders.snapshot().rows.length,0);assert.match(s.folders.snapshot().error,/列表无效/)}
});
test('every row requires exactly one positive lossless matching folder position',async t=>{
 const s=await fixture(t);s.transport.handlers.set('getChats',()=>({'@type':'chats',chat_ids:[8]}));for(const positions of [[],raw(8,2).positions,[...raw().positions,...raw().positions],[{...raw().positions[0],order:'0'}],[{...raw().positions[0],order:'-1'}],[{...raw().positions[0],order:9007199254740992}],[{...raw().positions[0],order:'9223372036854775808'}],[{...raw().positions[0],is_pinned:undefined}]]){s.transport.handlers.set('getChat',()=>raw(8,1,{positions}));await s.folders.openFolder(1);assert.equal(s.folders.snapshot().rows.length,0);assert.match(s.folders.snapshot().error,/位置无法确认/)}s.transport.handlers.set('getChat',()=>raw());await s.folders.openFolder(1);assert.equal(s.folders.snapshot().rows[0].order,'9223372036854775807');
});
test('unknown protection, malformed identity, title or unread count never produce a row',async t=>{
 const s=await fixture(t);s.transport.handlers.set('getChats',()=>({'@type':'chats',chat_ids:[8]}));for(const patch of [{id:9},{title:''},{type:{'@type':'chatTypeSupergroup'}},{has_protected_content:undefined},{unread_count:-1},{unread_count:'0'}]){s.transport.handlers.set('getChat',()=>raw(8,1,patch));await s.folders.openFolder(1);assert.equal(s.folders.snapshot().rows.length,0);assert.match(s.folders.snapshot().error,/资料暂无法确认/)}
});
test('getChat failure blocks the full page rather than silently dropping a member',async t=>{
 const s=await fixture(t);s.transport.handlers.set('getChat',q=>q.chat_id===3?{'@type':'error',code:500,message:'Read failed'}:undefined);await s.folders.openFolder(1);assert.deepEqual(s.folders.snapshot().rows,[]);assert.match(s.folders.snapshot().error,/Read failed/);
});
test('membership is not guessed from Main, included IDs or folder rule flags',async t=>{
 const s=await fixture(t);s.transport.handlers.set('getChats',()=>({'@type':'chats',chat_ids:[]}));await s.folders.openFolder(1);assert.deepEqual(s.folders.snapshot().rows,[]);assert.equal(s.folders.snapshot().exhausted,false);
});
test('target navigation refreshes owner and membership before returning an exact loaded chat',async t=>{
 const s=await fixture(t);await s.folders.openFolder(1);const before=s.transport.calls('getMe').length;assert.equal(await s.folders.target(s.folders.snapshot().scope,8),8);assert.equal(s.transport.calls('getMe').length,before+1);assert.equal(s.transport.calls('getChat').at(-1).chat_id,8);await assert.rejects(s.folders.target(s.folders.snapshot().scope,2));
});
test('a removed target clears stale rows and rejects navigation without openChat',async t=>{
 const s=await fixture(t);await s.folders.openFolder(1);s.transport.handlers.set('getChat',()=>raw(8,2));await assert.rejects(s.folders.target(s.folders.snapshot().scope,8));assert.deepEqual(s.folders.snapshot().rows,[]);assert.equal(s.transport.calls('openChat').length,0);
});
test('secret chats remain metadata-only and cannot become a normal target',async t=>{
 const s=await fixture(t);s.transport.handlers.set('getChats',()=>({'@type':'chats',chat_ids:[8]}));s.transport.handlers.set('getChat',()=>raw(8,1,{type:{'@type':'chatTypeSecret',secret_chat_id:2,user_id:1001}}));await s.folders.openFolder(1);assert.equal(s.folders.snapshot().rows[0].kind,'secret');await assert.rejects(s.folders.target(s.folders.snapshot().scope,8));
});
test('fresh identity changes close old folder names and require a new catalog update',async t=>{
 const s=await fixture(t);await s.folders.openFolder(1);s.transport.handlers.set('getMe',()=>({'@type':'user',id:2000}));await assert.rejects(s.folders.target(s.folders.snapshot().scope,8));assert.equal(s.folders.snapshot().active,false);assert.deepEqual(s.folders.snapshot().folders,[]);await s.folders.openCatalog();assert.equal(s.folders.snapshot().received,false);assert.match(s.folders.snapshot().error,/尚未同步/);
});
test('failed or unsafe fresh account identity closes a previously bound folder',async t=>{
 for(const result of [{'@type':'user',id:0},{'@type':'user',id:9007199254740992},{'@type':'error',code:500,message:'Unknown account'}]){const s=await fixture(t);await s.folders.openFolder(1);s.transport.handlers.set('getMe',()=>result);await assert.rejects(s.folders.target(s.folders.snapshot().scope,8));assert.equal(s.folders.snapshot().active,false);assert.equal(s.folders.snapshot().rows.length,0)}
});
test('authorization loss forgets catalog and background cancels late folder reads',async t=>{
 const s=await fixture(t);let held;s.transport.handlers.set('getChats',q=>{held=q;return null});const read=s.folders.openFolder(1);await until(()=>held);s.service.setVisible(false);s.transport.respond(held,{'@type':'chats',chat_ids:[8]});await read;assert.equal(s.folders.snapshot().active,false);s.service.setVisible(true);s.transport.event({'@type':'updateAuthorizationState',authorization_state:{'@type':'authorizationStateWaitPhoneNumber'}});assert.equal(s.folders.snapshot().folders.length,0);await assert.rejects(s.folders.openCatalog());
});
test('closing or stopping the page suppresses held getChat publication',async t=>{
 for(const stop of [false,true]){const s=await fixture(t);let held;s.transport.handlers.set('getChat',q=>{if(q.chat_id===8){held=q;return null}});const work=s.folders.openFolder(1);await until(()=>held);if(stop)s.folders.stop();else s.folders.close(s.folders.snapshot().scope);s.transport.respond(held,raw());await work;assert.equal(s.folders.snapshot().active,false);assert.equal(s.folders.snapshot().rows.length,0)}
});
test('position changes during getChats or per-chat read reject stale snapshots',async t=>{
 for(const stage of ['getChats','getChat']){const s=await fixture(t);let held;s.transport.handlers.set(stage,q=>{if(stage==='getChats'||q.chat_id===8){held=q;return null}});const work=s.folders.openFolder(1);await until(()=>held);s.transport.event({'@type':'updateChatPosition',chat_id:8,position:{...raw().positions[0],order:'0'}});s.transport.respond(held,stage==='getChats'?{'@type':'chats',chat_ids:[8]}:raw());await work;assert.equal(s.folders.snapshot().rows.length,0);assert.match(s.folders.snapshot().error,/位置已变化/)}
});
test('position updates emitted by the requested loadChats are included before the read barrier',async t=>{
 const s=await fixture(t);s.transport.handlers.set('getChats',()=>({'@type':'chats',chat_ids:[8,3,1]}));s.transport.handlers.set('loadChats',q=>{if(q.chat_list?.['@type']==='chatListFolder'){s.transport.event({'@type':'updateChatPosition',chat_id:8,position:raw().positions[0]});return {'@type':'ok'}}});await s.folders.openFolder(1);assert.equal(s.folders.snapshot().rows.length,3);assert.equal(s.folders.snapshot().error,'');
});
test('live title or protection updates during row reads cannot be overwritten by a late snapshot',async t=>{
 for(const type of ['updateChatTitle','updateChatHasProtectedContent','updateNewChat']){const s=await fixture(t);let held;s.transport.handlers.set('getChat',q=>{if(q.chat_id===8){held=q;return null}});const work=s.folders.openFolder(1);await until(()=>held);s.transport.event(type==='updateNewChat'?{'@type':type,chat:raw(8,1,{title:'Live_title',has_protected_content:true})}:{'@type':type,chat_id:8,title:'Live_title',has_protected_content:true});s.transport.respond(held,raw());await work;assert.equal(s.folders.snapshot().rows.length,0);if(type!=='updateChatTitle')assert.equal(s.store.getChat(8).hasProtectedContent,true);if(type!=='updateChatHasProtectedContent')assert.equal(s.store.getChat(8).title,'Live_title')}
});
test('active critical row changes invalidate immediately without automatic network reload',async t=>{
 const s=await fixture(t);await s.folders.openFolder(1);const count=s.transport.requests.length;s.transport.event({'@type':'updateChatReadInbox',chat_id:8,last_read_inbox_message_id:1,unread_count:0});assert.equal(s.folders.snapshot().rows.length,0);assert.match(s.folders.snapshot().error,/重新读取/);assert.equal(s.transport.requests.length,count);
});
test('catalog revision changes cancel the old folder read and return to directory',async t=>{
 const s=await fixture(t);let held;s.transport.handlers.set('getChats',q=>{held=q;return null});const work=s.folders.openFolder(1);await until(()=>held);const update=catalog();update.chat_folders[1].name.text.text='Renamed';s.transport.event(update);s.transport.respond(held,{'@type':'chats',chat_ids:[8]});await work;assert.equal(s.folders.snapshot().folderId,0);assert.equal(s.folders.snapshot().folders[1].name,'Renamed');assert.deepEqual(s.folders.snapshot().rows,[]);
});
test('unrelated Main positions and other chat metadata do not invalidate folder membership',async t=>{
 const s=await fixture(t);await s.folders.openFolder(1);s.transport.event({'@type':'updateChatPosition',chat_id:8,position:{'@type':'chatPosition',list:{'@type':'chatListMain'},order:'9',is_pinned:false}});s.transport.event({'@type':'updateChatTitle',chat_id:2,title:'Other_chat'});assert.equal(s.folders.snapshot().rows.length,3);assert.equal(s.folders.snapshot().error,'');
});
test('100-chat bound is independent of exhaustion and per-chat concurrency stays at four',async t=>{
 const s=await fixture(t);s.transport.handlers.set('loadChats',q=>q.chat_list?.['@type']==='chatListFolder'?{'@type':'ok'}:undefined);s.transport.handlers.set('getChats',q=>({'@type':'chats',chat_ids:Array.from({length:q.limit},(_,i)=>100+i)}));let active=0,max=0;const held=[];s.transport.handlers.set('getChat',q=>{held.push(q);max=Math.max(max,++active);setTimeout(()=>{--active;s.transport.respond(q,raw(q.chat_id))},2);return null});await s.folders.openFolder(1);for(let i=0;i<4;i++)await s.folders.more(s.folders.snapshot().scope);assert.equal(s.folders.snapshot().rows.length,100);assert.equal(s.folders.snapshot().limited,true);assert.equal(s.folders.snapshot().exhausted,false);assert.ok(max<=4);await assert.rejects(s.folders.more(s.folders.snapshot().scope));
});
test('public snapshots are defensive and do not mutate private catalog or next rows',async t=>{
 const s=await fixture(t);const snap=s.folders.snapshot();snap.folders[0].name='Tampered';snap.folders.splice(1);await s.folders.openFolder(1);const page=s.folders.snapshot();page.rows[0].title='Tampered';assert.notEqual(s.folders.snapshot().rows[0].title,'Tampered');assert.equal(s.folders.snapshot().folders.length,4);
});
test('folder browsing and target confirmation preserve two normal drafts and reply',async t=>{
 const s=await fixture(t);await s.service.openChat(1);s.service.composer.change('Folder_other');await s.service.openChat(8);s.service.composer.change('Folder_source');s.service.composer.reply(s.store.listMessages(8)[0]);const before=s.service.composer.snapshot();await s.folders.openFolder(2);await s.folders.target(s.folders.snapshot().scope,12);assert.equal(s.service.composer.snapshot().text,before.text);assert.equal(s.service.composer.snapshot().replyId,before.replyId);s.folders.close(s.folders.snapshot().scope);await s.service.openChat(1);assert.equal(s.service.composer.snapshot().text,'Folder_other');assert.equal(s.transport.calls('sendMessage').length,0);
});
test('folder cache retains existing message preview and privacy follows each actual loaded source',async t=>{
 const s=await fixture(t),preview=s.store.getChat(8).preview;await s.folders.openFolder(1);assert.equal(s.store.getChat(8).preview,preview);const policy=new ContentWindowPolicy(),content=new ContentProtection(s.store,policy),scope=content.open();t.after(()=>content.stop());scope.update(s.folders.snapshot().rows.map(r=>r.chatId));assert.equal(content.snapshot().required,false);await s.folders.openFolder(3);scope.update(s.folders.snapshot().rows.map(r=>r.chatId));assert.equal(content.snapshot().required,true);await s.folders.openCatalog();scope.update([]);assert.equal(content.snapshot().required,false);
});
test('read-only folder flow emits no folder management, message send or chat mutation RPC',async t=>{
 const s=await fixture(t);for(const id of [1,2,3,4])await s.folders.openFolder(id);const allowed=new Set(['getMe','getChatFolder','loadChats','getChats','getChat']);const from=s.transport.requests.findIndex(q=>q['@type']==='getChatFolder');assert.ok(s.transport.requests.slice(from).every(q=>allowed.has(q['@type'])));assert.equal(s.transport.calls('createChatFolder').length,0);assert.equal(s.transport.calls('editChatFolder').length,0);
});
test('restoring a folder rereads catalog identity and exact membership instead of retaining cached rows',async t=>{
 const s=await fixture(t);await s.folders.openFolder(1);s.folders.close(s.folders.snapshot().scope);const before=s.transport.calls('getMe').length;await s.folders.restore(1);assert.equal(s.folders.snapshot().folderId,1);assert.deepEqual(s.folders.snapshot().rows.map(r=>r.chatId),[8,3,1]);assert.equal(s.transport.calls('getMe').length,before+2);assert.equal(s.transport.calls('getChats').at(-1).limit,20);
});
test('a deleted or invisible return folder stays in the fresh directory without guessing a target',async t=>{
 const s=await fixture(t),before=s.transport.calls('getChatFolder').length;const update=catalog();update.chat_folders=update.chat_folders.filter(f=>f.id!==1);s.transport.event(update);await s.folders.restore(1);assert.equal(s.folders.snapshot().folderId,0);assert.match(s.folders.snapshot().error,/已删除或不可见/);assert.equal(s.transport.calls('getChatFolder').length,before);assert.equal(s.folders.snapshot().folders.some(f=>f.id===1),false);
});
test('invalid return IDs fail before any network read',async t=>{
 const s=await fixture(t),before=s.transport.requests.length;for(const id of [0,-1,1.5,'1',2147483648])await assert.rejects(s.folders.restore(id));assert.equal(s.transport.requests.length,before);
});
test('closing while a restore identity request is pending cannot reopen a folder later',async t=>{
 const s=await fixture(t);let held;s.transport.handlers.set('getMe',q=>{held=q;return null});const before=s.transport.calls('getChatFolder').length,work=s.folders.restore(1);await until(()=>held);s.folders.close(s.folders.snapshot().scope);s.transport.respond(held,{'@type':'user',id:1000});await work;assert.equal(s.folders.snapshot().active,false);assert.equal(s.transport.calls('getChatFolder').length,before);
});
test('background and stop during restore do not dispatch a late folder page read',async t=>{
 for(const stop of [false,true]){const s=await fixture(t);let held;s.transport.handlers.set('getMe',q=>{held=q;return null});const before=s.transport.calls('getChatFolder').length,work=s.folders.restore(1);await until(()=>held);if(stop)s.folders.stop();else s.service.setVisible(false);s.transport.respond(held,{'@type':'user',id:1000});await work;assert.equal(s.folders.snapshot().active,false);assert.equal(s.transport.calls('getChatFolder').length,before)}
});
test('catalog replacement during restore cancels automatic selection of the previous folder',async t=>{
 const s=await fixture(t);let held;s.transport.handlers.set('getMe',q=>{held=q;return null});const work=s.folders.restore(1);await until(()=>held);const update=catalog();update.chat_folders[1].name.text.text='Fresh_directory';s.transport.event(update);s.transport.respond(held,{'@type':'user',id:1000});await work;assert.equal(s.folders.snapshot().folderId,0);assert.equal(s.folders.snapshot().folders[1].name,'Fresh_directory');assert.equal(s.transport.calls('getChatFolder').length,0);
});
test('return restoration with a changed account forgets the previous directory completely',async t=>{
 const s=await fixture(t);s.transport.handlers.set('getMe',()=>({'@type':'user',id:2000}));await s.folders.restore(1);assert.equal(s.folders.snapshot().active,false);assert.deepEqual(s.folders.snapshot().folders,[]);assert.equal(s.transport.calls('getChatFolder').length,0);
});
test('a valid but empty restored directory cannot turn an old folder ID into a new scope',async t=>{
 const s=await fixture(t);s.transport.event({...catalog(),chat_folders:[],main_chat_list_position:0});await s.folders.restore(1);assert.equal(s.folders.snapshot().received,true);assert.equal(s.folders.snapshot().folderId,0);assert.match(s.folders.snapshot().error,/已删除或不可见/);
});
