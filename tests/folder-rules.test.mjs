import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {decodeFolderRules} from '../entry/src/main/ets/core/FolderRules.ts';
import {DemoFolders} from '../entry/src/main/ets/core/DemoFolders.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
const raw=(id=1)=>new DemoFolders().handle({'@type':'getChatFolder',chat_folder_id:id});
class Controlled extends DemoTransport {
 requests=[];handlers=new Map();callback;
 start(fn){this.callback=fn;super.start(fn)}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.handlers.has(q['@type'])){const r=this.handlers.get(q['@type'])(q);if(r===null)return;if(r!==undefined){this.respond(q,r);return}}super.send(payload)}
 respond(q,r){this.callback(JSON.stringify({...r,'@extra':q['@extra']}))}
 event(r){this.callback(JSON.stringify(r))}
}
async function fixture(t){const tr=new Controlled(),client=new TdClient(tr,1200),service=new TelegramService(client,{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.folders.openCatalog();return {tr,service,folders:service.folders}}
async function until(check){for(let i=0;i<150;i++){if(check())return;await delay(1)}assert.fail('Read was not dispatched')}
test('known folder rules preserve separate fixed counts and typed inclusion/exclusion flags',()=>{
 assert.deepEqual(decodeFolderRules(raw()),{pinned:1,included:2,excluded:0,includeKinds:['群组'],excludeKinds:[]});assert.deepEqual(decodeFolderRules(raw(2)),{pinned:0,included:4,excluded:0,includeKinds:[],excludeKinds:[]});
});
test('every missing or nonboolean rule flag leaves the descriptive rules unknown',()=>{
 for(const flag of ['include_contacts','include_non_contacts','include_bots','include_groups','include_channels','exclude_muted','exclude_read','exclude_archived'])for(const value of [undefined,null,0,'true'])assert.equal(decodeFolderRules({...raw(),[flag]:value}),undefined);
});
test('manual lists require exact nonzero safe chat IDs without rounding or coercion',()=>{
 for(const field of ['pinned_chat_ids','included_chat_ids','excluded_chat_ids'])for(const vector of [undefined,null,[0],[1.5],['8'],[9007199254740992]])assert.equal(decodeFolderRules({...raw(),[field]:vector}),undefined);assert.equal(decodeFolderRules({...raw(),excluded_chat_ids:[-9007199254740991]}).excluded,1);
});
test('duplicate or oversized manual vectors are unknown while a bounded large valid list is countable',()=>{
 assert.equal(decodeFolderRules({...raw(),included_chat_ids:[8,8]}),undefined);assert.equal(decodeFolderRules({...raw(),included_chat_ids:Array.from({length:1001},(_,i)=>i+1)}),undefined);assert.equal(decodeFolderRules({...raw(),included_chat_ids:Array.from({length:1000},(_,i)=>i+1)}).included,1000);
});
test('public rule data contains counts and labels without exposing stored chat ID vectors',()=>{
 const result=decodeFolderRules({...raw(),pinned_chat_ids:[9007199254740991],included_chat_ids:[-99112233],excluded_chat_ids:[88007766]});assert.deepEqual(Object.keys(result).sort(),['pinned','included','excluded','includeKinds','excludeKinds'].sort());assert.equal(JSON.stringify(result).includes('99112233'),false);assert.equal(JSON.stringify(result).includes('9007199254740991'),false);
});
test('decoding descriptive rules never mutates the original configuration',()=>{
 const value=raw(2),before=JSON.stringify(value);const result=decodeFolderRules(value);result.includeKinds.push('Tampered');assert.equal(JSON.stringify(value),before);assert.deepEqual(decodeFolderRules(value).includeKinds,[]);assert.equal(decodeFolderRules({...value,'@type':'chatFolderInfo'}),undefined);
});
test('descriptive rules never substitute for actual independent returned membership',async t=>{
 const s=await fixture(t);s.tr.handlers.set('getChatFolder',()=>({...raw(),pinned_chat_ids:[],included_chat_ids:[],excluded_chat_ids:[8,3,1],include_groups:false,include_bots:true,exclude_read:true}));await s.folders.openFolder(1);assert.deepEqual(s.folders.snapshot().rows.map(r=>r.chatId),[8,3,1]);assert.deepEqual(s.folders.snapshot().rules,{pinned:0,included:0,excluded:3,includeKinds:['机器人'],excludeKinds:['已读会话']});
});
test('unknown descriptive rules do not block otherwise proven folder members or targets',async t=>{
 const s=await fixture(t);s.tr.handlers.set('getChatFolder',()=>({...raw(),include_groups:undefined}));await s.folders.openFolder(1);assert.equal(s.folders.snapshot().rules,undefined);assert.equal(s.folders.snapshot().rows.length,3);assert.equal(await s.folders.target(s.folders.snapshot().scope,8),8);
});
test('public snapshot rule arrays are defensive against caller mutation',async t=>{
 const s=await fixture(t);await s.folders.openFolder(2);const result=s.folders.snapshot();result.rules.includeKinds.push('Tampered');result.rules.excludeKinds.length=0;result.rules.included=99;assert.deepEqual(s.folders.snapshot().rules.includeKinds,[]);assert.equal(s.folders.snapshot().rules.excludeKinds.length,0);assert.equal(s.folders.snapshot().rules.included,4);
});
test('explicit refresh rereads changed rule metadata even if the basic directory info is unchanged',async t=>{
 const s=await fixture(t);await s.folders.openFolder(1);s.tr.handlers.set('getChatFolder',()=>({...raw(),exclude_archived:true}));await s.folders.openFolder(1);assert.deepEqual(s.folders.snapshot().rules.excludeKinds,['归档会话']);assert.equal(s.folders.snapshot().rows.length,3);
});
test('active position invalidation clears descriptive rules together with old members',async t=>{
 const s=await fixture(t);await s.folders.openFolder(1);s.tr.event({'@type':'updateChatPosition',chat_id:8,position:{'@type':'chatPosition',list:{'@type':'chatListFolder',chat_folder_id:1},order:'0',is_pinned:false}});assert.equal(s.folders.snapshot().rules,undefined);assert.deepEqual(s.folders.snapshot().rows,[]);
});
test('background cancellation prevents a held configuration from republishing descriptive rules',async t=>{
 const s=await fixture(t);let held;s.tr.handlers.set('getChatFolder',q=>{held=q;return null});const work=s.folders.openFolder(1);await until(()=>held);s.service.setVisible(false);s.tr.respond(held,raw());await work;assert.equal(s.folders.snapshot().active,false);assert.equal(s.folders.snapshot().rules,undefined);
});
test('directory navigation and changed identity remove the prior folder rules',async t=>{
 const s=await fixture(t);await s.folders.openFolder(1);await s.folders.openCatalog();assert.equal(s.folders.snapshot().rules,undefined);await s.folders.openFolder(1);s.tr.handlers.set('getMe',()=>({'@type':'user',id:2000}));await assert.rejects(s.folders.target(s.folders.snapshot().scope,8));assert.equal(s.folders.snapshot().rules,undefined);assert.equal(s.folders.snapshot().active,false);
});
