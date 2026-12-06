import test from 'node:test';
import assert from 'node:assert/strict';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {ChatHistoryActions} from '../entry/src/main/ets/core/ChatHistoryActions.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
class Transport{requests=[];callback;start(cb){this.callback=cb;}send(payload){this.requests.push(JSON.parse(payload));}async stop(){this.callback=undefined;}reply(r,v){this.callback?.(JSON.stringify({...v,'@extra':r['@extra']}));}}
const wire=(self=true,all=false,title='Chat')=>({'@type':'chat',id:1,title,type:{'@type':'chatTypePrivate',user_id:2},can_be_deleted_only_for_self:self,can_be_deleted_for_all_users:all,draft_message:null});
function setup(t){const transport=new Transport(),client=new TdClient(transport,2000);let busy=false,block='';const actions=new ChatHistoryActions(client,()=>busy,()=>block);client.start();t.after(async()=>{actions.stop();await client.stop();});return {transport,actions,setBusy:v=>busy=v,setBlock:v=>block=v};}
async function inspect(f,value=wire()){const job=f.actions.inspect(1);f.transport.reply(f.transport.requests.at(-1),value);return job;}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('history inspect only reads fresh server capabilities and refuses guessed flags',async t=>{
  const f=setup(t),info=await inspect(f,wire(false,false));assert.equal(info.canSelf,false);assert.equal(info.canAll,false);assert.equal(f.transport.requests[0]['@type'],'getChat');
  info.canSelf=true;await assert.rejects(f.actions.confirm(info.id,false,false));assert.equal(f.transport.requests.length,1);
});
test('clear-self rechecks permissions and emits only the exact deleteChatHistory scope',async t=>{
  const f=setup(t),info=await inspect(f),job=f.actions.confirm(info.id,false,false);assert.equal(f.actions.confirm(info.id,false,false),job);
  f.transport.reply(f.transport.requests.at(-1),wire());await tick();const r=f.transport.requests.at(-1);
  assert.equal(r['@type'],'deleteChatHistory');assert.equal(r.chat_id,1);assert.equal(r.remove_from_chat_list,false);assert.equal(r.revoke,false);f.transport.reply(r,{'@type':'ok'});await job;
  assert.ok(!f.transport.requests.some(r=>r['@type']==='deleteChat'));await assert.rejects(f.actions.confirm(info.id,false,false));
});
test('clear-for-all is distinct from local removal and invalid combined removal/revoke is rejected',async t=>{
  const f=setup(t),info=await inspect(f,wire(true,true));await assert.rejects(f.actions.confirm(info.id,true,true));
  const job=f.actions.confirm(info.id,false,true);f.transport.reply(f.transport.requests.at(-1),wire(true,true));await tick();const r=f.transport.requests.at(-1);assert.equal(r.revoke,true);assert.equal(r.remove_from_chat_list,false);f.transport.reply(r,{'@type':'ok'});await job;
});
test('remove-self uses remove_from_chat_list without invoking group deletion',async t=>{
  const f=setup(t),info=await inspect(f),job=f.actions.confirm(info.id,true,false);f.transport.reply(f.transport.requests.at(-1),wire());await tick();const r=f.transport.requests.at(-1);assert.equal(r['@type'],'deleteChatHistory');assert.equal(r.remove_from_chat_list,true);assert.equal(r.revoke,false);f.transport.reply(r,{'@type':'ok'});await job;
});
test('revoked permissions and changed title at confirmation prevent the mutation RPC',async t=>{
  const f=setup(t);for(const value of [wire(false,false),wire(true,false,'Renamed')]){const info=await inspect(f),job=f.actions.confirm(info.id,false,false);f.transport.reply(f.transport.requests.at(-1),value);await assert.rejects(job);}
  assert.ok(f.transport.requests.every(r=>r['@type']==='getChat'));
});
test('replaced, canceled and expired confirmation IDs cannot authorize a deletion',async t=>{
  const f=setup(t),first=await inspect(f),second=await inspect(f);await assert.rejects(f.actions.confirm(first.id,false,false));f.actions.cancel(first.id);f.actions.cancel(second.id);await assert.rejects(f.actions.confirm(second.id,false,false));
  t.mock.method(Date,'now',()=>100000);const expired=await inspect(f);t.mock.method(Date,'now',()=>400001);await assert.rejects(f.actions.confirm(expired.id,false,false),/过期/);assert.ok(f.transport.requests.every(r=>r['@type']==='getChat'));
});
test('inspection deduplicates same chat, validates identities and isolates another pending inspection',async t=>{
  const f=setup(t);for(const id of [0,1.5,NaN])await assert.rejects(f.actions.inspect(id));
  const one=f.actions.inspect(1);assert.equal(f.actions.inspect(1),one);const two=f.actions.inspect(2);f.transport.reply(f.transport.requests[0],wire());await assert.rejects(one);
  f.transport.reply(f.transport.requests[1],{...wire(),id:2});assert.equal((await two).chatId,2);
  const malformed=f.actions.inspect(1);f.transport.reply(f.transport.requests.at(-1),{...wire(),id:99});await assert.rejects(malformed);
});
test('message sending and prepared drafts block unsafe removal while still permitting clear-history',async t=>{
  const f=setup(t);f.setBusy(true);await assert.rejects(f.actions.inspect(1),/发送/);f.setBusy(false);f.setBlock('请先处理草稿');const info=await inspect(f);assert.equal(info.removeBlockedReason,'请先处理草稿');await assert.rejects(f.actions.confirm(info.id,true,false),/草稿/);
  const job=f.actions.confirm(info.id,false,false);f.transport.reply(f.transport.requests.at(-1),wire());await tick();f.transport.reply(f.transport.requests.at(-1),{'@type':'ok'});await job;
});
test('remote drafts arriving after preview prevent removal, and stop prevents a late permission read from deleting',async t=>{
  const f=setup(t),info=await inspect(f),job=f.actions.confirm(info.id,true,false);f.transport.reply(f.transport.requests.at(-1),{...wire(),draft_message:{'@type':'draftMessage'}});await assert.rejects(job);assert.ok(f.transport.requests.every(r=>r['@type']==='getChat'));
  const next=await inspect(f),stopping=f.actions.confirm(next.id,false,false);f.actions.stop();f.transport.reply(f.transport.requests.at(-1),wire());await assert.rejects(stopping,/连接已关闭/);await assert.rejects(f.actions.inspect(1));
});
test('mutation errors are uncertain, private server text is hidden and retry needs a new preview',async t=>{
  const f=setup(t),info=await inspect(f),job=f.actions.confirm(info.id,false,false);await assert.rejects(f.actions.confirm(info.id,true,false),/正在提交/);f.transport.reply(f.transport.requests.at(-1),wire());await tick();f.transport.reply(f.transport.requests.at(-1),{'@type':'error',code:500,message:'private-error'});
  await assert.rejects(job,e=>e.message.includes('检查同步结果')&&!e.message.includes('private'));await assert.rejects(f.actions.confirm(info.id,false,false),/过期/);
});
test('offline clear preserves draft, blocks its removal, then removes only the explicitly empty-draft chat',async t=>{
  const service=new TelegramService(new TdClient(new DemoTransport()),{apiId:1,apiHash:'a'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(4);service.composer.change('History_draft_keep');await service.drafts.flush(4);
  const before=service.store.messageCount(4),info=await service.historyActions.inspect(4);assert.equal(info.canAll,true);assert.match(info.removeBlockedReason,/草稿/);await assert.rejects(service.historyActions.confirm(info.id,true,false));
  await service.historyActions.confirm(info.id,false,false);assert.ok(before>0);assert.equal(service.store.messageCount(4),0);assert.equal(service.composer.snapshot().text,'History_draft_keep');assert.notEqual(service.store.getChat(4).order,'0');
  service.composer.change('');await service.drafts.flush(4);const remove=await service.historyActions.inspect(4);assert.equal(remove.removeBlockedReason,'');await service.historyActions.confirm(remove.id,true,false);assert.equal(service.store.getChat(4).order,'0');assert.equal(service.store.getChat(1).isPinned,true);
});
