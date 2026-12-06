import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
const config={apiId:1,apiHash:'0'.repeat(32),databaseEncryptionKey:'A'.repeat(43)+'=',databaseDirectory:'/synthetic/db',filesDirectory:'/synthetic/files'};
class Transport extends DemoTransport {
  sent=[];held=[];hold=false;callback;
  start(cb){this.callback=cb;super.start(cb)}
  send(payload){const r=JSON.parse(payload);this.sent.push(r);if(this.hold&&r['@type']==='getAuthorizationState'){this.held.push(r);return}super.send(payload)}
  auth(type){this.callback(JSON.stringify({'@type':'updateAuthorizationState',authorization_state:{'@type':type}}))}
  reply(r,type){this.callback(JSON.stringify({'@type':type,'@extra':r['@extra']}))}
}
async function setup(t){const transport=new Transport(),service=new TelegramService(new TdClient(transport,1500),config);t.after(()=>service.stop());await service.start();await delay(70);return {service,transport}}
test('a saved Ready authorization is read directly without submitting phone or code',async t=>{
  const {service,transport}=await setup(t);assert.equal(service.auth.state,'authorizationStateReady');assert.ok(service.store.listChats().length);assert.equal(transport.sent.some(r=>r['@type'].startsWith('setAuthentication')||r['@type'].startsWith('checkAuthentication')),false);
});
test('manual authorization refresh is single-flight and a stale Ready response cannot overwrite Closed',async t=>{
  const {service,transport}=await setup(t);transport.hold=true;const first=service.refreshAuthorization(),second=service.refreshAuthorization();assert.equal(first,second);
  transport.auth('authorizationStateLoggingOut');transport.auth('authorizationStateClosed');transport.reply(transport.held.shift(),'authorizationStateReady');await first;
  assert.equal(service.auth.state,'authorizationStateClosed');assert.equal(service.store.listChats().length,0);await assert.rejects(service.refreshAuthorization());
});
test('confirmation cancellation preserves the current chat and unsent draft',async t=>{
  const {service,transport}=await setup(t);await service.openChat(1);service.composer.change('Keep_this_draft');await service.logout.prepare();service.logout.cancel();assert.equal(service.composer.snapshot().text,'Keep_this_draft');assert.ok(service.store.getChat(1));assert.equal(transport.sent.some(r=>r['@type']==='logOut'),false);
});
test('confirmed logout freezes account features, clears memory and cannot be repopulated by late updates',async t=>{
  const {service,transport}=await setup(t);await service.openChat(1);service.composer.change('Discard_after_confirmation');await service.logout.prepare();await service.logout.commit(service.logout.snapshot().plan);await delay(120);
  assert.equal(service.logout.snapshot().completed,true);assert.equal(service.auth.state,'authorizationStateClosed');assert.equal(service.store.listChats().length,0);assert.equal(service.composer.snapshot().text,'');
  transport.callback(JSON.stringify({'@type':'updateNewChat',chat:{'@type':'chat',id:99,title:'Late private chat',type:{'@type':'chatTypePrivate',user_id:999},positions:[{list:{'@type':'chatListMain'},order:'123'}]}}));
  assert.equal(service.store.getChat(99),undefined);await assert.rejects(service.openChat(1));await assert.rejects(service.sendText('blocked'));assert.equal(transport.sent.filter(r=>r['@type']==='logOut').length,1);
});
test('ordinary connection close does not call logOut and keeps encryption configuration intact',async t=>{
  const {service,transport}=await setup(t);await service.stop();assert.equal(transport.sent.some(r=>r['@type']==='logOut'),false);assert.equal(config.databaseEncryptionKey,'A'.repeat(43)+'=');
});
