import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {FolderFixedChats,folderFixedEntries,filterFolderFixedRows,FOLDER_FIXED_MAX} from '../entry/src/main/ets/core/FolderFixedChats.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {ChatStore} from '../entry/src/main/ets/core/ChatStore.ts';
const copy=value=>structuredClone(value);
const folder=()=>({'@type':'chatFolder',name:{'@type':'chatFolderName',text:{'@type':'formattedText',text:'固定名单',entities:[]},animate_custom_emoji:false},icon:null,color_id:-1,is_shareable:false,pinned_chat_ids:[8],included_chat_ids:[3,1],excluded_chat_ids:[5],exclude_muted:false,exclude_read:false,exclude_archived:false,include_contacts:false,include_non_contacts:false,include_bots:false,include_groups:true,include_channels:false});
const chat=id=>({'@type':'chat',id,title:`Chat ${id}`,type:{'@type':'chatTypeBasicGroup',basic_group_id:Math.abs(id)},has_protected_content:id===5});
class Controlled {
 synthetic=true;owner=1000;value=folder();requests=[];handlers=new Map();chats=new Map([1,3,5,8].map(id=>[id,chat(id)]));
 start(fn){this.cb=fn}stop(){}event(value){this.cb(JSON.stringify(value))}respond(q,value){this.event({...value,'@extra':q['@extra']})}
 base(q){if(q['@type']==='getMe')return {'@type':'user',id:this.owner};if(q['@type']==='getChatFolder')return copy(this.value);if(q['@type']==='getChat')return copy(this.chats.get(q.chat_id)||{'@type':'error',code:404,message:'Unavailable'});return {'@type':'error',code:400,message:'Unexpected request'};}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);const f=this.handlers.get(q['@type']);if(f){const value=f(q);if(value===null)return;if(value!==undefined){this.respond(q,value);return}}this.respond(q,this.base(q));}
 calls(method){return this.requests.filter(q=>q['@type']===method)}
}
async function fixture(t){const tr=new Controlled(),client=new TdClient(tr,250);let allowed=true;const catalog={revision:1,ids:[1,2,3,4]},folders={creationCatalog(owner){if(owner!==1000)throw Error('Wrong owner');return copy(catalog)}};const actor=new FolderFixedChats(client,folders,()=>allowed);client.start();t.after(async()=>{actor.stop();await client.stop()});return {tr,client,actor,catalog,deny:()=>allowed=false};}
async function until(fn){for(let i=0;i<100;i++){if(fn())return;await delay(1)}assert.fail('Read not reached');}

test('fixed lists preserve server category order, pinned rank and exact signed safe IDs without inferring members',()=>{
 const f=folder();f.pinned_chat_ids=[-1000000000001,8];f.included_chat_ids=[3,1];const rows=folderFixedEntries(f);assert.deepEqual(rows,[{chatId:-1000000000001,kind:'pinned',rank:1},{chatId:8,kind:'pinned',rank:2},{chatId:3,kind:'included',rank:1},{chatId:1,kind:'included',rank:2},{chatId:5,kind:'excluded',rank:1}]);rows[0].chatId=99;assert.equal(f.pinned_chat_ids[0],-1000000000001);
});
test('fixed lists reject overlapping categories, malformed IDs/fields and over-cap configuration before chat reads',async t=>{
 const s=await fixture(t);for(const mutate of [f=>f.included_chat_ids.push(8),f=>f.excluded_chat_ids.push(1),f=>f.pinned_chat_ids.push(8),f=>f.included_chat_ids.push(0),f=>f.included_chat_ids.push('9'),f=>f.included_chat_ids.push(Number.MAX_SAFE_INTEGER+1),f=>{f.unknown=true},f=>f.included_chat_ids=Array.from({length:FOLDER_FIXED_MAX+1},(_,i)=>100+i)]){s.tr.value=folder();mutate(s.tr.value);await s.actor.open(1,'固定名单');assert.equal(s.actor.snapshot().received,false);assert.equal(s.actor.snapshot().rows.length,0);assert.deepEqual(s.actor.snapshot().sources,[0]);}
 assert.equal(s.tr.calls('getChat').length,0);
});
test('fixed reader publishes all three categories with exact totals and keeps protection for hidden excluded sources',async t=>{
 const s=await fixture(t);await s.actor.open(1,'固定名单');const state=s.actor.snapshot();assert.equal(state.received,true,state.error);assert.deepEqual(state.counts,{pinned:1,included:2,excluded:1});assert.deepEqual(state.rows.map(v=>v.chatId),[8,3,1,5]);assert.deepEqual(state.sources,[0]);assert.equal(state.rows.find(v=>v.chatId===5).protected,true);assert.equal(filterFolderFixedRows(state.rows,'included','Chat').length,2);assert.deepEqual(s.actor.snapshot().sources,[0]);
 assert.ok(s.tr.requests.every(q=>['getMe','getChatFolder','getChat'].includes(q['@type'])));
});
test('filter combines category and visible title/ID while preserving order and independent row copies',async t=>{
 const s=await fixture(t);await s.actor.open(1,'固定名单');const rows=s.actor.snapshot().rows;assert.deepEqual(filterFolderFixedRows(rows,'all','CHAT').map(v=>v.chatId),[8,3,1,5]);assert.deepEqual(filterFolderFixedRows(rows,'included','1').map(v=>v.chatId),[1]);assert.deepEqual(filterFolderFixedRows(rows,'pinned','Chat 1'),[]);assert.deepEqual(filterFolderFixedRows(rows,'excluded',''),[rows[3]]);const filtered=filterFolderFixedRows(rows,'all','');filtered[0].title='changed';assert.equal(rows[0].title,'Chat 8');
 for(const [kind,query]of [['bad',''],['all','x'.repeat(81)],['all',null]])assert.deepEqual(filterFolderFixedRows(rows,kind,query),[]);
});
test('complete empty fixed configuration is known empty and releases member-source protection for own metadata',async t=>{
 const s=await fixture(t);for(const key of ['pinned_chat_ids','included_chat_ids','excluded_chat_ids'])s.tr.value[key]=[];await s.actor.open(1,'固定名单');const state=s.actor.snapshot();assert.equal(state.received,true);assert.deepEqual(state.rows,[]);assert.deepEqual(state.sources,[]);assert.deepEqual(state.counts,{pinned:0,included:0,excluded:0});assert.equal(s.tr.calls('getChat').length,0);assert.equal(state.title,'固定名单');
});
test('shared folder fixed configuration is readable without enabling an edit or sharing request',async t=>{
 const s=await fixture(t);s.tr.value.is_shareable=true;await s.actor.open(2,'固定名单');assert.equal(s.actor.snapshot().received,true);assert.equal(s.actor.snapshot().shared,true);assert.equal(s.tr.calls('editChatFolder').length,0);assert.equal(s.tr.calls('getChatFolderInviteLinks').length,0);
});
test('a missing chat becomes a source-protected placeholder instead of leaking error text or inventing membership',async t=>{
 const s=await fixture(t);s.tr.chats.delete(3);await s.actor.open(1,'固定名单');const state=s.actor.snapshot(),row=state.rows.find(v=>v.chatId===3);assert.equal(state.received,true);assert.equal(row.known,false);assert.equal(row.title,'会话暂无法读取');assert.equal(row.kind,'included');assert.deepEqual(state.sources,[0]);assert.equal(filterFolderFixedRows(state.rows,'all','Unavailable').length,0);
});
test('wrong target, missing protection, invalid names and unknown chat kinds never expose a raw title',async t=>{
 for(const changes of [{id:99},{has_protected_content:undefined},{title:'Private\nname'},{title:''},{type:{'@type':'chatTypeFuture'}},{type:{'@type':'chatTypeSupergroup',supergroup_id:8}}]){const s=await fixture(t);s.tr.chats.set(8,{...chat(8),...changes});await s.actor.open(1,'固定名单');const state=s.actor.snapshot(),row=state.rows.find(v=>v.chatId===8);assert.equal(row.known,false);assert.equal(row.title,'会话暂无法读取');assert.deepEqual(state.sources,[0]);}
});
test('secret configured targets stay read-only and protected even if the generic chat protection flag is false',async t=>{
 const s=await fixture(t);s.tr.chats.set(8,{...chat(8),type:{'@type':'chatTypeSecret',secret_chat_id:80,user_id:1000},has_protected_content:false});await s.actor.open(1,'固定名单');const row=s.actor.snapshot().rows[0];assert.equal(row.chatKind,'secret');assert.equal(row.known,true);assert.equal(row.protected,true);assert.deepEqual(s.actor.snapshot().sources,[0]);assert.equal(s.tr.calls('getChatHistory').length,0);
});
test('a fully public list binds all exact configured sources, not only the visible selected category',async t=>{
 const s=await fixture(t);s.tr.chats.get(5).has_protected_content=false;await s.actor.open(1,'固定名单');assert.deepEqual(s.actor.snapshot().sources,[8,3,1,5]);filterFolderFixedRows(s.actor.snapshot().rows,'pinned','nomatch');assert.deepEqual(s.actor.snapshot().sources,[8,3,1,5]);
});
test('snapshot mutation cannot change nested counts, rows or privacy sources used by the reader',async t=>{
 const s=await fixture(t);await s.actor.open(1,'固定名单');const state=s.actor.snapshot();state.counts.excluded=0;state.rows[0].title='changed';state.rows.splice(1);state.sources.length=0;const next=s.actor.snapshot();assert.equal(next.counts.excluded,1);assert.equal(next.rows.length,4);assert.equal(next.rows[0].title,'Chat 8');assert.deepEqual(next.sources,[0]);
});
test('a first getChat cache update retries the read-only snapshot once and never publishes partial names',async t=>{
 const s=await fixture(t);let emitted=false,publications=[];s.actor.subscribe(()=>publications.push(s.actor.snapshot()));s.tr.handlers.set('getChat',q=>{if(q.chat_id===8&&!emitted){emitted=true;s.tr.chats.get(8).title='New name';s.tr.chats.get(8).has_protected_content=true;s.tr.event({'@type':'updateNewChat',chat:s.tr.chats.get(8)})}return s.tr.base(q)});await s.actor.open(1,'固定名单');assert.equal(s.actor.snapshot().received,true,s.actor.snapshot().error);assert.equal(s.actor.snapshot().rows[0].title,'New name');assert.equal(s.tr.calls('getChatFolder').length,4);assert.equal(publications.filter(v=>v.received).length,1);assert.ok(publications.filter(v=>!v.received).every(v=>v.rows.length===0&&v.sources.includes(0)));assert.deepEqual(s.actor.snapshot().sources,[0]);
});
test('continued source changes exhaust one read-only retry and stay conservative instead of looping or showing stale names',async t=>{
 const s=await fixture(t);s.tr.handlers.set('getChat',q=>{if(q.chat_id===8)s.tr.event({'@type':'updateChatTitle',chat_id:8,title:'Changing'});return s.tr.base(q)});await s.actor.open(1,'固定名单');assert.equal(s.actor.snapshot().received,false);assert.deepEqual(s.actor.snapshot().rows,[]);assert.deepEqual(s.actor.snapshot().sources,[0]);assert.equal(s.tr.calls('getChatFolder').length,4);assert.match(s.actor.snapshot().error,/持续变化/);
});
test('configuration change without a catalog event is caught by full folder reread before metadata publication',async t=>{
 const s=await fixture(t);let calls=0;s.tr.handlers.set('getChatFolder',()=>{if(++calls%2===0){const f=folder();f.excluded_chat_ids=[];return f}return folder()});await s.actor.open(1,'固定名单');assert.equal(s.actor.snapshot().received,false);assert.equal(s.actor.snapshot().rows.length,0);assert.equal(calls,4);assert.equal(s.tr.calls('editChatFolder').length,0);
});
test('folder removal, changed expected name and unknown complete configuration cannot be read as an old target',async t=>{
 const s=await fixture(t);s.catalog.ids=[2,3];await s.actor.open(1,'固定名单');assert.equal(s.actor.snapshot().received,false);assert.equal(s.tr.calls('getChatFolder').length,0);s.catalog.ids=[1,2,3];await s.actor.open(1,'旧名称');assert.equal(s.actor.snapshot().received,false);assert.match(s.actor.snapshot().error,/名称已变化/);assert.equal(s.tr.calls('getChat').length,0);
});
test('metadata source and catalog events clear previously published names while unrelated chats and message bodies are ignored',async t=>{
 const s=await fixture(t);await s.actor.open(1,'固定名单');for(const update of [{'@type':'updateChatTitle',chat_id:99,title:'unrelated'},{'@type':'updateMessageContent',chat_id:8,message_id:1,new_content:{'@type':'messageText'}}])s.tr.event(update);assert.equal(s.actor.snapshot().rows.length,4);s.tr.event({'@type':'updateChatHasProtectedContent',chat_id:8,has_protected_content:true});assert.equal(s.actor.snapshot().received,false);assert.equal(s.actor.snapshot().rows.length,0);assert.deepEqual(s.actor.snapshot().sources,[0]);await s.actor.open(1,'固定名单');s.tr.event({'@type':'updateChatFolders',chat_folders:[]});assert.equal(s.actor.snapshot().title,'');assert.equal(s.actor.snapshot().received,false);
});
test('fixed chat requests are bounded to six concurrent reads and retain original category order after responses reorder',async t=>{
 const s=await fixture(t);s.tr.value.pinned_chat_ids=[1];s.tr.value.included_chat_ids=Array.from({length:12},(_,i)=>i+2);s.tr.value.excluded_chat_ids=[];for(let id=1;id<=13;id++)s.tr.chats.set(id,chat(id));const held=[];s.tr.handlers.set('getChat',q=>{held.push(q);return null});const work=s.actor.open(1,'固定名单');await until(()=>held.length===6);assert.equal(s.tr.calls('getChat').length,6);for(const q of held.slice(0,6).reverse())s.tr.respond(q,s.tr.base(q));await until(()=>held.length===12);assert.equal(s.tr.calls('getChat').length,12);for(const q of held.slice(6,12).reverse())s.tr.respond(q,s.tr.base(q));await until(()=>held.length===13);s.tr.respond(held[12],s.tr.base(held[12]));await work;assert.deepEqual(s.actor.snapshot().rows.map(v=>v.chatId),Array.from({length:13},(_,i)=>i+1));
});
test('close during a held batch prevents a late read from restoring any prior name or privacy source',async t=>{
 const s=await fixture(t),held=[];s.tr.handlers.set('getChat',q=>{held.push(q);return null});const work=s.actor.open(1,'固定名单');await until(()=>held.length===4);const scope=s.actor.snapshot().scope;s.actor.close(scope);for(const q of held)s.tr.respond(q,s.tr.base(q));await work;assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().rows.length,0);assert.deepEqual(s.actor.snapshot().sources,[]);
});
test('newer open wins over late old results and account loss or mode change never publishes cached names',async t=>{
 const s=await fixture(t);let held;s.tr.handlers.set('getChatFolder',q=>{if(!held){held=q;return null}});const old=s.actor.open(1,'固定名单');await until(()=>held);const current=s.actor.open(2,'固定名单');await current;s.tr.respond(held,folder());await old;assert.equal(s.actor.snapshot().folderId,2);assert.equal(s.actor.snapshot().received,true);
 const other=await fixture(t);let accountCalls=0;other.tr.handlers.set('getMe',()=>({'@type':'user',id:++accountCalls>1?2000:1000}));await other.actor.open(1,'固定名单');assert.equal(other.actor.snapshot().active,false);assert.equal(other.actor.snapshot().rows.length,0);
 const mode=await fixture(t);mode.tr.handlers.set('getChat',q=>{mode.tr.synthetic=false;return mode.tr.base(q)});await mode.actor.open(1,'固定名单');assert.equal(mode.actor.snapshot().received,false);assert.equal(mode.actor.snapshot().rows.length,0);
});
test('invalid IDs, expired scope and authorization suspension do not initiate a metadata or mutation request',async t=>{
 const s=await fixture(t);for(const value of [0,-1,1.5,2147483648,'1'])await assert.rejects(s.actor.open(value,'固定名单'));assert.equal(s.tr.requests.length,0);await s.actor.open(1,'固定名单');s.tr.event({'@type':'updateAuthorizationState',authorization_state:{'@type':'authorizationStateLoggingOut'}});assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().title,'');s.deny();await assert.rejects(s.actor.open(1,'固定名单'));assert.equal(s.tr.calls('editChatFolder').length,0);
});
const config={apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='};
test('actual Demo shared folder has valid fixed-only configuration and preserves independently read members, history and two drafts',async t=>{
 const client=new TdClient(new DemoTransport()),service=new TelegramService(client,config,new ChatStore()),actor=service.folderFixed;t.after(async()=>{actor.stop();await service.stop()});await service.start();await service.loadChats();await service.openChat(1);service.composer.change('Fixed_other');await service.openChat(3);service.composer.change('Fixed_source');const history=copy(service.store.listMessages(3));await service.folders.openCatalog();await service.folders.openFolder(2);const parent=service.folders.snapshot();await actor.open(2,'兴趣 · 演示');const state=actor.snapshot();assert.equal(state.received,true,state.error);assert.deepEqual(state.counts,{pinned:0,included:4,excluded:0});assert.ok(state.rows.some(v=>v.chatId===12&&v.kind==='included'&&v.title==='投票与测验 · 演示'));assert.equal(parent.rows.some(v=>v.chatId===2),false);assert.deepEqual(service.folders.snapshot().rows,parent.rows);assert.deepEqual(service.store.listMessages(3),history);assert.equal(service.composer.snapshot().text,'Fixed_source');await service.openChat(1);assert.equal(service.composer.snapshot().text,'Fixed_other');
});
test('actual Demo protected and empty configured lists keep distinct protection and known-empty semantics',async t=>{
 const client=new TdClient(new DemoTransport()),service=new TelegramService(client,config),actor=service.folderFixed;t.after(async()=>{actor.stop();await service.stop()});await service.start();await service.folders.openCatalog();await actor.open(3,'保护内容 · 演示');assert.equal(actor.snapshot().received,true,actor.snapshot().error);assert.deepEqual(actor.snapshot().sources,[0]);assert.ok(actor.snapshot().rows.some(v=>v.chatId===5&&v.protected));await actor.open(4,'空文件夹 · 演示');assert.equal(actor.snapshot().received,true,actor.snapshot().error);assert.equal(actor.snapshot().rows.length,0);assert.deepEqual(actor.snapshot().sources,[]);service.setVisible(false);assert.equal(actor.snapshot().active,false);assert.equal(actor.snapshot().title,'');
});
