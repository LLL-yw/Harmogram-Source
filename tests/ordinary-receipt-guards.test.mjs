import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
const at={'@type':'messageSchedulingStateSendAtDate',send_date:1800000000,repeat_period:0};
const ids=[100,200,300].map(n=>n*1048576);
const raw=(id=2000000000,chat=1,schedule=at,text='Unexpected_receipt')=>({'@type':'message',id,chat_id:chat,is_outgoing:true,date:1790000000,sending_state:null,scheduling_state:schedule,can_be_saved:true,content:{'@type':'messageText',text:{'@type':'formattedText',text,entities:[]}}});
const failed=(id=ids[0],schedule=null)=>({...raw(id,1,schedule,'Failed_original'),sending_state:{'@type':'messageSendingStateFailed',can_retry:true,retry_after:0,required_paid_message_star_count:0,error:{'@type':'error',code:500,message:'Synthetic_failure'}}});
class Controlled extends DemoTransport {
 requests=[];handlers=new Map();callback;
 start(fn){this.callback=fn;super.start(fn)}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.handlers.has(q['@type'])){const r=this.handlers.get(q['@type'])(q);if(r===null)return;if(r!==undefined){this.respond(q,r);return}}super.send(payload)}
 respond(q,r){this.callback(JSON.stringify({...r,'@extra':q['@extra']}))}
 calls(type){return this.requests.filter(q=>q['@type']===type)}
}
async function fixture(t,storage){const tr=new Controlled(),service=new TelegramService(new TdClient(tr,1200),{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='},undefined,storage);t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(1);return {tr,service,store:service.store,composer:service.composer}}
async function until(fn){for(let i=0;i<100;i++){if(fn())return;await delay(1)}assert.fail('Request was not dispatched')}
const attachment={id:'synthetic_attachment',kind:'document',path:'/synthetic/receipt.txt',fileName:'receipt.txt',size:4,width:0,height:0,duration:0,mimeType:'text/plain'};
test('ordinary text rejects every non-null schedule before reporting success or clearing its draft',async t=>{
 for(const state of [at,{'@type':'messageSchedulingStateFuture'},false,0,'scheduled']){const s=await fixture(t);s.composer.change('Keep_text');s.tr.handlers.set('sendMessage',q=>raw(2000000000,q.chat_id,state));await assert.rejects(s.composer.submit(),/未确认/);assert.equal(s.composer.snapshot().text,'Keep_text');assert.ok(s.composer.snapshot().error);assert.equal(s.store.listMessages(1).some(r=>r.id===2000000000),false);assert.equal(s.tr.calls('sendMessage').length,1)}
});
test('an invalid receipt retains reply and formatting rather than treating them as an accepted draft revision',async t=>{
 const s=await fixture(t);s.composer.change('Keep_bold_reply');s.composer.format(0,4,'bold');s.composer.reply(s.store.listMessages(1)[0]);const before=s.composer.snapshot();s.tr.handlers.set('sendMessage',()=>raw());await assert.rejects(s.composer.submit());assert.equal(s.composer.snapshot().replyId,before.replyId);assert.deepEqual(s.composer.snapshot().entities,before.entities);assert.equal(s.composer.snapshot().text,before.text);
});
test('attachment caption and file remain selected and protected after a scheduled ordinary receipt',async t=>{
 const protectedFiles=[],released=[];const s=await fixture(t,{async protect(f){protectedFiles.push(f.id)},async release(f){released.push(f.id)}});s.composer.change('Keep_caption');s.composer.attach(attachment);s.tr.handlers.set('sendMessage',()=>raw());await assert.rejects(s.composer.submit());assert.equal(s.composer.snapshot().attachment.id,attachment.id);assert.equal(s.composer.snapshot().text,'Keep_caption');assert.deepEqual(protectedFiles,[attachment.id]);assert.deepEqual(released,[]);
});
test('null and legacy-absent scheduling receipts still clear a normally accepted text draft',async t=>{
 const s=await fixture(t);for(const legacy of [false,true]){s.composer.change('Accepted_normal');s.tr.handlers.set('sendMessage',q=>{const r=raw(2000000000+(legacy?1:0),q.chat_id,null,'Accepted_normal');if(legacy)delete r.scheduling_state;return r});await s.composer.submit();assert.equal(s.composer.snapshot().text,'')}assert.equal(s.store.listMessages(1).some(r=>r.text==='Accepted_normal'),true);
});
test('coerced, fractional or unsafe receipt IDs and coerced chat IDs cannot acknowledge a normal send',async t=>{
 const s=await fixture(t);for(const patch of [{id:'2000000000'},{id:1.5},{id:9007199254740992},{id:0},{chat_id:'1'}]){s.composer.change('Keep_exact');s.tr.handlers.set('sendMessage',()=>({...raw(2000000000,1,null),...patch}));await assert.rejects(s.composer.submit());assert.equal(s.composer.snapshot().text,'Keep_exact')}
});
test('a late scheduled receipt cannot clear either draft after navigation to another chat',async t=>{
 const s=await fixture(t);s.composer.change('Original_draft');let held;s.tr.handlers.set('sendMessage',q=>{held=q;return null});const submit=s.composer.submit();const rejected=assert.rejects(submit);await until(()=>held);await s.service.openChat(8);s.composer.change('Other_draft');s.tr.respond(held,raw());await rejected;assert.equal(s.composer.snapshot().text,'Other_draft');await s.service.openChat(1);assert.equal(s.composer.snapshot().text,'Original_draft');assert.equal(s.tr.calls('sendMessage').length,1);
});
test('an uncertain ordinary send dispatch is not automatically retried',async t=>{
 const s=await fixture(t);s.composer.change('No_auto_retry');s.tr.handlers.set('sendMessage',()=>raw());await assert.rejects(s.composer.submit());await delay(30);assert.equal(s.tr.calls('sendMessage').length,1);assert.equal(s.composer.snapshot().text,'No_auto_retry');
});
test('a scheduled retry source is rejected before resendMessages even with retry permission',async t=>{
 const s=await fixture(t);s.store.apply({'@type':'updateNewMessage',message:failed()});s.tr.handlers.set('getMessage',()=>failed(ids[0],at));await assert.rejects(s.service.sender.retry(1,ids[0]));assert.equal(s.tr.calls('resendMessages').length,0);assert.equal(s.store.listMessages(1).find(r=>r.id===ids[0]).state,'failed');
});
test('a scheduled retry receipt retains the original failed ID instead of deleting it first',async t=>{
 const s=await fixture(t);s.store.apply({'@type':'updateNewMessage',message:failed()});s.tr.handlers.set('getMessage',()=>failed());s.tr.handlers.set('resendMessages',()=>({'@type':'messages',messages:[raw()]}));await assert.rejects(s.service.sender.retry(1,ids[0]),/仍保留/);assert.equal(s.store.isDeleted(1,ids[0]),false);assert.equal(s.store.listMessages(1).find(r=>r.id===ids[0]).state,'failed');assert.equal(s.store.listMessages(1).some(r=>r.id===2000000000),false);
});
test('an ordinary retry receipt can still replace the failed old ID and merge the new normal message',async t=>{
 const s=await fixture(t);s.store.apply({'@type':'updateNewMessage',message:failed()});s.tr.handlers.set('getMessage',()=>failed());s.tr.handlers.set('resendMessages',()=>({'@type':'messages',messages:[raw(2000000000,1,null,'Retried_normal')]}));await s.service.sender.retry(1,ids[0]);assert.equal(s.store.isDeleted(1,ids[0]),true);assert.equal(s.store.listMessages(1).some(r=>r.text==='Retried_normal'),true);
});
test('ordinary action inspection rejects scheduled source content even with all ordinary permissions',async t=>{
 const s=await fixture(t);s.tr.handlers.set('getMessage',q=>raw(q.message_id,q.chat_id,false));s.tr.handlers.set('getMessageProperties',()=>({'@type':'messageProperties',can_be_replied:true,can_be_edited:true,can_be_deleted_for_all_users:true,can_be_forwarded:true,can_be_copied:true}));await assert.rejects(s.service.actions.inspect(1,ids[2]));await assert.rejects(s.service.actions.requireReply(1,ids[2]));await assert.rejects(s.service.actions.edit(1,ids[2],'Changed'));await assert.rejects(s.service.actions.forward(1,ids[2],2));await assert.rejects(s.service.actions.remove(1,ids[2],true));assert.equal(s.tr.requests.some(q=>['editMessageText','forwardMessages','deleteMessages'].includes(q['@type'])),false);
});
test('a reply becoming scheduled after selection prevents the ordinary send without clearing reply or text',async t=>{
 const s=await fixture(t);s.composer.change('Reply_kept');s.composer.reply(s.store.listMessages(1)[0]);const reply=s.composer.snapshot().replyId;s.tr.handlers.set('getMessage',q=>raw(q.message_id,q.chat_id,at));await assert.rejects(s.composer.submit());assert.equal(s.tr.calls('sendMessage').length,0);assert.equal(s.composer.snapshot().replyId,reply);assert.equal(s.composer.snapshot().text,'Reply_kept');
});
test('a scheduled edit receipt retains the separate edit buffer and original normal draft',async t=>{
 const s=await fixture(t);s.composer.change('Normal_draft_kept');const original=s.store.listMessages(1).find(r=>r.id===ids[2]);s.composer.edit(original);s.composer.change('Edit_buffer_kept');s.tr.handlers.set('editMessageText',()=>raw(ids[2],1,at,'Unexpected_edit'));await assert.rejects(s.composer.submit());assert.equal(s.composer.snapshot().editingId,ids[2]);assert.equal(s.composer.snapshot().text,'Edit_buffer_kept');assert.equal(s.store.listMessages(1).find(r=>r.id===ids[2]).text,original.text);s.composer.cancelEdit();assert.equal(s.composer.snapshot().text,'Normal_draft_kept');
});
test('single forward and content-copy modes reject scheduled target receipts without normal merging',async t=>{
 const s=await fixture(t);s.store.touchWindow(2);s.tr.handlers.set('forwardMessages',()=>({'@type':'messages',messages:[raw(2000000000,2,at)]}));for(const options of [undefined,{hideAuthor:true}])await assert.rejects(s.service.actions.forward(1,ids[0],2,options));assert.equal(s.store.listMessages(2).length,0);assert.equal(s.tr.calls('forwardMessages').length,2);
});
test('bulk forwarding classifies scheduled slots as uncertain and keeps their selected source IDs',async t=>{
 const s=await fixture(t);s.store.touchWindow(2);s.service.selection.enter(1,ids[0]);s.service.selection.toggle(1,ids[1]);const plan=await s.service.selection.prepare();s.tr.handlers.set('forwardMessages',()=>({'@type':'messages',messages:[raw(2000000000,2,at),raw(2000000001,2,null,'Actual_forward')]}));const outcome=await s.service.selection.forward(plan.id,2);assert.deepEqual(outcome,{accepted:1,failed:0,uncertain:1});assert.deepEqual(s.service.selection.snapshot().ids,[ids[0]]);assert.deepEqual(s.store.listMessages(2).map(r=>r.id),[2000000001]);await assert.rejects(s.service.selection.forward(plan.id,2));assert.equal(s.tr.calls('forwardMessages').length,1);
});
test('fresh scheduled source blocks a prepared bulk operation before forward dispatch',async t=>{
 const s=await fixture(t);s.service.selection.enter(1,ids[0]);const plan=await s.service.selection.prepare();s.tr.handlers.set('getMessage',q=>raw(q.message_id,q.chat_id,at));await assert.rejects(s.service.selection.forward(plan.id,2));assert.equal(s.tr.calls('forwardMessages').length,0);assert.deepEqual(s.service.selection.snapshot().ids,[ids[0]]);
});
test('a forum scheduled send receipt retains its topic draft, enters uncertainty and blocks repeat submission',async t=>{
 const s=await fixture(t);await s.service.social.chat(11);await s.service.social.group(11);await s.service.openChat(11);s.composer.change('Main_forum_kept');const scope=s.service.topicComposer.open(11,7);s.service.topicComposer.setText(scope,'Topic_draft_kept');s.tr.handlers.set('sendMessage',q=>({...raw(2000000000,11,at),topic_id:q.topic_id}));await s.service.topicComposer.send(scope);assert.equal(s.service.topicComposer.snapshot().text,'Topic_draft_kept');assert.equal(s.service.topicComposer.snapshot().uncertain,true);assert.equal(s.service.topicComposer.snapshot().notice,'');await assert.rejects(s.service.topicComposer.send(scope));assert.equal(s.tr.calls('sendMessage').length,1);assert.equal(s.composer.snapshot().text,'Main_forum_kept');
});
test('a scheduled forum reply source cannot be selected or submitted as an ordinary reply',async t=>{
 const s=await fixture(t);await s.service.social.chat(11);await s.service.social.group(11);const scope=s.service.topicComposer.open(11,7);s.tr.handlers.set('getMessage',q=>({...raw(q.message_id,11,at),topic_id:{'@type':'messageTopicForum',forum_topic_id:7}}));await s.service.topicComposer.selectReply(scope,20*1048576);assert.ok(s.service.topicComposer.snapshot().error);assert.equal(s.service.topicComposer.snapshot().reply,undefined);assert.equal(s.tr.calls('sendMessage').length,0);
});
test('the explicit malformed-receipt demo returns an error with input retained and no fabricated normal message',async t=>{
 const s=await fixture(t);await s.service.openChat(16);s.composer.change('Demo_receipt_kept');await assert.rejects(s.composer.submit());assert.equal(s.composer.snapshot().text,'Demo_receipt_kept');assert.equal(s.store.listMessages(16).length,1);assert.equal(s.store.listMessages(16).some(r=>r.text==='Demo_receipt_kept'),false);await s.service.openChat(16);assert.equal(s.store.listMessages(16).length,1);assert.equal(s.composer.snapshot().text,'Demo_receipt_kept');
});
