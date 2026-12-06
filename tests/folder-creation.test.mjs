import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {FolderCreation,newFolderConfiguration,validFolderCreationName} from '../entry/src/main/ets/core/FolderCreation.ts';
import {FolderSubmissionJournal} from '../entry/src/main/ets/core/FolderSubmissionJournal.ts';
import {ChatFolders} from '../entry/src/main/ets/core/ChatFolders.ts';
import {ChatStore} from '../entry/src/main/ets/core/ChatStore.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {DemoFolders} from '../entry/src/main/ets/core/DemoFolders.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
class Storage{
 rows=new Map();sequence=0;readHook;writeHook;writes=[];
 async read(k){return this.readHook?this.readHook(k):this.rows.get(k)}
 async write(k,v){this.writes.push({key:k,value:v});if(this.writeHook)return this.writeHook(k,v);this.rows.set(k,v)}
 async token(){return (++this.sequence).toString(16).padStart(32,'0')}
}
class Controlled{
 synthetic=true;owner=1000;requests=[];handlers=new Map();demo=new DemoFolders();
 start(fn){this.callback=fn}stop(){}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.handlers.has(q['@type'])){const result=this.handlers.get(q['@type'])(q);if(result===null)return;if(result!==undefined){this.respond(q,result);return}}
  if(q['@type']==='getMe'){this.respond(q,{'@type':'user',id:this.owner});return}
  const result=this.demo.handle(q,value=>this.event(value));this.respond(q,result||{'@type':'error',code:400,message:'Unexpected'});
 }
 respond(q,value){this.callback(JSON.stringify({...value,'@extra':q['@extra']}))}event(value){this.callback(JSON.stringify(value))}calls(type){return this.requests.filter(q=>q['@type']===type)}
}
async function fixture(t,{storage=new Storage(),journal=true}={}){
 const tr=new Controlled(),client=new TdClient(tr,1000),store=new ChatStore();let allowed=true,now=100000;
 const folders=new ChatFolders(client,store,()=>allowed),persistent=journal?new FolderSubmissionJournal(storage):undefined;
 const actor=new FolderCreation(client,folders,()=>allowed,persistent,()=>now);client.start();tr.event(tr.demo.update());await folders.openCatalog();
 t.after(async()=>{actor.stop();folders.stop();await client.stop()});
 return {tr,client,store,folders,actor,storage,journal:persistent,deny:()=>allowed=false,time:value=>now=value};
}
const owner={mode:'demo',userId:1000};
async function ready(s,name='新群组',groups=true,channels=false){await s.actor.open();const scope=s.actor.snapshot().scope;s.actor.setName(scope,name);s.actor.setKinds(scope,groups,channels);await s.actor.review(scope);assert.equal(s.actor.snapshot().status,'review');return scope}
async function until(fn){for(let i=0;i<200;i++){if(fn())return;await delay(1)}assert.fail('No held request')}
async function unknown(s){const scope=await ready(s,'回执未确认演示');await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');return scope}

test('creation names avoid implicit cleaning, malformed UTF-16 and names over twelve Unicode code points',()=>{
 for(const value of ['', ' ',' Name','Name ','two  spaces','a\u00a0b','a\u200db','a\nb','a'.repeat(13),'\ud800',null,12])assert.equal(validFolderCreationName(value),false);
 for(const value of ['群组 A','😀'.repeat(12),'频道'])assert.equal(validFolderCreationName(value),true);
});
test('creation config requires a nonempty type range and includes every fixed pinned-schema field',()=>{
 const folder=newFolderConfiguration('群组',true,false);assert.equal(folder.include_groups,true);assert.equal(folder.include_channels,false);assert.equal(folder.icon,null);assert.equal(folder.color_id,-1);assert.equal(folder.is_shareable,false);
 assert.deepEqual([folder.pinned_chat_ids,folder.included_chat_ids,folder.excluded_chat_ids],[[],[],[]]);assert.equal(folder.exclude_archived,false);
 assert.throws(()=>newFolderConfiguration('空',false,false));assert.throws(()=>newFolderConfiguration('群组','true',false));
});
test('creation requires a ready account-bound catalog and returns defensive catalog proof copies',async t=>{
 const s=await fixture(t),proof=s.folders.creationCatalog(1000);proof.ids.push(999);assert.equal(s.folders.creationCatalog(1000).ids.includes(999),false);assert.throws(()=>s.folders.creationCatalog(2000));
 s.tr.event({'@type':'updateChatFolders',chat_folders:[],main_chat_list_position:99,are_tags_enabled:false});await s.actor.open();assert.equal(s.actor.snapshot().status,'unavailable');assert.equal(s.tr.calls('createChatFolder').length,0);
});
test('creation has no volatile storage fallback when the native journal was not supplied',async t=>{
 const s=await fixture(t,{journal:false});await s.actor.open();assert.equal(s.actor.snapshot().status,'unavailable');assert.match(s.actor.snapshot().error,/存储不可用/);assert.equal(s.tr.calls('createChatFolder').length,0);
});
test('creation open/stage/review reads fresh limits without creating or persisting a draft',async t=>{
 const s=await fixture(t),scope=await ready(s);assert.equal(s.actor.snapshot().count,4);assert.equal(s.actor.snapshot().limit,10);assert.equal(s.tr.calls('createChatFolder').length,0);assert.equal(s.storage.writes.length,0);
 assert.ok(s.tr.calls('getOption').some(q=>q.name==='chat_folder_count_max'));assert.ok(s.tr.calls('getOption').some(q=>q.name==='chat_folder_chosen_chat_count_max'));assert.equal(s.tr.calls('getChatFolders').length,0);
 s.actor.setName(scope,'新群组');assert.equal(s.actor.snapshot().status,'review');s.actor.setKinds(scope,true,true);assert.equal(s.actor.snapshot().status,'editing');await assert.rejects(s.actor.confirm(scope));
});
test('creation typed ID and complete readback accept a default Info icon while full config remains null',async t=>{
 const s=await fixture(t),scope=await ready(s);await s.actor.confirm(scope);const state=s.actor.snapshot();assert.equal(state.status,'created');assert.equal(state.folderId,5);assert.equal(state.name,'新群组');
 const sent=s.tr.calls('createChatFolder');assert.equal(sent.length,1);assert.deepEqual(sent[0].folder,newFolderConfiguration('新群组',true,false));assert.equal(await s.journal.load(owner),undefined);assert.equal(s.tr.calls('getChatFolder').at(-1).chat_folder_id,5);
 assert.equal(s.storage.writes.length,2);const data=s.storage.writes.map(v=>v.value).join('');assert.equal(data.includes('新群组'),false);assert.equal(data.includes('include_groups'),false);await assert.rejects(s.actor.confirm(scope));
});
test('creation permits duplicate names as separate explicit IDs instead of treating a same-name folder as proof',async t=>{
 const s=await fixture(t);for(const id of [5,6]){const scope=await ready(s,'重复名称');await s.actor.confirm(scope);assert.equal(s.actor.snapshot().folderId,id)}assert.equal(s.tr.calls('createChatFolder').length,2);
});
test('creation refuses missing or malformed fresh integer options before reservation',async t=>{
 for(const raw of [{'@type':'optionValueEmpty'},{'@type':'optionValueInteger',value:'10x'},{'@type':'optionValueInteger',value:'01'},{'@type':'optionValueInteger',value:10},{'@type':'optionValueInteger',value:'9007199254740993'},{'@type':'optionValueInteger',value:'-1'}]){const s=await fixture(t);s.tr.handlers.set('getOption',()=>raw);await s.actor.open();assert.equal(s.actor.snapshot().status,'unavailable');assert.equal(s.storage.writes.length,0)}
});
test('creation zero/full quota denies a create without deriving entitlement from catalog size or Premium',async t=>{
 for(const limit of ['0','4']){const s=await fixture(t);s.tr.handlers.set('getOption',q=>q.name==='chat_folder_count_max'?{'@type':'optionValueInteger',value:limit}:undefined);await s.actor.open();assert.equal(s.actor.snapshot().status,'unavailable');assert.match(s.actor.snapshot().error,/数量上限/);assert.equal(s.tr.calls('createChatFolder').length,0)}
});
test('creation changed quota after review requires a fresh review and never reserves or dispatches',async t=>{
 const s=await fixture(t),scope=await ready(s);s.tr.handlers.set('getOption',q=>q.name==='chat_folder_count_max'?{'@type':'optionValueInteger',value:'9'}:undefined);await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'editing');assert.equal(s.storage.writes.length,0);assert.equal(s.tr.calls('createChatFolder').length,0);
});
test('creation expired or backward-clock review cannot reserve or dispatch',async t=>{
 for(const time of [160001,99999]){const s=await fixture(t),scope=await ready(s);s.time(time);await s.actor.confirm(scope);assert.equal(s.tr.calls('createChatFolder').length,0);assert.equal(s.storage.writes.length,0)}
});
test('creation account or mode change after review suppresses the mutation and old form',async t=>{
 for(const mode of [false,true]){const s=await fixture(t),scope=await ready(s);if(mode)s.tr.synthetic=false;else s.tr.owner=2000;if(mode)await assert.rejects(s.actor.confirm(scope));else await s.actor.confirm(scope);assert.equal(s.tr.calls('createChatFolder').length,0);assert.equal(s.storage.writes.length,0);if(!mode)assert.equal(s.actor.snapshot().name,'')}
});
test('creation catalog change invalidates review without automatically fetching or submitting',async t=>{
 const s=await fixture(t),scope=await ready(s),before=s.tr.requests.length;s.tr.event({...s.tr.demo.update(),are_tags_enabled:true});assert.equal(s.actor.snapshot().status,'stale');assert.equal(s.tr.requests.length,before);await assert.rejects(s.actor.confirm(scope));assert.equal(s.storage.writes.length,0);
});
test('creation locked storage on entry never becomes an empty editable form',async t=>{
 const s=await fixture(t);s.storage.readHook=()=>{throw Error('locked')};await s.actor.open();assert.equal(s.actor.snapshot().status,'unavailable');assert.equal(s.actor.snapshot().name,'');assert.equal(s.tr.calls('createChatFolder').length,0);
});
test('creation an unresolved persisted marker blocks a new form and contains no old private draft',async t=>{
 const s=await fixture(t);await s.journal.reserve(owner,1);await s.actor.open();assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.actor.snapshot().name,'');assert.equal(s.actor.snapshot().groups,false);assert.equal(s.tr.calls('createChatFolder').length,0);
});
test('creation reservation failure after commit preserves a gate but dispatches no request',async t=>{
 const s=await fixture(t),scope=await ready(s);s.storage.writeHook=(k,v)=>{s.storage.rows.set(k,v);throw Error('response lost')};await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.actor.snapshot().name,'');assert.equal(s.tr.calls('createChatFolder').length,0);s.storage.writeHook=undefined;assert.ok(await s.journal.load(owner));
});
test('creation quota or account change after durable reserve keeps the marker without dispatch',async t=>{
 for(const changed of ['quota','account']){const s=await fixture(t),scope=await ready(s);s.storage.writeHook=(k,v)=>{s.storage.rows.set(k,v);if(changed==='account')s.tr.owner=2000;else s.tr.handlers.set('getOption',q=>q.name==='chat_folder_count_max'?{'@type':'optionValueInteger',value:'4'}:undefined)};
 await s.actor.confirm(scope);assert.equal(s.tr.calls('createChatFolder').length,0);s.storage.writeHook=undefined;assert.ok(await s.journal.load(owner));}
});
test('creation requires a still-current durable token after the final fresh preflight',async t=>{
 const s=await fixture(t),scope=await ready(s);let reads=0;s.storage.readHook=k=>{const value=s.storage.rows.get(k);if(value&&JSON.parse(value).pending&&++reads===2){const doc=JSON.parse(value);doc.pending.token='f'.repeat(32);s.storage.rows.set(k,JSON.stringify(doc));return JSON.stringify(doc)}return value};await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.equal(s.tr.calls('createChatFolder').length,0);
});
test('creation wrong/old ID, generic Ok and malformed typed metadata remain unknown rather than accepted',async t=>{
 for(const patch of [{'@type':'ok'},{id:1},{id:0},{id:2147483648},{name:{'@type':'chatFolderName',text:{'@type':'formattedText',text:'Wrong',entities:[]},animate_custom_emoji:false}},{is_shareable:true},{color_id:0},{has_my_invite_links:true}]){
  const s=await fixture(t),scope=await ready(s);s.tr.handlers.set('createChatFolder',q=>({...s.tr.demo.handle(q,v=>s.tr.event(v)),...patch}));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.ok(await s.journal.load(owner));assert.equal(s.actor.snapshot().name,'');await assert.rejects(s.actor.confirm(scope));assert.equal(s.tr.calls('createChatFolder').length,1);
 }
});
test('creation full readback must match flags, lists and name metadata, not merely a same-name catalog entry',async t=>{
 for(const patch of [{include_channels:true},{included_chat_ids:[8]},{exclude_read:true},{future_rule:true},{name:{'@type':'chatFolderName',text:{'@type':'formattedText',text:'新群组',entities:[]},animate_custom_emoji:true}}]){
  const s=await fixture(t),scope=await ready(s);s.tr.handlers.set('getChatFolder',q=>({...s.tr.demo.handle(q),...patch}));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.ok(await s.journal.load(owner));
 }
});
test('creation even a matching full readback needs the exact new ID in the account-bound catalog',async t=>{
 const s=await fixture(t),scope=await ready(s);s.tr.handlers.set('createChatFolder',q=>s.tr.demo.handle(q));await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.ok(await s.journal.load(owner));
});
test('creation readback invalidated by a catalog revision cannot clear the durable marker',async t=>{
 const s=await fixture(t),scope=await ready(s);let held;s.tr.handlers.set('getChatFolder',q=>{held=q;return null});const work=s.actor.confirm(scope);await until(()=>held);s.tr.event({...s.tr.demo.update(),are_tags_enabled:true});s.tr.respond(held,s.tr.demo.handle(held));await work;assert.equal(s.actor.snapshot().status,'unconfirmed');assert.ok(await s.journal.load(owner));
});
test('creation simultaneous confirm/reopen cannot produce a second mutation and controls remain busy',async t=>{
 const s=await fixture(t),scope=await ready(s);let held;s.tr.handlers.set('createChatFolder',q=>{held=q;return null});const work=s.actor.confirm(scope);await until(()=>held);await assert.rejects(s.actor.confirm(scope));await assert.rejects(s.actor.open());s.actor.setName(scope,'Changed');assert.equal(s.actor.snapshot().name,'新群组');s.tr.respond(held,s.tr.demo.handle(held,v=>s.tr.event(v)));await work;assert.equal(s.actor.snapshot().status,'created');assert.equal(s.tr.calls('createChatFolder').length,1);
});
test('creation close/background/authorization loss before dispatch suppresses a held preflight and clears form',async t=>{
 for(const kind of ['close','background','auth']){const s=await fixture(t),scope=await ready(s);let held;s.tr.handlers.set('getMe',q=>{held=q;return null});const work=s.actor.confirm(scope);await until(()=>held);if(kind==='auth')s.tr.event({'@type':'updateAuthorizationState',authorization_state:{'@type':'authorizationStateClosed'}});else if(kind==='background'){s.deny();s.actor.suspend()}else s.actor.close(scope);s.tr.respond(held,{'@type':'user',id:1000});await work;assert.equal(s.tr.calls('createChatFolder').length,0);assert.equal(s.actor.snapshot().name,'');assert.equal(s.actor.snapshot().active,false)}
});
test('creation late receipt after close cannot publish success or clear the outstanding marker',async t=>{
 const s=await fixture(t),scope=await ready(s);let held;s.tr.handlers.set('createChatFolder',q=>{held=q;return null});const work=s.actor.confirm(scope);await until(()=>held);s.actor.close(scope);s.tr.respond(held,s.tr.demo.handle(held,v=>s.tr.event(v)));await work;assert.equal(s.actor.snapshot().active,false);assert.equal(s.actor.snapshot().name,'');assert.ok(await s.journal.load(owner));
});
test('creation clear readback failure keeps in-process recovery and never retries create automatically',async t=>{
 const s=await fixture(t),scope=await ready(s);s.storage.writeHook=(k,v)=>{if(JSON.parse(v).pending)s.storage.rows.set(k,v)};await s.actor.confirm(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.ok(await s.journal.load(owner));assert.equal(s.tr.calls('createChatFolder').length,1);await s.actor.open();assert.equal(s.actor.snapshot().status,'unconfirmed');
});
test('creation recovery is separate explicit review/confirm, keeps the directory and starts a fresh blank form',async t=>{
 const s=await fixture(t),scope=await unknown(s);await s.actor.reviewRecovery(scope);assert.equal(s.actor.snapshot().status,'recovery-review');assert.ok(await s.journal.load(owner));s.actor.cancelRecovery(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');await s.actor.reviewRecovery(scope);await s.actor.confirmRecovery(scope);assert.equal(s.actor.snapshot().status,'recovered');assert.equal(await s.journal.load(owner),undefined);assert.equal(s.tr.calls('createChatFolder').length,1);assert.equal(s.folders.creationCatalog(1000).ids.length,5);await s.actor.open();assert.equal(s.actor.snapshot().status,'editing');assert.equal(s.actor.snapshot().name,'');assert.equal(s.actor.snapshot().groups,false);
});
test('creation recovery stale token cannot clear a newer attempt and must be reviewed again',async t=>{
 const s=await fixture(t),scope=await unknown(s);await s.actor.reviewRecovery(scope);const old=await s.journal.load(owner);await s.journal.clear(owner,old);const newer=await s.journal.reserve(owner,old.createdAt);await s.actor.confirmRecovery(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');assert.deepEqual(await s.journal.load(owner),newer);await s.actor.reviewRecovery(scope);await s.actor.confirmRecovery(scope);assert.equal(s.actor.snapshot().status,'recovered');
});
test('creation recovery account, directory or time changes cannot clear a marker',async t=>{
 for(const kind of ['account','catalog','expired','backward']){const s=await fixture(t),scope=await unknown(s);await s.actor.reviewRecovery(scope);if(kind==='account')s.tr.owner=2000;else if(kind==='catalog')s.tr.event({...s.tr.demo.update(),are_tags_enabled:true});else s.time(kind==='expired'?160001:99999);
 if(kind==='catalog')await assert.rejects(s.actor.confirmRecovery(scope));else await s.actor.confirmRecovery(scope);assert.ok(await s.journal.load(owner));assert.equal(s.tr.calls('createChatFolder').length,1);}
});
test('creation a lost clear acknowledgement is an error even if actual marker removal committed',async t=>{
 const s=await fixture(t),scope=await unknown(s);await s.actor.reviewRecovery(scope);s.storage.writeHook=(k,v)=>{s.storage.rows.set(k,v);throw Error('lost clear response')};await s.actor.confirmRecovery(scope);assert.equal(s.actor.snapshot().status,'unconfirmed');s.storage.writeHook=undefined;assert.equal(await s.journal.load(owner),undefined);await s.actor.reviewRecovery(scope);await s.actor.confirmRecovery(scope);assert.equal(s.actor.snapshot().status,'recovered');
});
test('creation replacement actors read only the durable marker, never restore draft or automatically replay',async t=>{
 const s=await fixture(t),scope=await unknown(s);s.actor.stop();const replacement=new FolderCreation(s.client,s.folders,()=>true,new FolderSubmissionJournal(s.storage));t.after(()=>replacement.stop());await replacement.open();assert.equal(replacement.snapshot().status,'unconfirmed');assert.equal(replacement.snapshot().name,'');assert.equal(replacement.snapshot().groups,false);assert.equal(s.tr.calls('createChatFolder').length,1);
});
test('creation integrated synthetic success preserves ordinary drafts, members follow selected fixture types and reset is explicit',async t=>{
 const storage=new Storage(),service=new TelegramService(new TdClient(new DemoTransport()),{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='},new ChatStore(),undefined,undefined,new FolderSubmissionJournal(storage));t.after(()=>service.stop());
 await service.start();await service.loadChats();await service.openChat(1);service.composer.change('Other_kept');await service.openChat(8);service.composer.change('Source_kept');await service.folders.openCatalog();
 const scope=await ready({actor:service.folderCreation},'新群频道',true,true);await service.folderCreation.confirm(scope);assert.equal(service.folderCreation.snapshot().status,'created');await service.folders.openFolder(5);assert.deepEqual(service.folders.snapshot().rows.map(r=>r.chatId),[2,3,8,10,11,12,14,15,16,5]);assert.deepEqual(service.folders.snapshot().rules.includeKinds,['群组','频道']);assert.equal(service.composer.snapshot().text,'Source_kept');await service.openChat(1);assert.equal(service.composer.snapshot().text,'Other_kept');service.setVisible(false);assert.equal(service.folderCreation.snapshot().active,false);
});
test('creation demo permits duplicate names, uses bounded IDs and resets only synthetic folder state',()=>{
 const demo=new DemoFolders(),folder=newFolderConfiguration('Same',true,false);for(const id of [5,6]){const result=demo.handle({'@type':'createChatFolder',folder});assert.equal(result.id,id);assert.deepEqual(demo.handle({'@type':'getChatFolder',chat_folder_id:id}),folder)}demo.reset();assert.equal(demo.update().chat_folders.length,4);assert.equal(demo.handle({'@type':'getChatFolder',chat_folder_id:5})['@type'],'error');
});
