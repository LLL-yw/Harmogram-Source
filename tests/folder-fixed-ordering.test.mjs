import test from 'node:test';
import assert from 'node:assert/strict';
import {fixedPinnedPositionConfiguration as reorder,sameFixedFolderConfiguration as same} from '../entry/src/main/ets/core/FolderFixedConfiguration.ts';
import {DemoFolders} from '../entry/src/main/ets/core/DemoFolders.ts';
const source=()=>{const f=structuredClone(new DemoFolders().handle({'@type':'getChatFolder',chat_folder_id:1}));f.pinned_chat_ids=[8,10,-1000123,Number.MAX_SAFE_INTEGER];return f};
test('each existing pin moves to every other complete one-based position with all other relative order preserved',()=>{
 const f=source(),before=structuredClone(f);for(const id of f.pinned_chat_ids)for(let position=1;position<=4;position++)if(position!==f.pinned_chat_ids.indexOf(id)+1){const result=reorder(f,id,position,6),expected=f.pinned_chat_ids.filter(v=>v!==id);expected.splice(position-1,0,id);assert.deepEqual(result,{...before,pinned_chat_ids:expected});assert.equal(same(f,result),false)}assert.deepEqual(f,before);
});
test('pin ordering refuses same place, filtered-list guesses, non-pinned targets and untyped positions',()=>{for(const [id,p]of [[8,1],[8,0],[8,5],[8,'2'],[8,NaN],[8,1.5],[3,1],[999,1],[0,2],[String(8),2]])assert.throws(()=>reorder(source(),id,p,100));});
test('pin reorder preserves strict limits, no-loss exclusions, shared and unknown configuration gates',()=>{
 for(const limit of ['100',NaN,-1,5])assert.throws(()=>reorder(source(),8,2,limit));
 for(const edit of [f=>f.is_shareable=true,f=>f.future=true,f=>f.included_chat_ids.push(8),f=>{f.include_groups=false;f.excluded_chat_ids=[99]}]){const f=source();edit(f);assert.throws(()=>reorder(f,8,2,100));}
});
test('ordering returns deep copies and preserves non-pinned order and exact metadata',()=>{const f=source();f.name.animate_custom_emoji=true;f.color_id=6;f.exclude_read=true;const before=structuredClone(f),r=reorder(f,-1000123,1,6);r.name.text.text='改';r.icon.name='All';r.included_chat_ids.reverse();assert.deepEqual(f,before);});
