import test from 'node:test';
import assert from 'node:assert/strict';
import {folderTypeConfiguration} from '../entry/src/main/ets/core/FolderTypeConfiguration.ts';
import {DemoFolders} from '../entry/src/main/ets/core/DemoFolders.ts';

const flags=['include_contacts','include_non_contacts','include_bots','include_groups','include_channels'];
const keys=['contacts','nonContacts','bots','groups','channels'];
const selection=mask=>Object.fromEntries(keys.map((key,i)=>[key,!!(mask&(1<<i))]));
function source(){return structuredClone(new DemoFolders().handle({'@type':'getChatFolder',chat_folder_id:1},()=>{}));}

test('type preparation preserves all unrelated fields and every nested input across 32 choices',()=>{
 for(let mask=0;mask<32;mask++){
  const input=source();input.exclude_read=true;input.exclude_muted=true;input.exclude_archived=true;
  const before=structuredClone(input),chosen=selection(mask),result=folderTypeConfiguration(input,chosen,100);
  assert.deepEqual(input,before);assert.deepEqual(chosen,selection(mask));
  assert.deepEqual(Object.fromEntries(Object.entries(result).filter(([key])=>!flags.includes(key))),Object.fromEntries(Object.entries(before).filter(([key])=>!flags.includes(key)&&key!=='@extra')));
  flags.forEach((key,i)=>assert.equal(result[key],chosen[keys[i]]));
 }
});
test('all-types archived-only Main equivalence is refused even with pinned/included exceptions',()=>{
 const input=source();input.exclude_archived=true;input.exclude_read=false;input.exclude_muted=false;
 assert.throws(()=>folderTypeConfiguration(input,selection(31),100),/主聊天列表/);
 input.exclude_read=true;assert.equal(folderTypeConfiguration(input,selection(31),100).include_bots,true);
});
test('fixed pinned or included conversations permit zero automatic types, exclusions alone do not',()=>{
 for(const field of ['pinned_chat_ids','included_chat_ids']){
  const input=source();input.pinned_chat_ids=[];input.included_chat_ids=[];input[field]=[8];assert.equal(folderTypeConfiguration(input,selection(0),1)[field][0],8);
 }
 const input=source();input.pinned_chat_ids=[];input.included_chat_ids=[];input.excluded_chat_ids=[8];assert.throws(()=>folderTypeConfiguration(input,selection(0),1),/至少保留/);
 assert.equal(folderTypeConfiguration(input,selection(8),1).include_groups,true);
});
test('shared folder never becomes an editable type template',()=>{const input=source();input.is_shareable=true;assert.throws(()=>folderTypeConfiguration(input,selection(8),100),/共享/);});
test('unknown missing nonboolean and array selections are rejected without coercion',()=>{
 for(const candidate of [null,[],{}, {...selection(8),groups:1},{...selection(8),groups:'true'},{...selection(8),unknown:false}])assert.throws(()=>folderTypeConfiguration(source(),candidate,100),/类型范围/);
});
test('chosen limit remains explicit bounded integer and conservatively counts pinned plus included',()=>{
 for(const limit of [undefined,'100',-1,1.5,NaN,Infinity,1001])assert.throws(()=>folderTypeConfiguration(source(),selection(8),limit),/限制/);
 assert.throws(()=>folderTypeConfiguration(source(),selection(8),2),/固定名单/);
 assert.equal(folderTypeConfiguration(source(),selection(8),3).pinned_chat_ids.length,1);
 const input=source();input.excluded_chat_ids=[30,31,32,33];assert.throws(()=>folderTypeConfiguration(input,selection(8),3),/固定名单/);
 input.pinned_chat_ids=[];input.included_chat_ids=[];input.excluded_chat_ids=[];assert.equal(folderTypeConfiguration(input,selection(8),0).include_groups,true);
});
test('custom emoji exact int64 and animation, icon, color and list ordering survive type changes',()=>{
 const input=source();input.name={'@type':'chatFolderName',text:{'@type':'formattedText',text:'😀组',entities:[{'@type':'textEntity',offset:0,length:2,type:{'@type':'textEntityTypeCustomEmoji',custom_emoji_id:'9223372036854775807'}}]},animate_custom_emoji:true};input.color_id=6;input.icon={'@type':'chatFolderIcon',name:'Custom'};
 const result=folderTypeConfiguration(input,selection(16),100);assert.deepEqual(result.name,input.name);assert.deepEqual(result.icon,input.icon);assert.equal(result.color_id,6);assert.deepEqual(result.included_chat_ids,input.included_chat_ids);
 result.included_chat_ids.reverse();result.name.text.text='changed';assert.equal(input.name.text.text,'😀组');assert.notDeepEqual(result.included_chat_ids,input.included_chat_ids);
});
test('unknown full configuration fields and corrupt duplicate lists block preparation',()=>{
 const input=source();assert.throws(()=>folderTypeConfiguration({...input,future:true},selection(8),100));input.included_chat_ids=[3,3];assert.throws(()=>folderTypeConfiguration(input,selection(8),100));
});
