import test from 'node:test';
import assert from 'node:assert/strict';
import {messageSchedule,isScheduledMessage} from '../entry/src/main/ets/core/MessageSchedule.ts';
import {ChatStore} from '../entry/src/main/ets/core/ChatStore.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
const at={'@type':'messageSchedulingStateSendAtDate',send_date:1800000000,repeat_period:0};
const row=(id=100,schedule=null,text='Normal_text',chat=8)=>({'@type':'message',id,chat_id:chat,date:1790000000,is_outgoing:true,can_be_saved:true,sending_state:null,scheduling_state:schedule,sender_id:{'@type':'messageSenderUser',user_id:1000},content:{'@type':'messageText',text:{'@type':'formattedText',text,entities:[]}}});
function store(t){const s=new ChatStore();t.after(()=>s.flush());s.mergeChat({'@type':'chat',id:8,title:'Synthetic',type:{'@type':'chatTypeBasicGroup',basic_group_id:80},unread_count:0,has_protected_content:false,positions:[{list:{'@type':'chatListMain'},order:'99',is_pinned:false}],last_message:row()});s.touchWindow(8);s.mergeHistory(8,[row()],s.currentRevision());return s}
class Controlled extends DemoTransport {
 requests=[];handlers=new Map();callback;
 start(fn){this.callback=fn;super.start(fn)}
 send(payload){const q=JSON.parse(payload);this.requests.push(q);if(this.handlers.has(q['@type'])){const r=this.handlers.get(q['@type'])(q);if(r!==undefined){this.callback(JSON.stringify({...r,'@extra':q['@extra']}));return}}super.send(payload)}
 event(r){this.callback(JSON.stringify(r))}
}
async function fixture(t){const tr=new Controlled(),client=new TdClient(tr,1200),service=new TelegramService(client,{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();return {tr,service}}
test('null or legacy-absent scheduling state is ordinary without synthesizing a future queue',()=>{
 for(const value of [{},{scheduling_state:null}]){assert.equal(isScheduledMessage(value),false);assert.deepEqual(messageSchedule(value),{kind:'none',known:true,sendDate:0,repeatPeriod:0})}
});
test('every non-null scheduling value is isolated even if malformed or from a future constructor',()=>{
 for(const state of [false,0,'scheduled',{},[],{'@type':'messageSchedulingStateFuture'},at])assert.equal(isScheduledMessage({scheduling_state:state}),true);
});
test('known date, online and video-processing states stay distinct descriptive states',()=>{
 assert.deepEqual(messageSchedule({scheduling_state:at}),{kind:'atDate',known:true,sendDate:1800000000,repeatPeriod:0});assert.equal(messageSchedule({scheduling_state:{'@type':'messageSchedulingStateSendWhenOnline'}}).kind,'whenOnline');assert.equal(messageSchedule({scheduling_state:{'@type':'messageSchedulingStateSendWhenVideoProcessed',send_date:1800000000}}).kind,'videoProcessing');
});
test('date and repeat fields are exact bounded integers and never coerced into a schedule',()=>{
 for(const patch of [{send_date:0},{send_date:-1},{send_date:2147483648},{send_date:'1800000000'},{send_date:1.5},{repeat_period:undefined},{repeat_period:123},{repeat_period:'0'}])assert.equal(messageSchedule({scheduling_state:{...at,...patch}}).known,false);
});
test('all pinned repeat periods including Test DC values are read metadata rather than sending permission',()=>{
 for(const repeat_period of [0,60,300,86400,604800,1209600,2592000,7862400,15724800,31536000])assert.equal(messageSchedule({scheduling_state:{...at,repeat_period}}).repeatPeriod,repeat_period);assert.equal(messageSchedule({scheduling_state:{'@type':'Future',send_date:1800000000}}).kind,'unknown');
});
test('scheduled live messages never enter an ordinary window',t=>{
 const s=store(t);for(const state of [at,{'@type':'messageSchedulingStateFuture'},false])s.apply({'@type':'updateNewMessage',message:row(101,state,'Hidden_scheduled')});assert.deepEqual(s.listMessages(8).map(r=>r.id),[100]);
});
test('history merging skips scheduled rows without changing an existing normal message with the same ID',t=>{
 const s=store(t);s.mergeHistory(8,[row(100,at,'Overwrite'),row(101,at,'Hidden'),row(102,null,'Ordinary')],s.currentRevision());assert.deepEqual(s.listMessages(8).map(r=>r.id),[100,102]);assert.equal(s.listMessages(8)[0].text,'Normal_text');
});
test('scheduled saved/failed updates cannot delete the ordinary old ID before their stream is classified',t=>{
 const s=store(t);for(const type of ['updateMessageSendSucceeded','updateMessageSendFailed'])s.apply({'@type':type,old_message_id:100,message:row(101,at,'Hidden')});assert.deepEqual(s.listMessages(8).map(r=>r.id),[100]);assert.equal(s.listMessages(8)[0].text,'Normal_text');
});
test('a genuinely unscheduled send result can still replace the old normal pending ID',t=>{
 const s=store(t);s.apply({'@type':'updateMessageSendSucceeded',old_message_id:100,message:row(101,null,'Actual_normal')});assert.deepEqual(s.listMessages(8).map(r=>r.id),[101]);assert.equal(s.listMessages(8)[0].text,'Actual_normal');
});
test('ordinary send/edit/retry merge APIs refuse scheduled values without altering prior content',t=>{
 const s=store(t);s.mergeSent(row(101,at,'Hidden'));s.mergeEdited(row(100,at,'Hidden_edit'),s.currentRevision());s.mergeResent(row(100,at,'Hidden_retry'),s.currentRevision());assert.deepEqual(s.listMessages(8).map(r=>r.id),[100]);assert.equal(s.listMessages(8)[0].text,'Normal_text');
});
test('scheduled last-message updates preserve the ordinary preview and last ID',t=>{
 const s=store(t),before=s.getChat(8);s.apply({'@type':'updateChatLastMessage',chat_id:8,last_message:row(101,at,'Hidden_preview'),positions:[{list:{'@type':'chatListMain'},order:'98',is_pinned:false}]});assert.equal(s.getChat(8).preview,before.preview);assert.equal(s.getChat(8).lastMessageId,100);assert.equal(s.getChat(8).order,'98');
});
test('new chat metadata containing a scheduled last message exposes neither its preview nor its ID',t=>{
 const s=store(t);s.mergeChat({'@type':'chat',id:9,title:'Scheduled_only',last_message:row(101,at,'Private_scheduled',9)});assert.equal(s.getChat(9).preview,'');assert.equal(s.getChat(9).lastMessageId,0);assert.equal(s.getChat(9).lastMessageDate,0);
});
test('scheduled document media never registers files in the ordinary store',t=>{
 const s=store(t),message=row(101,at);message.content={'@type':'messageDocument',document:{'@type':'document',file_name:'private.txt',mime_type:'text/plain',document:{'@type':'file',id:987,size:1,expected_size:1,local:{path:'',is_downloading_completed:false,can_be_downloaded:true}}}};s.apply({'@type':'updateNewMessage',message});assert.equal(s.getFile(987),undefined);assert.equal(s.listMessages(8).length,1);
});
test('a mixed scheduled ordinary history page fails before cursor or existing-window mutation',async t=>{
 const s=await fixture(t);s.tr.handlers.set('getChatHistory',()=>({'@type':'messages',messages:[row(100),row(101,null,'Second')]}));await s.service.openChat(8);s.tr.handlers.set('getChatHistory',()=>({'@type':'messages',messages:[row(1,at,'Scheduled_low_id')]}));await assert.rejects(s.service.loadHistory());assert.deepEqual(s.service.store.listMessages(8).map(r=>r.id),[100,101]);s.tr.handlers.set('getChatHistory',()=>({'@type':'messages',messages:[]}));await s.service.loadHistory();const requests=s.tr.requests.filter(q=>q['@type']==='getChatHistory');assert.equal(requests.at(-1).from_message_id,100);
});
test('return-to-latest rejects a scheduled page before replacing a normal window',async t=>{
 const s=await fixture(t);s.tr.handlers.set('getChatHistory',()=>({'@type':'messages',messages:[row()]}));await s.service.openChat(8);s.tr.handlers.set('getChatHistory',()=>({'@type':'messages',messages:[row(101,at,'Hidden')]}));await assert.rejects(s.service.returnToLatest());assert.equal(s.service.store.listMessages(8)[0].text,'Normal_text');
});
test('ordinary global and chat searches reject a mixed scheduled page without partial publication',async t=>{
 for(const chat of [0,8]){const s=await fixture(t);s.tr.handlers.set(chat?'searchChatMessages':'searchMessages',()=>({'@type':chat?'foundChatMessages':'foundMessages',total_count:2,messages:[row(),row(101,at,'Hidden')],next_from_message_id:1,next_offset:'bad_cursor'}));await s.service.search.search('Normal',chat);assert.deepEqual(s.service.search.snapshot().results,[]);assert.ok(s.service.search.snapshot().error)}
});
test('ordinary forum history rejects scheduled rows before showing the topic as loaded',async t=>{
 const s=await fixture(t),message={...row(1048576,at,'Hidden',11),topic_id:{'@type':'messageTopicForum',forum_topic_id:7}};s.tr.handlers.set('getForumTopicHistory',()=>({'@type':'messages',messages:[message]}));await s.service.forum.open(11,7);assert.equal(s.service.forum.snapshot().loaded,false);assert.deepEqual(s.service.forum.snapshot().messages,[]);
});
test('scheduled forum stream updates cannot mark normal history stale or replace an ordinary old ID',async t=>{
 const s=await fixture(t),normal={...row(1048576,null,'Forum_normal',11),topic_id:{'@type':'messageTopicForum',forum_topic_id:7}};s.tr.handlers.set('getForumTopicHistory',()=>({'@type':'messages',messages:[normal]}));await s.service.forum.open(11,7);const message={...normal,id:2097152,scheduling_state:at,content:row(1,at,'Hidden').content};s.tr.event({'@type':'updateNewMessage',message});s.tr.event({'@type':'updateMessageSendSucceeded',old_message_id:normal.id,message});assert.equal(s.service.forum.snapshot().stale,false);assert.deepEqual(s.service.forum.snapshot().messages.map(r=>r.id),[normal.id]);
});
test('the explicit synthetic fixture isolates actual emitted known/unknown scheduling events',async t=>{
 const s=await fixture(t);await s.service.openChat(15);assert.equal(s.service.store.listMessages(15).length,2);assert.equal(s.service.store.listMessages(15).some(r=>r.text.includes('Schedule_hidden')),false);assert.equal(s.service.store.getChat(15).preview,'Schedule_normal_visible');assert.ok(s.service.store.listMessages(15).some(r=>r.text==='Schedule_normal_visible'));
});
