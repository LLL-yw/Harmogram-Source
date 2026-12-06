import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as turn} from 'node:timers/promises';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {forwardFlags} from '../entry/src/main/ets/core/ForwardOptions.ts';
const ids=[100,200,300].map(x=>x*1048576),videoId=500*1048576;
const props=patch=>({'@type':'messageProperties',can_be_forwarded:true,can_be_copied:true,...patch});
class ControlledDemo extends DemoTransport {
 requests=[];handlers=new Map();callback;
 constructor(){super({})}
 start(fn){this.callback=fn;super.start(fn)}
 send(payload){const r=JSON.parse(payload);this.requests.push(r);const handler=this.handlers.get(r['@type']);if(!handler){super.send(payload);return}const value=handler(r);if(value)this.respond(r,value)}
 respond(r,value){this.callback?.(JSON.stringify({...value,'@extra':r['@extra']}))}
 calls(type){return this.requests.filter(r=>r['@type']===type)}
}
async function fixture(t){const transport=new ControlledDemo(),service=new TelegramService(new TdClient(transport,1000),{apiId:1,apiHash:'0'.repeat(32),databaseEncryptionKey:'A'.repeat(43)+'=',databaseDirectory:'/demo',filesDirectory:'/demo-files'});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(1);return{transport,service,actions:service.actions,selection:service.selection,store:service.store}}
function choose(s){s.selection.enter(1,ids[0]);s.selection.toggle(1,ids[1]);s.selection.toggle(1,ids[2])}
test('forward options default to preserving author and caption, with caption removal restricted to copies',()=>{
 assert.deepEqual(forwardFlags(),{sendCopy:false,removeCaption:false});assert.deepEqual(forwardFlags({hideAuthor:true}),{sendCopy:true,removeCaption:false});assert.deepEqual(forwardFlags({hideAuthor:true,removeCaption:true}),{sendCopy:true,removeCaption:true});for(const value of [null,[],true,'copy',{hideAuthor:1},{removeCaption:'yes'},{removeCaption:true},{hideAuthor:false,removeCaption:true}])assert.throws(()=>forwardFlags(value));
});
test('single forwarding preserves its existing author-header defaults',async t=>{
 const s=await fixture(t);await s.actions.forward(1,ids[0],2);const r=s.transport.calls('forwardMessages').at(-1);assert.equal(r.send_copy,false);assert.equal(r.remove_caption,false);await s.service.openChat(2);assert.ok(s.store.listMessages(2).at(-1).forwardLabel);
});
test('single copy forwarding emits the chosen flags and omits the original author without changing source text',async t=>{
 const s=await fixture(t),before=s.store.listMessages(1).find(m=>m.id===ids[0]).text;await s.actions.forward(1,ids[0],2,{hideAuthor:true});const r=s.transport.calls('forwardMessages').at(-1);await s.service.openChat(2);const copy=s.store.listMessages(2).at(-1);assert.equal(r.send_copy,true);assert.equal(r.remove_caption,false);assert.equal(copy.forwardLabel||'','');assert.equal(copy.text,before);assert.equal(s.store.listMessages(1).find(m=>m.id===ids[0]).text,before);
});
test('copy permission is independent from ordinary forwarding permission',async t=>{
 const s=await fixture(t);s.transport.handlers.set('getMessageProperties',()=>props({can_be_forwarded:false}));const target=await s.actions.inspect(1,ids[0]);assert.equal(target.canForward,false);assert.equal(target.canForwardCopy,true);await assert.rejects(s.actions.forward(1,ids[0],2));assert.equal(s.transport.calls('forwardMessages').length,0);await s.actions.forward(1,ids[0],2,{hideAuthor:true});assert.equal(s.transport.calls('forwardMessages').length,1);
});
test('ordinary forwarding permission cannot substitute for revoked content-copy permission',async t=>{
 const s=await fixture(t);s.transport.handlers.set('getMessageProperties',()=>props({can_be_copied:false}));const target=await s.actions.inspect(1,ids[0]);assert.equal(target.canForward,true);assert.equal(target.canForwardCopy,false);await assert.rejects(s.actions.forward(1,ids[0],2,{hideAuthor:true}));assert.equal(s.transport.calls('forwardMessages').length,0);await s.actions.forward(1,ids[0],2);assert.equal(s.transport.calls('forwardMessages').at(-1).send_copy,false);
});
test('caption removal affects only cloned media captions and preserves the original media and source caption',async t=>{
 const s=await fixture(t);await s.service.openChat(2);const original=s.store.listMessages(2).find(m=>m.id===videoId);assert.ok(original.media.caption);await s.actions.forward(2,videoId,1,{hideAuthor:true,removeCaption:true});const copy=s.store.listMessages(1).at(-1);assert.equal(copy.media.caption,'');assert.equal(copy.media.file.id,original.media.file.id);assert.equal(copy.media.width,original.media.width);assert.equal(copy.forwardLabel||'','');assert.equal(s.store.listMessages(2).find(m=>m.id===videoId).media.caption,original.media.caption);await s.actions.forward(2,videoId,1,{hideAuthor:true});assert.equal(s.store.listMessages(1).at(-1).media.caption,original.media.caption);
});
test('removing media captions never removes a plain-text message body',async t=>{
 const s=await fixture(t),body=s.store.listMessages(1).find(m=>m.id===ids[1]).text;await s.actions.forward(1,ids[1],2,{hideAuthor:true,removeCaption:true});await s.service.openChat(2);assert.equal(s.store.listMessages(2).at(-1).text,body);
});
test('an in-flight options object cannot change the already captured forwarding mode',async t=>{
 const s=await fixture(t);let held;s.transport.handlers.set('getMessageProperties',r=>{held=r});const options={hideAuthor:true,removeCaption:true},work=s.actions.forward(1,ids[0],2,options);await turn();options.hideAuthor=false;options.removeCaption=false;s.transport.respond(held,props());await work;const r=s.transport.calls('forwardMessages').at(-1);assert.equal(r.send_copy,true);assert.equal(r.remove_caption,true);
});
test('protection flags and unsupported secret destinations cannot be bypassed with copy flags',async t=>{
 const s=await fixture(t);s.transport.handlers.set('getMessageProperties',()=>props({has_protected_content_by_other_user:true}));await assert.rejects(s.actions.forward(1,ids[0],2,{hideAuthor:true}));assert.equal(s.transport.calls('forwardMessages').length,0);s.transport.handlers.delete('getMessageProperties');s.transport.handlers.set('getChat',r=>({'@type':'chat',id:r.chat_id,type:{'@type':'chatTypeSecret',secret_chat_id:9,user_id:1001}}));await assert.rejects(s.actions.forward(1,ids[0],9,{hideAuthor:true}));assert.equal(s.transport.calls('forwardMessages').length,0);
});
test('bulk preparation exposes copy permission separately and copies the exact sorted one-use selection',async t=>{
 const s=await fixture(t);choose(s);s.transport.handlers.set('getMessageProperties',()=>props({can_be_forwarded:false}));const plan=await s.selection.prepare();assert.equal(plan.canForward,false);assert.equal(plan.canForwardCopy,true);const result=await s.selection.forward(plan.id,2,{hideAuthor:true,removeCaption:true});assert.equal(result.accepted,3);const r=s.transport.calls('forwardMessages').at(-1);assert.deepEqual(r.message_ids,ids);assert.equal(r.send_copy,true);assert.equal(r.remove_caption,true);await assert.rejects(s.selection.forward(plan.id,2,{hideAuthor:true}));assert.equal(s.transport.calls('forwardMessages').length,1);await s.service.openChat(2);const copies=s.store.listMessages(2).filter(m=>m.outgoing&&m.id>1000*1048576);assert.equal(copies.length,3);assert.ok(copies.every(m=>!m.forwardLabel));
});
test('a copied public plan cannot widen unavailable bulk-copy permission',async t=>{
 const s=await fixture(t);choose(s);s.transport.handlers.set('getMessageProperties',r=>props({can_be_copied:r.message_id!==ids[1]}));const plan=await s.selection.prepare();assert.equal(plan.canForwardCopy,false);plan.canForwardCopy=true;await assert.rejects(s.selection.forward(plan.id,2,{hideAuthor:true}));assert.equal(s.transport.calls('forwardMessages').length,0);
});
test('bulk copy rechecks revoked permission instead of relying on the prepared plan',async t=>{
 const s=await fixture(t);choose(s);const plan=await s.selection.prepare();assert.equal(plan.canForwardCopy,true);s.transport.handlers.set('getMessageProperties',()=>props({can_be_copied:false}));await assert.rejects(s.selection.forward(plan.id,2,{hideAuthor:true}));assert.equal(s.transport.calls('forwardMessages').length,0);
});
test('invalid bulk options fail before consuming the valid confirmation plan or issuing more RPCs',async t=>{
 const s=await fixture(t);choose(s);const plan=await s.selection.prepare(),count=s.transport.requests.length;await assert.rejects(s.selection.forward(plan.id,2,{removeCaption:true}));assert.equal(s.transport.requests.length,count);const result=await s.selection.forward(plan.id,2,{hideAuthor:true});assert.equal(result.accepted,3);
});
test('single invalid options issue no source inspection, and copy forwarding leaves unrelated drafts intact',async t=>{
 const s=await fixture(t);s.service.composer.change('Forward_options_source');const count=s.transport.requests.length;await assert.rejects(s.actions.forward(1,ids[0],2,{hideAuthor:'yes'}));assert.equal(s.transport.requests.length,count);await s.actions.forward(1,ids[0],2,{hideAuthor:true});assert.equal(s.service.composer.snapshot().chatId,1);assert.equal(s.service.composer.snapshot().text,'Forward_options_source');
});
