import test from 'node:test';
import assert from 'node:assert/strict';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { groupAvatarIdentity } from '../entry/src/main/ets/core/GroupAvatarIdentity.ts';
const chat=(id,kind='supergroup',peerId=100)=>({'@type':'chat',id,title:'Synthetic',type:kind==='private'?{'@type':'chatTypePrivate',user_id:peerId}:kind==='group'?{'@type':'chatTypeBasicGroup',basic_group_id:peerId}:{'@type':'chatTypeSupergroup',supergroup_id:peerId,is_channel:kind==='channel'}});
const group=(flags,channel=false)=>({'@type':'supergroup',id:100,is_channel:channel,verification_status:{'@type':'verificationStatus',...flags}});
const badge=(store,id)=>groupAvatarIdentity(store.getChat(id),store.getGroupBase(id));
test('avatar adapter separates user, basic group and channel owners with colliding numeric peer IDs',t=>{
  const store=new ChatStore();t.after(()=>store.flush());
  store.mergeChat(chat(1,'private'));store.mergeChat(chat(2,'group'));store.mergeChat(chat(3,'channel'));
  store.apply({'@type':'updateUser',user:{'@type':'user',id:100,first_name:'Official ✓',type:{'@type':'userTypeRegular'},verification_status:{'@type':'verificationStatus',is_verified:true}}});
  store.apply({'@type':'updateSupergroup',supergroup:group({is_verified:true},true)});
  assert.equal(badge(store,1).kind,'');assert.equal(badge(store,2).kind,'');
  assert.deepEqual(badge(store,3),{kind:'verified',symbol:'✓',label:'Telegram 已认证频道'});
  store.mergeChat(chat(3,'supergroup'));assert.equal(badge(store,3).kind,'');
});
test('avatar accessibility preserves both warnings and revocation survives stale snapshots',t=>{
  const store=new ChatStore();t.after(()=>store.flush());store.mergeChat(chat(10));
  const verified=group({is_verified:true});store.apply({'@type':'updateSupergroup',supergroup:verified});const revision=store.currentRevision();
  assert.equal(badge(store,10).label,'Telegram 已认证群');
  store.apply({'@type':'updateSupergroup',supergroup:group({is_verified:true,is_scam:true,is_fake:true})});
  store.applySocialSnapshot({'@type':'updateSupergroup',supergroup:verified},revision);
  assert.deepEqual(badge(store,10),{kind:'warning',symbol:'!',label:'Telegram 标记：诈骗、假冒'});
  store.apply({'@type':'updateSupergroup',supergroup:group({})});assert.equal(badge(store,10).kind,'');
});
test('switching peer clears badges and returned badge objects cannot mutate metadata',t=>{
  const store=new ChatStore();t.after(()=>store.flush());store.mergeChat(chat(10));store.apply({'@type':'updateSupergroup',supergroup:group({is_scam:true})});
  const first=badge(store,10);first.kind='verified';assert.equal(badge(store,10).kind,'warning');
  store.mergeChat(chat(10,'supergroup',101));assert.deepEqual(badge(store,10),{kind:'',symbol:'',label:''});
  assert.deepEqual(groupAvatarIdentity(undefined,group({is_verified:true})),{kind:'',symbol:'',label:''});
});
