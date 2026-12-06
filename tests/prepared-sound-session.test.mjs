import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { MessageNotificationRecovery } from '../entry/src/main/ets/core/MessageNotificationRecovery.ts';
import { SessionHost } from '../entry/src/main/ets/core/SessionHost.ts';
// Execute actual AppSession lifecycle code with inert unrelated platform types.
// Pool/file results below are fakes, never HarmonyOS filesystem evidence.
const source=await readFile('entry/src/main/ets/platform/AppSession.ets','utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext}}).outputText;
const make=new Function('SessionHost','ContentWindowPolicy','IncomingLinks','MessageNotificationRecovery',compiled.replace(/^import .*;\r?\n/gm,'').replace('export class ','class ')+'\nreturn AppSession;');
class Empty {stop(){}discardNotifications(){}}
function fixture(){const app=make(SessionHost,Empty,Empty,MessageNotificationRecovery);return app;}
function pool(retained=1){return {retained,stops:0,clears:0,fail:false,closed:false,snapshot(){return{supported:true,busy:false,prepared:this.closed?0:this.retained,retained:this.retained,leases:0,cleanupRequired:this.fail,error:this.fail?'known cleanup failure':''};},clean(){return !this.retained;},async stop(){this.stops++;this.closed=true;if(!this.fail)this.retained=0;},async clear(){this.clears++;if(this.fail)throw new Error('known cleanup failure');this.retained=0;}};}
function service(sounds){return {preparedNotificationSounds:sounds,savedNotificationSounds:{suspends:0,suspend(){this.suspends++;}},store:{},setVisible(){},async start(){},async stop(){await sounds.stop();}};}
test('same Service reconnect preserves its prepared pool rather than stopping it as retired',async()=>{const sounds=pool(),current=service(sounds);
  // Inject the unrelated content class without running windows or account APIs.
  const compiledWithContent=compiled.replace(/^import .*;\r?\n/gm,'').replace('export class ','class ');
  const App=new Function('SessionHost','ContentWindowPolicy','IncomingLinks','MessageNotificationRecovery','ContentProtection',compiledWithContent+'\nreturn AppSession;')(SessionHost,Empty,Empty,MessageNotificationRecovery,Empty);
  App.lock={snapshot(){return{ready:true,enabled:false,locked:false};}};
  await App.host.connect(current);await App.connect(current);assert.equal(sounds.stops,0);assert.equal(sounds.retained,1);
});
test('failed old pools remain visible in aggregated retained counts and an explicit clear recovers them',async()=>{const app=fixture(),old=pool(2),current=pool(1);old.fail=true;await app.host.connect(service(old));await app.retireSounds(app.current);await app.host.connect(service(current));const summary=app.preparedSoundSnapshot();assert.equal(summary.prepared,1);assert.equal(summary.retained,3);assert.equal(summary.cleanupRequired,true);summary.retained=99;assert.equal(app.preparedSoundSnapshot().retained,3);old.fail=false;await app.clearPreparedNotificationSounds();assert.equal(old.clears,1);assert.equal(current.clears,1);assert.equal(app.preparedSoundSnapshot().retained,0);});
test('one cleanup failure does not prevent explicitly clearing other owned pools and is not silently retried',async()=>{const app=fixture(),old=pool(2),current=pool(1);old.fail=true;await app.host.connect(service(old));await app.retireSounds(app.current);await app.host.connect(service(current));await assert.rejects(app.clearPreparedNotificationSounds());assert.equal(old.clears,1);assert.equal(current.clears,1);assert.equal(app.preparedSoundSnapshot().retained,2);assert.equal(app.preparedSoundSnapshot().cleanupRequired,true);assert.equal(old.clears,1);});
test('an accidentally retained reference to the current pool is counted and cleared only once',async()=>{const app=fixture(),sounds=pool(1);await app.host.connect(service(sounds));app.retiredSounds.add(sounds);assert.equal(app.preparedSoundSnapshot().retained,1);await app.clearPreparedNotificationSounds();assert.equal(sounds.clears,1);});
test('actual AppSession stop retains a failed old notification controller before stopping its sound pool',async()=>{const app=fixture(),sounds=pool(1),order=[];sounds.stop=async()=>{order.push('sound');sounds.closed=true;sounds.retained=0;};const messages={async stop(){order.push('message');throw new Error('cancel');},async clear(){order.push('retry');}};await app.host.connect(service(sounds));app.messageRecovery.track(messages);app.messages=messages;await app.stop();assert.equal(order[0],'message');assert.equal(order[1],'sound');assert.equal(app.messageRecoverySnapshot().retained,1);await app.clearRetiredMessageNotifications();assert.equal(app.messageRecoverySnapshot().retained,0);assert.equal(order.at(-1),'retry');});
