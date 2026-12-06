import test from 'node:test';
import assert from 'node:assert/strict';
import { NotificationScopes, decodeScopeNotificationSettings, notificationScopeType } from '../entry/src/main/ets/core/NotificationScopes.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
const raw=(overrides={})=>({'@type':'scopeNotificationSettings',mute_for:60,sound_id:'9007199254740993',show_preview:false,use_default_mute_stories:true,mute_stories:false,story_sound_id:'-9223372036854775808',show_story_poster:true,disable_pinned_message_notifications:false,disable_mention_notifications:true,...overrides});
const names=['private','group','channel'];
const ready={'@type':'updateConnectionState',state:{'@type':'connectionStateReady'}};
const update=(scope='group',settings=raw())=>({'@type':'updateScopeNotificationSettings',scope:notificationScopeType(scope),notification_settings:settings});
const drain=async()=>{for(let i=0;i<35;i++)await Promise.resolve();};
class Probe {
 synthetic=true;owner=1000;lastOwner;requests=[];hold=false;held;afterReply;meReads=0;
 values=new Map(names.map(name=>[notificationScopeType(name)['@type'],raw({mute_for:name==='private'?0:name==='group'?60:3600,sound_id:name==='private'?'-1':name==='group'?'0':'9007199254740993',PRIVATE_EXTRA:'PRIVATE_VALUE'})]));
 start(callback){this.callback=callback;}async stop(){}event(value){this.callback(JSON.stringify(value));}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.hold){this.held=q;return;}this.respond(q);}
 respond(q){let result;if(q['@type']==='getMe')result={'@type':'user',id:++this.meReads%2===0&&this.lastOwner!==undefined?this.lastOwner:this.owner};else if(q['@type']==='getScopeNotificationSettings')result=structuredClone(this.values.get(q.scope['@type']));else throw new Error('Unexpected mutation');this.event({...result,'@extra':q['@extra']});this.afterReply?.(q);}
}
function fixture(t,clock=true,timeout=1000){const tr=new Probe(),client=new TdClient(tr,timeout),allowed={value:true},time={value:1000},actor=new NotificationScopes(client,()=>allowed.value,clock?()=>time.value:undefined);client.start();tr.event(ready);t.after(async()=>{actor.stop();await client.stop();});return {tr,client,actor,allowed,time};}
test('scope decoder requires complete typed fields and preserves exact signed int64 identities',()=>{
 const value=decodeScopeNotificationSettings(raw({sound_id:'9223372036854775807'}));assert.equal(value.soundId,'9223372036854775807');assert.equal(value.storySoundId,'-9223372036854775808');assert.equal(value.showPreview,false);assert.equal(value.disableMentions,true);assert.equal(JSON.stringify(value).includes('PRIVATE'),false);assert.equal(decodeScopeNotificationSettings(raw({sound_id:0,story_sound_id:-1})).soundId,'0');
});
test('malformed scope values cannot be treated as permissive defaults',()=>{
 for(const edit of [v=>v['@type']='chatNotificationSettings',v=>v.mute_for=-1,v=>v.mute_for=2147483648,v=>v.mute_for='60',v=>v.mute_for=0.5,v=>v.show_preview='false',v=>delete v.disable_mention_notifications,v=>v.sound_id='9223372036854775808',v=>v.story_sound_id='-9223372036854775809',v=>v.sound_id=9007199254740992,v=>v.sound_id='00',v=>v.sound_id='-0']){const value=raw();edit(value);assert.equal(decodeScopeNotificationSettings(value),undefined);}
});
test('scope constructors are limited to private, group and channel preferences',()=>{
 assert.deepEqual(names.map(name=>notificationScopeType(name)['@type']),['notificationSettingsScopePrivateChats','notificationSettingsScopeGroupChats','notificationSettingsScopeChannelChats']);for(const name of ['secret','toString','',null])assert.equal(notificationScopeType(name),undefined);
});
test('complete source read binds the same account around all three scopes without writes',async t=>{
 const s=fixture(t);await s.actor.refresh();assert.equal(s.actor.snapshot().loaded,true);assert.deepEqual(s.actor.snapshot().rows.map(r=>[r.scope,r.remainingMute,r.sound,r.showPreview]),[['private',0,'default',false],['group',60,'off',false],['channel',3600,'custom',false]]);assert.deepEqual(s.tr.requests.map(q=>q['@type']),['getMe','getScopeNotificationSettings','getScopeNotificationSettings','getScopeNotificationSettings','getMe']);assert.deepEqual(s.tr.requests.slice(1,4).map(q=>q.scope),names.map(notificationScopeType));assert.equal(s.actor.sample('channel').settings.soundId,'9007199254740993');assert.doesNotMatch(JSON.stringify(s.actor.snapshot()),/PRIVATE|soundId|storySoundId|9007199254740993|owner/);
});
test('scope receipt countdown uses injected monotonic elapsed time including a long suspension',async t=>{
 const s=fixture(t);await s.actor.refresh();s.time.value+=30000;assert.equal(s.actor.sample('group').remainingMute,30);s.time.value+=3600000;assert.equal(s.actor.sample('group').remainingMute,0);assert.equal(s.actor.sample('channel').remainingMute,0);
});
test('wall-clock corrections cannot unmute a monotonic scope proof',async t=>{
 const s=fixture(t);await s.actor.refresh();for(const now of [1,Date.now()+86400000,0]){t.mock.method(Date,'now',()=>now);assert.equal(s.actor.sample('group').remainingMute,60);}s.time.value+=1000;assert.equal(s.actor.sample('group').remainingMute,59);
});
test('compatibility instances without a monotonic clock expose no countdown validity proof',async t=>{
 const s=fixture(t,false);await s.actor.refresh();assert.equal(s.actor.snapshot().loaded,true);assert.ok(s.actor.snapshot().rows.every(row=>row.remainingMute===null));assert.equal(s.actor.sample('group'),undefined);
});
test('backwards or invalid clock readings latch unavailable until an explicit full reread',async t=>{
 for(const bad of [0,-1,NaN,Infinity,1.5]){const s=fixture(t);await s.actor.refresh();s.time.value=bad;assert.equal(s.actor.sample('group'),undefined);assert.equal(s.actor.snapshot().loaded,false);s.time.value=5000;assert.equal(s.actor.sample('group'),undefined);await s.actor.refresh();assert.equal(s.actor.sample('group').remainingMute,60);}
});
test('typed preference updates affect only their scope and receive a new time sample',async t=>{
 const s=fixture(t);await s.actor.refresh();const before=s.actor.sample('private'),rev=s.actor.sample('group').revision;s.time.value+=30000;s.tr.event(update('group',raw({mute_for:120,show_preview:true,sound_id:'-1'})));assert.equal(s.actor.sample('group').remainingMute,120);assert.equal(s.actor.sample('group').settings.showPreview,true);assert.ok(s.actor.sample('group').revision>rev);assert.deepEqual(s.actor.sample('private').settings,before.settings);s.time.value+=30000;assert.equal(s.actor.sample('group').remainingMute,90);
});
test('initial scope updates do not fabricate a complete account-bound preference set',async t=>{
 const s=fixture(t);s.tr.event(update());assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.actor.sample('group'),undefined);assert.equal(s.tr.requests.length,0);await s.actor.refresh();assert.equal(s.actor.snapshot().rows.length,3);
});
test('a source update during reading rejects the batch instead of overwriting a newer preference',async t=>{
 const s=fixture(t);s.tr.afterReply=q=>{if(q['@type']==='getScopeNotificationSettings')s.tr.event(update());};await assert.rejects(s.actor.refresh());assert.equal(s.actor.snapshot().loaded,false);assert.deepEqual(s.actor.snapshot().rows,[]);s.tr.afterReply=undefined;await s.actor.refresh();assert.equal(s.actor.snapshot().loaded,true);
});
test('malformed or unknown scope updates invalidate all old proofs and cannot partially restore them',async t=>{
 for(const value of [update('group',raw({sound_id:'PRIVATE_ERROR'})),{...update(),scope:{'@type':'notificationSettingsScopeFuture'}}]){const s=fixture(t);await s.actor.refresh();s.tr.event(value);assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.actor.sample('private'),undefined);assert.doesNotMatch(s.actor.snapshot().error,/PRIVATE/);s.tr.event(update());assert.equal(s.actor.snapshot().loaded,false);await s.actor.refresh();assert.equal(s.actor.snapshot().loaded,true);}
});
test('account changes or invalid account IDs cannot commit any partial defaults',async t=>{
 for(const edit of [s=>s.tr.owner='1000',s=>s.tr.owner=0,s=>s.tr.owner=Number.MAX_SAFE_INTEGER+1,s=>s.tr.lastOwner=2000]){const s=fixture(t);edit(s);await assert.rejects(s.actor.refresh());assert.equal(s.actor.snapshot().loaded,false);assert.deepEqual(s.actor.snapshot().rows,[]);}
});
test('one malformed scope prevents the other valid defaults from being presented as a complete set',async t=>{
 const s=fixture(t);s.tr.values.set(notificationScopeType('channel')['@type'],raw({show_preview:'true'}));await assert.rejects(s.actor.refresh());assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.actor.sample('private'),undefined);
});
test('read flights are shared and each explicit new batch invalidates earlier proof revisions',async t=>{
 const s=fixture(t);s.tr.hold=true;const work=s.actor.refresh();assert.equal(s.actor.refresh(),work);assert.equal(s.actor.snapshot().busy,true);assert.equal(s.tr.requests.length,1);s.tr.hold=false;s.tr.respond(s.tr.held);await work;const revision=s.actor.sample('group').revision;await s.actor.refresh();assert.ok(s.actor.sample('group').revision>revision);
});
test('unrelated unread and message updates do not change scope identities or issue RPCs',async t=>{
 const s=fixture(t);await s.actor.refresh();const before=s.actor.sample('group'),count=s.tr.requests.length;s.tr.event({'@type':'updateChatReadInbox',chat_id:2,unread_count:0});s.tr.event({'@type':'updateNewMessage',message:{id:1}});assert.deepEqual(s.actor.sample('group'),before);assert.equal(s.tr.requests.length,count);
});
test('connection loss hides cache, and reconnection does not silently reread or revive it',async t=>{
 const s=fixture(t);await s.actor.refresh();const count=s.tr.requests.length;s.tr.event({'@type':'updateConnectionState',state:{'@type':'connectionStateWaitingForNetwork'}});assert.equal(s.actor.sample('group'),undefined);await assert.rejects(s.actor.refresh());s.tr.event(ready);assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.tr.requests.length,count);await s.actor.refresh();assert.equal(s.actor.snapshot().loaded,true);
});
test('authorization or transport loss cannot expose an earlier account cache',async t=>{
 for(const edit of [s=>{s.allowed.value=false;s.tr.event({'@type':'updateAuthorizationState',authorization_state:{'@type':'authorizationStateWaitPhoneNumber'}});},s=>s.tr.synthetic=false]){const s=fixture(t);await s.actor.refresh();edit(s);assert.deepEqual(s.actor.snapshot().rows,[]);assert.equal(s.actor.sample('group'),undefined);await assert.rejects(s.actor.refresh());}
});
test('disconnecting a pending read prevents late commit and a fresh batch can proceed after reconnection',async t=>{
 const s=fixture(t);s.tr.hold=true;const work=s.actor.refresh();s.tr.event({'@type':'updateConnectionState',state:{'@type':'connectionStateConnecting'}});s.tr.hold=false;s.tr.respond(s.tr.held);await assert.rejects(work);assert.equal(s.actor.snapshot().loaded,false);s.tr.event(ready);await s.actor.refresh();assert.equal(s.actor.snapshot().loaded,true);
});
test('stop permanently clears metadata and late responses cannot revive it',async t=>{
 const s=fixture(t);s.tr.hold=true;const work=s.actor.refresh();s.actor.stop();s.tr.hold=false;s.tr.respond(s.tr.held);await assert.rejects(work);await assert.rejects(s.actor.refresh());s.tr.event(ready);s.tr.event(update());assert.deepEqual(s.actor.snapshot().rows,[]);assert.equal(s.actor.snapshot().busy,false);
});
test('snapshot and sample copies cannot mutate private cached defaults',async t=>{
 const s=fixture(t);await s.actor.refresh();s.actor.snapshot().rows[0].showPreview=true;s.actor.sample('private').settings.soundId='PRIVATE_REPLACEMENT';assert.equal(s.actor.snapshot().rows[0].showPreview,false);assert.equal(s.actor.sample('private').settings.soundId,'-1');
});
test('actual request timeout produces no partial defaults and no automatic reread',async t=>{
 const s=fixture(t,true,25);s.tr.hold=true;await assert.rejects(s.actor.refresh());assert.equal(s.tr.requests.length,1);assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.actor.snapshot().busy,false);
});
