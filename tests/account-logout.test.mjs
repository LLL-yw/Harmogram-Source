import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as turn } from 'node:timers/promises';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { AccountLogout } from '../entry/src/main/ets/core/AccountLogout.ts';
function setup(t) {
  let callback, auth='authorizationStateReady', frozen=false, freezes=0, now=1000, user=7;
  const sent=[], held=[]; let holdMe=false, logoutMode='ok';
  const transport={start(cb){callback=cb},send(payload){const r=JSON.parse(payload);sent.push(r);
    const reply=value=>callback(JSON.stringify({...value,'@extra':r['@extra']}));
    if(r['@type']==='getAuthorizationState')reply({'@type':auth});
    else if(r['@type']==='getMe'){if(holdMe)held.push({r,reply});else reply({'@type':'user',id:user,first_name:'Synthetic',type:{'@type':'userTypeRegular'}})}
    else if(r['@type']==='logOut'){if(logoutMode==='hold')held.push({r,reply});else reply(logoutMode==='ok'?{'@type':'ok'}:{'@type':'error',code:408,message:'sensitive raw error'})}
  },async stop(){callback=undefined}};
  const client=new TdClient(transport,1000);client.start();
  const logout=new AccountLogout(client,()=>auth==='authorizationStateReady'&&!frozen,()=>{frozen=true;++freezes},()=>now);
  client.subscribe(update=>{if(update['@type']==='updateAuthorizationState'){auth=update.authorization_state['@type'];logout.observe(auth)}});
  t.after(async()=>{logout.stop();await client.stop()});
  return {logout,sent,held,get freezes(){return freezes},set user(v){user=v},set now(v){now=v},set holdMe(v){holdMe=v},set mode(v){logoutMode=v},
    emit(type){callback(JSON.stringify({'@type':'updateAuthorizationState',authorization_state:{'@type':type}}))}};
}
test('prepare and cancel retain authorization and never issue logout',async t=>{
  const s=setup(t);await s.logout.prepare();assert.equal(s.logout.snapshot().plan.userId,7);s.logout.cancel();assert.equal(s.logout.snapshot().plan,undefined);assert.equal(s.freezes,0);assert.equal(s.sent.filter(r=>r['@type']==='logOut').length,0);
});
test('confirmation is isolated, single-use and rejects tampering and expired tokens',async t=>{
  const s=setup(t);await s.logout.prepare();const plan=s.logout.snapshot().plan;plan.name='Forged';await s.logout.commit(plan);assert.equal(s.freezes,0);
  await s.logout.prepare();const expired=s.logout.snapshot().plan;s.now=expired.expiresAt;await s.logout.commit(expired);assert.equal(s.freezes,0);
  await s.logout.commit(expired);assert.equal(s.sent.filter(r=>r['@type']==='logOut').length,0);
});
test('commit rereads the account and refuses a changed owner before freezing',async t=>{
  const s=setup(t);await s.logout.prepare();const plan=s.logout.snapshot().plan;s.user=8;await s.logout.commit(plan);assert.equal(s.freezes,0);assert.equal(s.logout.snapshot().locked,false);assert.equal(s.sent.filter(r=>r['@type']==='logOut').length,0);
});
test('an auth transition invalidates confirmation even if Ready returns later',async t=>{
  const s=setup(t);await s.logout.prepare();const plan=s.logout.snapshot().plan;s.emit('authorizationStateWaitPhoneNumber');s.emit('authorizationStateReady');await s.logout.commit(plan);assert.equal(s.freezes,0);
});
test('expiry while the final identity read is pending cannot submit logout',async t=>{
  const s=setup(t);await s.logout.prepare();const plan=s.logout.snapshot().plan;s.holdMe=true;const work=s.logout.commit(plan);await turn();s.now=plan.expiresAt;
  s.held.shift().reply({'@type':'user',id:7,first_name:'Synthetic',type:{'@type':'userTypeRegular'}});await work;assert.equal(s.freezes,0);
});
test('Ok acknowledges a request but does not claim logout complete before Closed',async t=>{
  const s=setup(t);await s.logout.prepare();const plan=s.logout.snapshot().plan;await s.logout.commit(plan);assert.equal(s.freezes,1);assert.equal(s.logout.snapshot().locked,true);assert.equal(s.logout.snapshot().completed,false);
  await assert.rejects(s.logout.commit(plan));assert.equal(s.sent.filter(r=>r['@type']==='logOut').length,1);s.emit('authorizationStateClosed');assert.equal(s.logout.snapshot().completed,true);
});
test('Closed received before acknowledgement is not alone proof of successful logout',async t=>{
  const s=setup(t);await s.logout.prepare();s.mode='hold';const work=s.logout.commit(s.logout.snapshot().plan);await turn();s.emit('authorizationStateClosed');assert.equal(s.logout.snapshot().completed,false);
  s.held.shift().reply({'@type':'ok'});await work;assert.equal(s.logout.snapshot().completed,true);
});
test('LoggingOut and Closed outrank a late request failure without false error display',async t=>{
  const s=setup(t);await s.logout.prepare();s.mode='hold';const work=s.logout.commit(s.logout.snapshot().plan);await turn();s.emit('authorizationStateLoggingOut');s.emit('authorizationStateClosed');
  s.held.shift().reply({'@type':'error',code:408,message:'raw private details'});await work;assert.equal(s.logout.snapshot().completed,true);assert.equal(s.logout.snapshot().error,'');
});
test('uncertain request results stay locked, sanitized and never automatically replay',async t=>{
  const s=setup(t);await s.logout.prepare();s.mode='timeout';await s.logout.commit(s.logout.snapshot().plan);assert.equal(s.logout.snapshot().completed,false);assert.equal(s.logout.snapshot().locked,true);assert.doesNotMatch(s.logout.snapshot().error,/sensitive/);await assert.rejects(s.logout.prepare());
  assert.equal(s.sent.filter(r=>r['@type']==='logOut').length,1);s.emit('authorizationStateLoggingOut');s.emit('authorizationStateClosed');assert.equal(s.logout.snapshot().completed,true);
});
test('stop cancels pending preparation and releases all identity fields',async t=>{
  const s=setup(t);s.holdMe=true;const work=s.logout.prepare();await turn();s.logout.stop();s.held.shift().reply({'@type':'user',id:7,first_name:'Late',type:{'@type':'userTypeRegular'}});await work;
  assert.deepEqual(s.logout.snapshot(),{busy:false,locked:false,completed:false,closed:false,notice:'',error:'',plan:undefined});
});
