import test from 'node:test';
import assert from 'node:assert/strict';
import {addFixedFolderConfiguration as add} from '../entry/src/main/ets/core/FolderFixedAddition.ts';
import {DemoFolders} from '../entry/src/main/ets/core/DemoFolders.ts';
const source=()=>structuredClone(new DemoFolders().handle({'@type':'getChatFolder',chat_folder_id:1}));
test('new fixed target appends exactly once to the explicit category preserving every other list and field',()=>{
 for(const kind of ['pinned','included','excluded']){const f=source(),before=structuredClone(f),r=add(f,2,kind,100);assert.deepEqual(r,{...before,[`${kind}_chat_ids`]:before[`${kind}_chat_ids`].concat(2)});assert.deepEqual(f,before);}
});
test('new target keeps exact signed safe IDs without coercion and rejects malformed destination kinds',()=>{
 for(const id of [-Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER,-1000123])assert.equal(add(source(),id,'included',100).included_chat_ids.at(-1),id);
 for(const id of [0,-0,NaN,Infinity,'2',2.5,Number.MAX_SAFE_INTEGER+1,null,undefined])assert.throws(()=>add(source(),id,'included',100));
 for(const kind of ['all','removed','PINNED',null,undefined,1])assert.throws(()=>add(source(),2,kind,100));
});
test('already configured IDs are never silently moved or duplicated across any destination',()=>{for(const id of [8,3,1])for(const kind of ['pinned','included','excluded'])assert.throws(()=>add(source(),id,kind,100),/已在固定名单/);const f=source();f.excluded_chat_ids=[2];assert.throws(()=>add(f,2,'pinned',100),/已在固定名单/);});
test('shared, cross-list duplicates, missing schema fields and future fields cannot produce an insertion template',()=>{for(const edit of [f=>f.is_shareable=true,f=>f.included_chat_ids.push(8),f=>f.future=true,f=>delete f.exclude_read]){const f=source();edit(f);assert.throws(()=>add(f,2,'included',100));}});
test('typed conservative limit counts pins plus included, and exclusions independently',()=>{
 for(const limit of ['100',undefined,null,NaN,Infinity,-1,1.5,1001,3])assert.throws(()=>add(source(),2,'included',limit));
 assert.equal(add(source(),2,'included',4).included_chat_ids.length,3);assert.deepEqual(add(source(),2,'excluded',3).excluded_chat_ids,[2]);
 const f=source();f.excluded_chat_ids=[10,11,12];assert.throws(()=>add(f,2,'excluded',3));
});
test('resulting complete set is bounded to 500 even when the typed server limit is larger',()=>{const f=source();f.pinned_chat_ids=[];f.included_chat_ids=Array.from({length:499},(_,i)=>100+i);assert.equal(add(f,2,'included',1000).included_chat_ids.length,500);f.included_chat_ids.push(9999);assert.throws(()=>add(f,2,'included',1000),/500/);});
test('a known empty template can gain a first pinned or included target, but never an exclusion-only empty folder',()=>{const f=source();f.pinned_chat_ids=[];f.included_chat_ids=[];f.include_groups=false;for(const kind of ['pinned','included'])assert.deepEqual(add(f,2,kind,1)[`${kind}_chat_ids`],[2]);assert.throws(()=>add(f,2,'excluded',1));assert.throws(()=>add(f,2,'included',0));});
test('no automatic type means exclusions would be silently dropped by TDLib so every such insertion is refused',()=>{const f=source();f.include_groups=false;assert.throws(()=>add(f,2,'excluded',100),/自动类型/);f.excluded_chat_ids=[10];for(const kind of ['pinned','included','excluded'])assert.throws(()=>add(f,2,kind,100),/自动类型/);});
test('Main-equivalent automatic filter cannot be smuggled through a new fixed exception',()=>{const f=source();for(const kind of ['contacts','non_contacts','bots','groups','channels'])f[`include_${kind}`]=true;f.exclude_archived=true;assert.throws(()=>add(f,2,'included',100),/主聊天列表/);});
test('exact custom emoji, animation, icon, color and all status fields survive with detached nested copies',()=>{const f=source();f.name={'@type':'chatFolderName',text:{'@type':'formattedText',text:'😀组',entities:[{'@type':'textEntity',offset:0,length:2,type:{'@type':'textEntityTypeCustomEmoji',custom_emoji_id:'9223372036854775807'}}]},animate_custom_emoji:true};f.color_id=6;f.exclude_muted=true;f.exclude_read=true;f.exclude_archived=true;const before=structuredClone(f),r=add(f,2,'pinned',100);assert.deepEqual(r.name,f.name);assert.equal(r.color_id,6);assert.equal(r.exclude_read,true);r.name.text.text='改变';r.icon.name='All';r.included_chat_ids.reverse();assert.deepEqual(f,before);});
