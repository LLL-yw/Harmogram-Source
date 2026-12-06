import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as turn } from 'node:timers/promises';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { ContentProtection, chatPreview, messageSources } from '../entry/src/main/ets/core/ContentProtection.ts';
import { ContentWindowPolicy } from '../entry/src/main/ets/core/ContentWindowPolicy.ts';
const chat=(id,flag)=>({'@type':'chat',id,title:'Synthetic',type:{'@type':'chatTypePrivate',user_id:10},positions:[],...(flag===undefined?{}:{has_protected_content:flag})});
function fixture(t){const store=new ChatStore(),policy=new ContentWindowPolicy(),calls=[];policy.attach({async setPrivacy(value){calls.push(value)}});const content=new ContentProtection(store,policy);t.after(()=>{content.stop();policy.stop();store.clear()});return {store,policy,content,calls};}
test('unknown, malformed and missing protection metadata remain protected until a real false flag',async t=>{
  const {store,content,policy}=fixture(t);store.mergeChat(chat(1,undefined));assert.equal(store.getChat(1).hasProtectedContent,undefined);
  const scope=content.open();scope.update([1]);assert.equal(policy.snapshot().required,true);
  store.mergeChat(chat(1,'false'));assert.equal(store.getChat(1).hasProtectedContent,undefined);assert.equal(policy.snapshot().required,true);
  store.mergeChat(chat(1,false));await turn();assert.equal(policy.snapshot().required,false);
});
test('live protection updates synchronously require the OS before a UI consumer can publish new content',async t=>{
  const {store,content,policy,calls}=fixture(t);store.mergeChat(chat(1,false));const scope=content.open();scope.update([1]);assert.equal(policy.snapshot().required,false);
  store.apply({'@type':'updateChatHasProtectedContent',chat_id:1,has_protected_content:true});assert.equal(policy.snapshot().required,true);assert.equal(policy.snapshot().canRevealProtected,false);assert.deepEqual(calls,[true]);
  await turn();assert.equal(policy.snapshot().canRevealProtected,true);
  store.apply({'@type':'updateChatHasProtectedContent',chat_id:1,has_protected_content:false});await turn();assert.equal(policy.snapshot().required,false);assert.deepEqual(calls,[true,false]);
});
test('independent displayed-source scopes form a union and source lists are copied',async t=>{
  const {store,content,policy}=fixture(t);store.mergeChat(chat(1,false));store.mergeChat(chat(2,true));const a=content.open(),b=content.open();const ids=[2];a.update([1]);b.update(ids);ids[0]=1;
  assert.equal(policy.snapshot().required,true);a.close();assert.equal(policy.snapshot().required,true);b.close();await turn();assert.equal(policy.snapshot().required,false);
});
test('manual disable cannot remove automatic protection, and closing content preserves manual protection',async t=>{
  const {store,content,policy}=fixture(t);store.mergeChat(chat(2,true));const scope=content.open();policy.require('manual');scope.update([2]);policy.release('manual');assert.equal(policy.snapshot().required,true);
  policy.require('manual');scope.close();assert.equal(content.snapshot().required,false);assert.equal(policy.has('manual'),true);await turn();assert.equal(policy.snapshot().required,true);
});
test('invalid and absent source IDs are conservative; empty surfaces release their own demand',async t=>{
  const {content,policy}=fixture(t);const scope=content.open();for(const id of [0,NaN,Infinity,1.5,9007199254740992,-99]){scope.update([id]);assert.equal(policy.snapshot().required,true)}
  scope.update([]);await turn();assert.equal(policy.snapshot().required,false);
});
test('clear invalidates previous leases and an old component cannot reapply its demand',async t=>{
  const {content,policy}=fixture(t);const old=content.open();old.update([1]);content.clear();const next=content.open();old.update([1]);old.close();assert.equal(content.snapshot().surfaces,1);assert.equal(policy.snapshot().required,false);next.update([1]);await turn();assert.equal(policy.snapshot().required,true);
});
test('stopping an old content owner cannot disable a new account owner',async t=>{
  const {store,content,policy}=fixture(t);const next=new ContentProtection(store,policy);t.after(()=>next.stop());content.open().update([1]);next.open().update([2]);content.stop();await turn();assert.equal(policy.snapshot().required,true);next.stop();await turn();assert.equal(policy.snapshot().required,false);
});
test('store reset and malformed live flags cannot expose content through stale false metadata',async t=>{
  const {store,content,policy}=fixture(t);store.mergeChat(chat(1,false));const scope=content.open();scope.update([1]);store.apply({'@type':'updateChatHasProtectedContent',chat_id:1,has_protected_content:'false'});assert.equal(policy.snapshot().required,true);
  store.mergeChat(chat(1,false));await turn();assert.equal(policy.snapshot().required,false);store.clear();assert.equal(policy.snapshot().required,true);scope.close();await turn();assert.equal(policy.snapshot().required,false);
});
test('protected and unknown chat rows redact both cached message previews and local draft text',()=>{
  const row={id:1,title:'Synthetic',preview:'Private message',previewCanSave:true,draftText:'Private draft'};
  for(const flag of [true,undefined]) assert.equal(chatPreview({...row,hasProtectedContent:flag}),'受保护的消息');
  assert.equal(chatPreview({...row,hasProtectedContent:false}),'草稿：Private draft');
  assert.equal(chatPreview({...row,draftText:'',hasProtectedContent:false}),'Private message');
  assert.equal(row.preview,'Private message');
});
test('a late unprotected chat snapshot cannot overwrite a newer live protection update',async t=>{
  const {store,content,policy}=fixture(t);store.mergeChat(chat(1,false));const scope=content.open();scope.update([1]);const requestedAt=store.currentRevision();
  store.apply({'@type':'updateChatHasProtectedContent',chat_id:1,has_protected_content:true});
  store.applySocialSnapshot({'@type':'updateNewChat',chat:chat(1,false)},requestedAt);
  assert.equal(store.getChat(1).hasProtectedContent,true);await turn();assert.equal(policy.snapshot().canRevealProtected,true);assert.equal(content.snapshot().required,true);
});
test('non-exportable and unknown message sources require protection even in an ordinary chat',async t=>{
  const {store,content,policy}=fixture(t);store.mergeChat(chat(1,false));const scope=content.open();assert.deepEqual(messageSources([{chatId:1,canSave:true},{chatId:1,canSave:false},{chatId:2}]),[1,0]);scope.update(messageSources([{chatId:1,canSave:false}]));await Promise.resolve();assert.equal(policy.snapshot().required,true);
});
test('secret-chat content stays protected despite an explicit false ordinary-chat flag',async t=>{
  const {store,content,policy}=fixture(t);store.mergeChat({...chat(1,false),type:{'@type':'chatTypeSecret',secret_chat_id:1,user_id:10}});content.open().update([1]);await Promise.resolve();assert.equal(policy.snapshot().required,true);assert.equal(chatPreview(store.getChat(1)),'受保护的消息');
});
test('last-message export permission survives chat decoding and live preview changes',t=>{
  const {store}=fixture(t);const message={id:12,chat_id:1,'@type':'message',can_be_saved:true,content:{'@type':'messageText',text:{text:'visible'}}};store.mergeChat({...chat(1,false),last_message:message});assert.equal(chatPreview(store.getChat(1)),'visible');store.apply({'@type':'updateChatLastMessage',chat_id:1,last_message:{...message,can_be_saved:false},positions:[]});assert.equal(chatPreview(store.getChat(1)),'受保护的消息');
});
