import test from 'node:test';
import assert from 'node:assert/strict';
import {firstInviteFolder,planFirstInvite,recheckFirstInvite,proveFirstInvite} from '../entry/src/main/ets/core/FolderFirstInviteProof.ts';
import {DemoFolders} from '../entry/src/main/ets/core/DemoFolders.ts';
const clone=structuredClone,option=value=>({'@type':'optionValueInteger',value});
function fixture(){
 const folder=new DemoFolders().handle({'@type':'getChatFolder',chat_folder_id:2});folder.is_shareable=false;folder.pinned_chat_ids=[12];folder.included_chat_ids=[-13];
 return {owner:1000,folderId:2,folder,catalog:{revision:7,folders:[{id:2,name:'兴趣 · 演示',icon:'All',color:1,shared:false},{id:1,name:'工作 · 演示',icon:'Work',color:0,shared:false}],mainPosition:1,tags:false},chats:[{'@type':'chat',id:12,title:'可分享超级群',has_protected_content:false,type:{'@type':'chatTypeSupergroup',supergroup_id:12,is_channel:false}},{'@type':'chat',id:-13,title:'可分享频道',has_protected_content:false,type:{'@type':'chatTypeSupergroup',supergroup_id:13,is_channel:true}}],suitable:{'@type':'chats',total_count:2,chat_ids:[12,-13]},links:{'@type':'chatFolderInviteLinks',invite_links:[]},maxLinks:option('3'),maxChosen:option('100')};
}
function completed(before=fixture(),ids=[12,-13],name='首个邀请'){
 const plan=planFirstInvite(before,ids,name),after=clone(before),receipt={'@type':'chatFolderInviteLink',invite_link:'https://t.me/addlist/FirstSyntheticProof',name,chat_ids:ids.slice()};
 after.folder.is_shareable=true;after.catalog.revision++;after.catalog.folders.find(row=>row.id===2).shared=true;after.links.invite_links=[clone(receipt)];return {before,plan,after,receipt};
}
test('first invite preparation preserves every full folder field, order and caller-owned objects',()=>{
 const source=fixture(),unchanged=clone(source),ids=[12,-13],plan=planFirstInvite(source,ids,'首个邀请');assert.deepEqual(source,unchanged);assert.equal(plan.title,'兴趣 · 演示');assert.equal(plan.owner,1000);assert.equal(plan.folderId,2);ids.reverse();source.folder.pinned_chat_ids.push(999);assert.deepEqual(plan.ids,[12,-13]);assert.deepEqual(JSON.parse(plan.fingerprint).source.folder.pinned_chat_ids,[12]);
});
test('nonshared fixed policy refuses filters, exclusions, unknown schema and duplicate or empty membership',()=>{
 const source=fixture();for(const patch of [{is_shareable:true},{excluded_chat_ids:[4]},{future_rule:true},{pinned_chat_ids:[],included_chat_ids:[]},{included_chat_ids:[12]},...['exclude_muted','exclude_read','exclude_archived','include_contacts','include_non_contacts','include_bots','include_groups','include_channels'].map(key=>({[key]:true}))])assert.throws(()=>firstInviteFolder({...source.folder,...patch}));assert.deepEqual(firstInviteFolder(source.folder),source.folder);
});
test('fresh account and ordered catalog must bind the exact folder name, color and original shared state',()=>{
 for(const change of [s=>s.owner=0,s=>s.owner='1000',s=>s.folderId=0,s=>s.catalog.revision=-1,s=>s.catalog.revision='7',s=>s.catalog.tags=0,s=>s.catalog.mainPosition=3,s=>s.catalog.folders.push(clone(s.catalog.folders[0])),s=>s.catalog.folders[0].id=3,s=>s.catalog.folders[0].shared=true,s=>s.catalog.folders[0].name='已改名',s=>s.catalog.folders[0].color=2]){const s=fixture();change(s);assert.throws(()=>planFirstInvite(s,[12],''));}
});
test('all configured sources require exact order, complete identities and unprotected supergroup or channel types',()=>{
 for(const change of [s=>s.chats.reverse(),s=>s.chats.pop(),s=>s.chats[0].id=99,s=>s.chats[0].has_protected_content=true,s=>delete s.chats[0].has_protected_content,s=>s.chats[0].title='A\nB',s=>s.chats[0].type={'@type':'chatTypePrivate',user_id:12},s=>s.chats[0].type={'@type':'chatTypeBasicGroup',basic_group_id:12},s=>s.chats[0].type={'@type':'chatTypeSecret',secret_chat_id:12},s=>s.chats[0].type.supergroup_id=0,s=>delete s.chats[0].type.is_channel]){const s=fixture();change(s);assert.throws(()=>planFirstInvite(s,[12],''));}
});
test('suitable-list proof rejects malformed totals, duplicates and chats absent from the configured folder',()=>{
 for(const raw of [{'@type':'chatIds',total_count:2,chat_ids:[12,-13]},{'@type':'chats',total_count:3,chat_ids:[12,-13]},{'@type':'chats',total_count:2,chat_ids:[12,12]},{'@type':'chats',total_count:1,chat_ids:[999]},{'@type':'chats',total_count:1,chat_ids:['12']}])assert.throws(()=>planFirstInvite({...fixture(),suitable:raw},[12],''));
});
test('creation requires an actually empty original link list and strictly typed positive current limits',()=>{
 const s=fixture();s.links.invite_links=[{'@type':'chatFolderInviteLink',invite_link:'https://t.me/addlist/Existing',name:'',chat_ids:[12]}];assert.throws(()=>planFirstInvite(s,[12],''));for(const key of ['maxLinks','maxChosen'])for(const value of ['0','03','-1','1.5',3])assert.throws(()=>planFirstInvite({...fixture(),[key]:option(value)},[12],''));assert.throws(()=>planFirstInvite({...fixture(),maxChosen:option('1')},[12],''));
});
test('selected targets and Unicode invite name are separately bound, nonempty and in suitable-list order',()=>{
 for(const ids of [[],[12,12],[999],[-13,12],[0],['12']])assert.throws(()=>planFirstInvite(fixture(),ids,''));for(const name of ['x'.repeat(33),'A\nB','A\u202eB'])assert.throws(()=>planFirstInvite(fixture(),[12],name));assert.equal(planFirstInvite(fixture(),[12],'🙂'.repeat(32)).name,'🙂'.repeat(32));assert.equal(planFirstInvite(fixture(),[-13],'').name,'');
});
test('recheck accepts a fresh identical snapshot but rejects changed owner, folder, catalog, suitability and links',()=>{
 const source=fixture(),plan=planFirstInvite(source,[12],'');recheckFirstInvite(plan,clone(source));for(const change of [s=>s.owner++,s=>s.folder.icon={name:'Work','@type':'chatFolderIcon'},s=>s.catalog.revision++,s=>s.catalog.folders.reverse(),s=>s.chats[0].title='改名',s=>s.suitable.chat_ids.reverse(),s=>s.maxLinks=option('2'),s=>s.links.invite_links=[{'@type':'chatFolderInviteLink',invite_link:'https://t.me/addlist/Race',name:'',chat_ids:[12]}]]){const next=clone(source);change(next);assert.throws(()=>recheckFirstInvite(plan,next));}
});
test('caller mutations of a plan cannot silently change the selected targets, name, title or owner',()=>{
 const {before,plan,after,receipt}=completed();for(const change of [p=>p.ids=[-13],p=>p.name='Changed',p=>p.title='Changed',p=>p.owner++,p=>p.folderId++,p=>p.fingerprint='{}',p=>p.fingerprint='not-json']){const next=clone(plan);change(next);assert.throws(()=>recheckFirstInvite(next,before));assert.throws(()=>proveFirstInvite(next,after,receipt));}
});
test('first sharing succeeds only for the exact one-step transition and exact complete new-link readback',()=>{
 const {plan,after,receipt}=completed(),unchanged=clone(after),result=proveFirstInvite(plan,after,receipt);assert.deepEqual(result,{url:receipt.invite_link,name:receipt.name,ids:[12,-13]});assert.deepEqual(after,unchanged);result.ids.push(99);assert.deepEqual(receipt.chat_ids,[12,-13]);assert.deepEqual(proveFirstInvite(plan,after,receipt).ids,[12,-13]);
});
test('wrong receipt URL, name, target order and unrelated extra links cannot confirm conversion',()=>{
 const {plan,after,receipt}=completed();for(const patch of [{invite_link:'https://example.com/addlist/X'},{invite_link:'https://t.me/addlist/Other'},{name:'Other'},{chat_ids:[-13,12]},{chat_ids:[999]}])assert.throws(()=>proveFirstInvite(plan,after,{...receipt,...patch}));const extra=clone(after);extra.links.invite_links.push({...receipt,invite_link:'https://t.me/addlist/Extra'});assert.throws(()=>proveFirstInvite(plan,extra,receipt));
});
test('conversion cannot alter fixed membership, pin order, metadata or any non-sharing folder field',()=>{
 const {plan,after,receipt}=completed();for(const change of [s=>s.folder.is_shareable=false,s=>s.folder.included_chat_ids=[12,-13],s=>s.folder.pinned_chat_ids=[],s=>s.folder.color_id=2,s=>s.folder.name.animate_custom_emoji=true,s=>s.folder.icon={name:'Work','@type':'chatFolderIcon'},s=>s.folder.exclude_read=true]){const next=clone(after);change(next);assert.throws(()=>proveFirstInvite(plan,next,receipt));}
});
test('expected catalog change is exactly one revision and one target shared flag, with order and Main unchanged',()=>{
 const {plan,after,receipt}=completed();for(const change of [s=>s.catalog.revision--,s=>s.catalog.revision++,s=>s.catalog.folders.reverse(),s=>s.catalog.mainPosition=0,s=>s.catalog.tags=true,s=>s.catalog.folders[1].shared=true,s=>s.catalog.folders[1].name='Other',s=>s.catalog.folders[0].shared=false,s=>s.owner++]){const next=clone(after);change(next);assert.throws(()=>proveFirstInvite(plan,next,receipt));}
});
test('fresh source identity, protection, suitability and current limits must remain unchanged after dispatch',()=>{
 const {plan,after,receipt}=completed();for(const change of [s=>s.chats[0].title='Other',s=>s.chats[0].type.supergroup_id++,s=>s.chats[0].has_protected_content=true,s=>s.suitable.chat_ids.reverse(),s=>s.maxLinks=option('4'),s=>s.maxChosen=option('99')]){const next=clone(after);change(next);assert.throws(()=>proveFirstInvite(plan,next,receipt));}
});
test('custom emoji name entities, animation preference and existing icon survive an exact conversion',()=>{
 const before=fixture();before.folder.name.text={...before.folder.name.text,text:'🙂研究',entities:[{'@type':'textEntity',offset:0,length:2,type:{'@type':'textEntityTypeCustomEmoji',custom_emoji_id:'9223372036854775807'}}]};before.folder.name.animate_custom_emoji=true;before.folder.icon={'@type':'chatFolderIcon',name:'Study'};before.catalog.folders[0].name='🙂研究';const {plan,after,receipt}=completed(before,[12],'🙂');assert.equal(proveFirstInvite(plan,after,receipt).name,'🙂');const next=clone(after);next.folder.name.text.entities=[];assert.throws(()=>proveFirstInvite(plan,next,receipt));
});
