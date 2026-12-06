import test from 'node:test';
import assert from 'node:assert/strict';
import {fixedFolderConfiguration as change,sameFixedFolderConfiguration as same} from '../entry/src/main/ets/core/FolderFixedConfiguration.ts';
import {DemoFolders} from '../entry/src/main/ets/core/DemoFolders.ts';
const source=()=>structuredClone(new DemoFolders().handle({'@type':'getChatFolder',chat_folder_id:1}));
const move=(chatId,from,to)=>({chatId,from,to});
test('fixed relocation handles every explicit category move and removal without mutating either input',()=>{
 for(const from of ['pinned','included','excluded'])for(const to of ['pinned','included','excluded','removed'])if(from!==to){
  const folder=source();folder.pinned_chat_ids=[8,10];folder.included_chat_ids=[3,1];folder.excluded_chat_ids=[2,5];const id=folder[`${from}_chat_ids`][0],before=structuredClone(folder),selection=move(id,from,to),next=change(folder,selection,100);
  assert.deepEqual(folder,before);assert.deepEqual(selection,move(id,from,to));
  for(const kind of ['pinned','included','excluded'])assert.deepEqual(next[`${kind}_chat_ids`],before[`${kind}_chat_ids`].filter(v=>v!==id).concat(kind===to?[id]:[]));
  for(const key of Object.keys(before).filter(k=>!k.endsWith('_chat_ids')))assert.deepEqual(next[key],before[key]);
 }
});
test('fixed relocation keeps exact signed safe IDs, existing pinned order and appends new pin explicitly',()=>{
 const folder=source();folder.pinned_chat_ids=[Number.MAX_SAFE_INTEGER,-1000000000001];folder.included_chat_ids=[-42,1];
 const next=change(folder,move(-42,'included','pinned'),4);assert.deepEqual(next.pinned_chat_ids,[Number.MAX_SAFE_INTEGER,-1000000000001,-42]);assert.deepEqual(next.included_chat_ids,[1]);
});
test('unpin is a distinct explicit move to included; removal does not imply exclusion',()=>{
 assert.deepEqual(change(source(),move(8,'pinned','included'),3).included_chat_ids,[3,1,8]);
 const next=change(source(),move(8,'pinned','removed'),3);assert.deepEqual(next.included_chat_ids,[3,1]);assert.deepEqual(next.excluded_chat_ids,[]);
});
test('unknown, coerced, duplicate, unsafe or stale relocations are refused before a configuration is returned',()=>{
 for(const value of [null,[],{},move('8','pinned','included'),move(0,'pinned','included'),move(NaN,'pinned','included'),move(8.5,'pinned','included'),move(8,'included','excluded'),move(8,'pinned','pinned'),move(9,'pinned','included'),move(8,'removed','included'),{...move(8,'pinned','included'),future:true}])assert.throws(()=>change(source(),value,100));
 for(const edit of [f=>f.included_chat_ids.push(8),f=>f.pinned_chat_ids.push(8),f=>f.future=true,f=>f.included_chat_ids=[Number.MAX_SAFE_INTEGER+1]]){const f=source();edit(f);assert.throws(()=>change(f,move(8,'pinned','included'),100));}
});
test('shared folder remains read only including a structurally valid move',()=>{const f=source();f.is_shareable=true;assert.throws(()=>change(f,move(8,'pinned','included'),100),/共享/);});
test('chosen limit is typed and both independent target bounds are enforced',()=>{
 for(const limit of [undefined,'100',null,NaN,Infinity,-1,1.5,1001])assert.throws(()=>change(source(),move(8,'pinned','included'),limit));
 assert.throws(()=>change(source(),move(8,'pinned','included'),2),/限制/);
 const f=source();f.excluded_chat_ids=[2,5,6];assert.throws(()=>change(f,move(8,'pinned','excluded'),3),/限制/);assert.equal(change(f,move(2,'excluded','removed'),3).excluded_chat_ids.length,2);
});
test('moving an exclusion into inclusion counts the new pinned plus included total',()=>{const f=source();f.excluded_chat_ids=[2];assert.throws(()=>change(f,move(2,'excluded','included'),3));assert.deepEqual(change(f,move(2,'excluded','included'),4).included_chat_ids,[3,1,2]);});
test('last explicitly included chat cannot be removed or excluded without an automatic type',()=>{
 const f=source();f.include_groups=false;f.pinned_chat_ids=[8];f.included_chat_ids=[];
 for(const to of ['removed','excluded'])assert.throws(()=>change(f,move(8,'pinned',to),100),/至少保留/);
 assert.deepEqual(change(f,move(8,'pinned','included'),100).included_chat_ids,[8]);
});
test('TDLib drops exclusions without automatic types so client refuses the lossy combination',()=>{const f=source();f.include_groups=false;f.excluded_chat_ids=[2];assert.throws(()=>change(f,move(8,'pinned','included'),100),/自动类型/);assert.deepEqual(change(f,move(2,'excluded','removed'),100).excluded_chat_ids,[]);});
test('Main-equivalent automatic filters are refused independently of fixed exceptions',()=>{const f=source();for(const k of ['contacts','non_contacts','bots','groups','channels'])f[`include_${k}`]=true;f.exclude_archived=true;assert.throws(()=>change(f,move(8,'pinned','included'),100),/主聊天列表/);});
test('full metadata, exact emoji and nested state survive relocation and are deeply copied',()=>{
 const f=source();f.name={'@type':'chatFolderName',text:{'@type':'formattedText',text:'😀组',entities:[{'@type':'textEntity',offset:0,length:2,type:{'@type':'textEntityTypeCustomEmoji',custom_emoji_id:'9223372036854775807'}}]},animate_custom_emoji:true};f.color_id=6;f.exclude_read=true;f.exclude_muted=true;const before=structuredClone(f),next=change(f,move(8,'pinned','included'),100);assert.deepEqual(next.name,before.name);next.name.text.text='改';next.icon.name='All';next.included_chat_ids.reverse();assert.deepEqual(f,before);
});
test('comparison ignores only non-pinned set order and transport metadata, never lost identities or pin ordering',()=>{
 const a=source(),b=source();b.included_chat_ids.reverse();b['@extra']='response-only';assert.equal(same(a,b),true);
 for(const edit of [f=>f.pinned_chat_ids=[10,8],f=>f.included_chat_ids=[3],f=>f.excluded_chat_ids=[3],f=>f.name.text.text='改变',f=>f.exclude_read=true,f=>f.color_id=6,f=>f.future=true]){const c=source();edit(c);assert.equal(same(a,c),false);}
 a.pinned_chat_ids=[8,10];b.pinned_chat_ids=[10,8];assert.equal(same(a,b),false);assert.equal(same(null,null),false);
});
test('all 500 configuration entries remain bounded before editing and canonical comparison',()=>{const f=source();f.pinned_chat_ids=[8];f.included_chat_ids=Array.from({length:499},(_,i)=>100+i);assert.equal(change(f,move(8,'pinned','included'),500).included_chat_ids.length,500);f.included_chat_ids.push(9999);assert.throws(()=>change(f,move(8,'pinned','included'),1000));assert.equal(same(f,f),false);});
