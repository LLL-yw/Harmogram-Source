import test from 'node:test';
import assert from 'node:assert/strict';
import { NotificationPreferences, decodeMessageNotificationSettings, resolveMessageNotifications, notificationScopeForChat } from '../entry/src/main/ets/core/NotificationPreferences.ts';
import { NotificationScopes, notificationScopeType, decodeScopeNotificationSettings } from '../entry/src/main/ets/core/NotificationScopes.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
const settings=(overrides={})=>({'@type':'chatNotificationSettings',use_default_mute_for:true,mute_for:60,use_default_sound:true,sound_id:'0',use_default_show_preview:true,show_preview:false,use_default_mute_stories:true,mute_stories:false,use_default_story_sound:true,story_sound_id:'-1',use_default_show_story_poster:true,show_story_poster:true,use_default_disable_pinned_message_notifications:true,disable_pinned_message_notifications:false,use_default_disable_mention_notifications:true,disable_mention_notifications:true,...overrides});
const scopeRaw=(overrides={})=>({'@type':'scopeNotificationSettings',mute_for:120,sound_id:'9223372036854775807',show_preview:true,use_default_mute_stories:true,mute_stories:false,story_sound_id:'-1',show_story_poster:true,disable_pinned_message_notifications:true,disable_mention_notifications:false,...overrides});
const sample=(overrides={})=>({scope:'group',settings:decodeScopeNotificationSettings(scopeRaw()),remainingMute:80,revision:1,observedAt:31000,...overrides});
const chat=()=>({'@type':'chat',id:-20,title:'Synthetic target',type:{'@type':'chatTypeBasicGroup',basic_group_id:20},notification_settings:settings(),has_protected_content:false,last_message:{content:{text:'PRIVATE_MESSAGE'}}});
test('full notification decoder strips unrelated data and keeps exact sound identity',()=>{
 const result=decodeMessageNotificationSettings(settings({sound_id:'-9223372036854775808',PRIVATE_PATH:'/private'}));assert.equal(result.soundId,'-9223372036854775808');assert.equal(result.showPreview,false);assert.doesNotMatch(JSON.stringify(result),/PRIVATE|storySound|Path/);assert.equal(decodeMessageNotificationSettings({'@type':'chatNotificationSettings',mute_for:0}),undefined);
});
test('fresh chat kind selects exactly the corresponding scope without secret or unknown fallback',()=>{
 const value=chat();assert.equal(notificationScopeForChat(value),'group');for(const [type,expected] of [[{'@type':'chatTypePrivate',user_id:3},'private'],[{'@type':'chatTypeSupergroup',supergroup_id:3,is_channel:false},'group'],[{'@type':'chatTypeSupergroup',supergroup_id:3,is_channel:true},'channel'],[{'@type':'chatTypeSupergroup',supergroup_id:3},''],[{'@type':'chatTypeSecret',secret_chat_id:3},''],[{'@type':'chatTypeFuture',user_id:3},''],[{'@type':'chatTypePrivate',user_id:0},'']])assert.equal(notificationScopeForChat({...value,type}),expected);assert.equal(notificationScopeForChat({...value,id:0}),'');
});
test('each inherited message setting resolves from the matching current scope',()=>{
 const result=resolveMessageNotifications('group',decodeMessageNotificationSettings(settings()),sample(),1000);assert.equal(result.remainingMute,80);assert.equal(result.soundId,'9223372036854775807');assert.equal(result.showPreview,true);assert.equal(result.pinnedAsMessages,true);assert.equal(result.mentionsAsMessages,false);assert.ok(['muteInherited','soundInherited','previewInherited','pinnedInherited','mentionsInherited'].every(key=>result[key]===true));
});
test('explicit mute, sound and preview overrides preserve zero and false instead of defaulting them',()=>{
 const own=decodeMessageNotificationSettings(settings({use_default_mute_for:false,mute_for:0,use_default_sound:false,sound_id:'0',use_default_show_preview:false,show_preview:false,use_default_disable_pinned_message_notifications:false,disable_pinned_message_notifications:false,use_default_disable_mention_notifications:false,disable_mention_notifications:true}));const result=resolveMessageNotifications('group',own,sample(),1000);assert.equal(result.remainingMute,0);assert.equal(result.soundId,'0');assert.equal(result.showPreview,false);assert.equal(result.pinnedAsMessages,false);assert.equal(result.mentionsAsMessages,true);assert.ok(['muteInherited','soundInherited','previewInherited','pinnedInherited','mentionsInherited'].every(key=>result[key]===false));
});
test('per-field inheritance remains independent and uses elapsed chat time only for an explicit mute',()=>{
 const own=decodeMessageNotificationSettings(settings({use_default_mute_for:false,use_default_sound:true,use_default_show_preview:false}));const result=resolveMessageNotifications('group',own,sample(),1000);assert.equal(result.remainingMute,30);assert.equal(result.soundId,'9223372036854775807');assert.equal(result.showPreview,false);assert.equal(result.muteInherited,false);assert.equal(result.soundInherited,true);assert.equal(result.previewInherited,false);const expired=resolveMessageNotifications('group',own,sample({observedAt:100000}),1000);assert.equal(expired.remainingMute,0);
});
test('unknown scope, stale clock or malformed values cannot produce a permissive result',()=>{
 const own=decodeMessageNotificationSettings(settings());for(const edit of [s=>s.scope='private',s=>s.observedAt=0,s=>s.observedAt=NaN,s=>s.revision=-1,s=>s.remainingMute=-1,s=>s.remainingMute=121,s=>s.settings.soundId='9223372036854775808',s=>s.settings.showPreview='true']){const value=sample();edit(value);assert.equal(resolveMessageNotifications('group',own,value,1000),undefined);}assert.equal(resolveMessageNotifications('secret',own,sample(),1000),undefined);assert.equal(resolveMessageNotifications('group',{...own,useDefaultMute:undefined},sample(),1000),undefined);assert.equal(resolveMessageNotifications('group',own,sample(),-1),undefined);
});
const ready={'@type':'updateConnectionState',state:{'@type':'connectionStateReady'}};
const drain=async()=>{for(let i=0;i<70;i++)await Promise.resolve();};
class Probe {
 synthetic=true;requests=[];owners=[];owner=1000;chat=chat();holdMethod='';held;afterReply;
 start(callback){this.callback=callback;}async stop(){}event(update){this.callback(JSON.stringify(update));}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(q['@type']===this.holdMethod){this.held=q;return;}this.respond(q);}
 respond(q){let result;if(q['@type']==='getMe')result={'@type':'user',id:this.owners.length?this.owners.shift():this.owner};else if(q['@type']==='getScopeNotificationSettings')result=scopeRaw();else if(q['@type']==='getChat')result=structuredClone(this.chat);else throw new Error('Unexpected mutation');this.event({...result,'@extra':q['@extra']});this.afterReply?.(q);}
}
function fixture(t,clock=true,timeout=1000){const tr=new Probe(),client=new TdClient(tr,timeout),allowed={value:true},time={value:1000},scopes=new NotificationScopes(client,()=>allowed.value,clock?()=>time.value:undefined),actor=new NotificationPreferences(client,scopes,()=>allowed.value);client.start();tr.event(ready);t.after(async()=>{actor.stop();scopes.stop();await client.stop();});return {tr,client,scopes,actor,allowed,time};}
test('view binds current account, complete defaults and fresh target without retaining message data',async t=>{
 const s=fixture(t);await s.actor.open(-20);const snapshot=s.actor.snapshot();assert.equal(snapshot.loaded,true);assert.equal(snapshot.title,'Synthetic target');assert.equal(snapshot.scope,'group');assert.equal(snapshot.remainingMute,120);assert.equal(snapshot.sound,'custom');assert.equal(snapshot.showPreview,true);assert.doesNotMatch(JSON.stringify(snapshot),/PRIVATE_MESSAGE|9223372036854775807|owner|chat_id/);assert.equal(s.tr.requests.length,8);assert.ok(s.tr.requests.every(q=>['getMe','getScopeNotificationSettings','getChat'].includes(q['@type'])));
});
test('scope updates recompute inherited fields while explicit chat values remain unchanged',async t=>{
 const s=fixture(t);s.tr.chat.notification_settings=settings({use_default_sound:false,sound_id:'0'});await s.actor.open(-20);const count=s.tr.requests.length;s.tr.event({'@type':'updateScopeNotificationSettings',scope:notificationScopeType('group'),notification_settings:scopeRaw({mute_for:30,show_preview:false,sound_id:'-1'})});assert.equal(s.actor.snapshot().remainingMute,30);assert.equal(s.actor.snapshot().showPreview,false);assert.equal(s.actor.snapshot().sound,'off');assert.equal(s.tr.requests.length,count);
});
test('chat preference, title and protection changes hide the old view until explicit reread',async t=>{
 for(const update of [{'@type':'updateChatNotificationSettings',chat_id:-20,notification_settings:settings()},{'@type':'updateChatTitle',chat_id:-20,title:'Changed'},{'@type':'updateChatHasProtectedContent',chat_id:-20,has_protected_content:true}]){const s=fixture(t);await s.actor.open(-20);s.tr.event(update);assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.actor.snapshot().title,'');await s.actor.open(-20);assert.equal(s.actor.snapshot().loaded,true);}
});
test('unrelated chats and unrelated message updates do not invalidate the view or reread defaults',async t=>{
 const s=fixture(t);await s.actor.open(-20);const before=s.actor.snapshot(),count=s.tr.requests.length;s.tr.event({'@type':'updateChatTitle',chat_id:5,title:'Other'});s.tr.event({'@type':'updateChatReadInbox',chat_id:-20,unread_count:0});assert.deepEqual(s.actor.snapshot(),before);assert.equal(s.tr.requests.length,count);
});
test('outer and scope account proofs cannot silently use another account even in an A-B-A reply sequence',async t=>{
 const s=fixture(t);s.tr.owners=[1000,2000,2000,1000];await assert.rejects(s.actor.open(-20));assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.scopes.snapshot().loaded,false);assert.equal(s.tr.requests.some(q=>q['@type']==='getChat'),false);
});
test('account change after reading the target also clears the shared default proof',async t=>{
 const s=fixture(t);s.tr.owners=[1000,1000,1000,2000];await assert.rejects(s.actor.open(-20));assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.scopes.snapshot().loaded,false);
});
test('wrong chat, incomplete settings and unsupported types do not expose a partial title or defaults',async t=>{
 for(const edit of [s=>s.tr.chat.id=-21,s=>s.tr.chat.title='',s=>delete s.tr.chat.notification_settings.use_default_show_preview,s=>s.tr.chat.type={'@type':'chatTypeSecret',secret_chat_id:2}]){const s=fixture(t);edit(s);await assert.rejects(s.actor.open(-20));assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.actor.snapshot().title,'');}
});
test('no elapsed-clock proof means no resolved view rather than treating unknown timers as unmuted',async t=>{
 const s=fixture(t,false);await assert.rejects(s.actor.open(-20));assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.actor.snapshot().remainingMute,null);
});
test('same-target reads share a flight and a different target cannot overlap',async t=>{
 const s=fixture(t);s.tr.holdMethod='getChat';const work=s.actor.open(-20);await drain();assert.ok(s.tr.held);assert.equal(s.actor.open(-20),work);await assert.rejects(s.actor.open(-21),/正在核对/);s.tr.holdMethod='';s.tr.respond(s.tr.held);await work;assert.equal(s.tr.requests.filter(q=>q['@type']==='getChat').length,1);
});
test('a target update during an awaited response cannot overwrite the newer source',async t=>{
 const s=fixture(t);s.tr.holdMethod='getChat';const work=s.actor.open(-20);await drain();s.tr.event({'@type':'updateChatNotificationSettings',chat_id:-20,notification_settings:settings({mute_for:0})});s.tr.holdMethod='';s.tr.respond(s.tr.held);await assert.rejects(work);assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.actor.snapshot().title,'');
});
test('closing a pending view prevents later reads from opening or changing a chat',async t=>{
 const s=fixture(t);s.tr.holdMethod='getChat';const work=s.actor.open(-20);await drain();s.actor.suspend();s.tr.holdMethod='';s.tr.respond(s.tr.held);await assert.rejects(work);assert.equal(s.actor.snapshot().loaded,false);assert.ok(s.tr.requests.every(q=>['getMe','getScopeNotificationSettings','getChat'].includes(q['@type'])));
});
test('default source loss or disconnection clears title and blocks late view use',async t=>{
 const s=fixture(t);await s.actor.open(-20);s.scopes.suspend();assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.actor.snapshot().title,'');await s.actor.open(-20);s.tr.event({'@type':'updateConnectionState',state:{'@type':'connectionStateConnecting'}});assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.actor.snapshot().title,'');
});
test('authorization and mode changes invalidate current view and refuse fresh calls',async t=>{
 for(const edit of [s=>{s.allowed.value=false;s.tr.event({'@type':'updateAuthorizationState',authorization_state:{'@type':'authorizationStateWaitPhoneNumber'}});},s=>s.tr.synthetic=false]){const s=fixture(t);await s.actor.open(-20);edit(s);assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.actor.snapshot().title,'');await assert.rejects(s.actor.open(-20));}
});
test('monotonic chat mute countdown ignores wall-clock changes and expires conservatively',async t=>{
 const s=fixture(t);s.tr.chat.notification_settings=settings({use_default_mute_for:false});await s.actor.open(-20);t.mock.method(Date,'now',()=>0);s.time.value+=30000;assert.equal(s.actor.snapshot().remainingMute,30);s.time.value+=31000;assert.equal(s.actor.snapshot().remainingMute,0);s.time.value=1;assert.equal(s.actor.snapshot().loaded,false);
});
test('permanent stop rejects old results and releases subscriptions without reviving UI state',async t=>{
 const s=fixture(t);s.tr.holdMethod='getChat';const work=s.actor.open(-20);await drain();s.actor.stop();s.tr.holdMethod='';s.tr.respond(s.tr.held);await assert.rejects(work);await assert.rejects(s.actor.open(-20));s.tr.event({'@type':'updateChatTitle',chat_id:-20,title:'Late'});assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.actor.snapshot().busy,false);assert.equal(s.actor.snapshot().title,'');
});
test('invalid target IDs are rejected before any request and snapshots cannot mutate the view',async t=>{
 const s=fixture(t);for(const id of [0,1.5,NaN,Number.MAX_SAFE_INTEGER+1])await assert.rejects(s.actor.open(id));assert.equal(s.tr.requests.length,0);await s.actor.open(-20);s.actor.snapshot().title='PRIVATE_REPLACEMENT';assert.equal(s.actor.snapshot().title,'Synthetic target');
});
test('actual target-read timeout stays unavailable without automatically opening a new batch',async t=>{
 const s=fixture(t,true,25);s.tr.holdMethod='getChat';await assert.rejects(s.actor.open(-20));assert.equal(s.actor.snapshot().loaded,false);assert.equal(s.tr.requests.filter(q=>q['@type']==='getChat').length,1);
});
