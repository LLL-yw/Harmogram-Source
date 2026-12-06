import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {decodePoll,copyPoll,PollCache,pollStatus} from '../entry/src/main/ets/core/PollModels.ts';
import {demoPolls} from '../entry/src/main/ets/core/DemoPolls.ts';
import {decodeMessage,applyMessageContent,messageText,messageRenderFingerprint} from '../entry/src/main/ets/core/Models.ts';
import {ChatStore} from '../entry/src/main/ets/core/ChatStore.ts';
import {MessageSearch} from '../entry/src/main/ets/core/MessageSearch.ts';
import {ForumReader} from '../entry/src/main/ets/core/ForumReader.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
const poll=()=>demoPolls()[0];
const row=(chat=12,id=104857600,p=poll())=>({'@type':'message',chat_id:chat,id,date:1791000000,is_outgoing:false,sending_state:null,content:{'@type':'messagePoll',poll:p,description:{'@type':'formattedText',text:'',entities:[]},media:null,can_add_option:false}});
test('poll IDs retain exact int64 precision and unsafe or invalid numeric IDs are rejected',()=>{
 assert.equal(decodePoll(poll()).id,'9007199254740993');for(const id of [9007199254740992,'0','0001','9223372036854775808',1.5])assert.equal(decodePoll({...poll(),id}),undefined);assert.equal(decodePoll({...poll(),id:'-9'}).id,'-9');
});
test('unpublished poll options never expose raw counts, percentages, correct answers or explanations',()=>{
 const raw=demoPolls()[2];raw.can_see_results=false;const p=decodePoll(raw);assert.equal(p.resultsVisible,false);assert.equal(p.explanation,'');for(const option of p.options){assert.equal(option.voters,undefined);assert.equal(option.percentage,undefined);assert.equal(option.correct,false);}assert.doesNotMatch(JSON.stringify(p),/voters|percentage|合成/);
});
test('visible multi-choice percentages remain authoritative and are not normalized to sum to 100',()=>{
 const p=decodePoll(demoPolls()[1]);assert.deepEqual(p.options.map(o=>o.percentage),[67,50,50]);assert.equal(p.totalVoters,6);assert.deepEqual(p.options.filter(o=>o.chosen).map(o=>o.index),[0,2]);assert.deepEqual(p.order,[2,0,1]);assert.equal(p.options[p.order[0]].text,'电脑');
});
test('closed quiz exposes only the returned correct option and bounded explanation',()=>{
 const p=decodePoll(demoPolls()[2]);assert.equal(p.kind,'quiz');assert.equal(p.closed,true);assert.deepEqual(p.options.filter(o=>o.correct).map(o=>o.index),[1]);assert.match(p.explanation,/合成/);assert.match(pollStatus(p),/测验.*已结束/);
});
test('unknown capabilities and future types are labelled unknown rather than assigned permissive defaults',()=>{
 const raw=poll();delete raw.is_closed;delete raw.is_anonymous;delete raw.allows_multiple_answers;raw.type={'@type':'futurePoll'};const p=decodePoll(raw);assert.equal(p.flagsKnown,false);assert.equal(p.closed,undefined);assert.equal(p.anonymous,undefined);assert.match(pollStatus(p),/匿名状态未知.*暂未支持.*状态未知/);
});
test('invalid order uses the original received list and explicitly marks order unknown',()=>{
 for(const order of [[1,1,0],[3,0,1],[0,1],['0',1,2],undefined]){const p=decodePoll({...poll(),option_order:order});assert.equal(p.orderKnown,false);assert.deepEqual(p.order,[0,1,2]);}
});
test('malformed counts do not turn into fabricated zero votes or percentages',()=>{
 const raw=poll();raw.can_see_results=true;raw.total_voter_count=-1;raw.options[0].voter_count='4';raw.options[0].vote_percentage=101;const p=decodePoll(raw);assert.equal(p.totalVoters,undefined);assert.equal(p.options[0].voters,undefined);assert.equal(p.options[0].percentage,undefined);
});
test('malformed, excessive or empty question/options safely reject a poll without throwing',()=>{
 for(const value of [null,{}, {...poll(),question:{text:' '}},{...poll(),question:{text:'x'.repeat(301)}},{...poll(),options:[]},{...poll(),options:Array(101).fill(poll().options[0])}])assert.equal(decodePoll(value),undefined);const raw=poll();raw.options[0].text.text='x'.repeat(101);assert.equal(decodePoll(raw),undefined);
});
test('media and pending option flags survive as explicit presentation metadata',()=>{
 const raw=poll();raw.options[0].media={'@type':'pollMediaPhoto'};raw.options[0].is_being_chosen=true;const p=decodePoll(raw);assert.equal(p.options[0].hasMedia,true);assert.equal(p.options[0].pending,true);assert.equal(p.options[1].hasMedia,false);
});
test('poll decode and copy expose no writable option/order aliases to caller-owned data',()=>{
 const raw=poll(),p=decodePoll(raw),copy=copyPoll(p);copy.options[0].text='changed';copy.order[0]=2;assert.equal(p.options[0].text,'投票');assert.equal(p.order[0],0);p.options[0].text='client';assert.equal(raw.options[0].text.text,'投票');
});
test('poll message text, cache fingerprint and content replacement track the question and options',()=>{
 const raw=row(),m=decodeMessage(raw),before=messageRenderFingerprint(m);assert.equal(m.text,'[投票] 离线投票 · 下次先完善什么？');m.poll=decodePoll({...poll(),is_closed:true});assert.notEqual(messageRenderFingerprint(m),before);applyMessageContent(m,{'@type':'messageText',text:{text:'normal',entities:[]}});assert.equal(m.poll,undefined);assert.equal(m.text,'normal');assert.equal(messageText({'@type':'messagePoll',poll:{}}),'[投票暂不可用]');
});
test('live cache wins over every older snapshot and rejects mutation through its return values',()=>{
 const cache=new PollCache(),old=decodePoll(poll()),live={...poll(),is_closed:true};cache.receive(live);const a=cache.resolve(old);assert.equal(a.closed,true);a.options[0].text='changed';assert.equal(cache.resolve(old).options[0].text,'投票');cache.clear();assert.equal(cache.resolve(old).closed,false);
});
test('live cache is bounded and a malformed update cannot destroy an existing valid overlay',()=>{
 const cache=new PollCache(),p=poll();cache.receive({...p,is_closed:true});cache.receive({...p,options:[]});assert.equal(cache.resolve(decodePoll(p)).closed,true);for(let i=1;i<=500;i++)cache.receive({...p,id:String(i),is_closed:true});assert.equal(cache.resolve(decodePoll(p)).closed,false);assert.equal(cache.resolve(decodePoll({...p,id:'500'})).closed,true);
});
test('store updatePoll refreshes all forwarded copies of one poll and snapshot copies stay isolated',()=>{
 const store=new ChatStore();store.touchWindow(12);store.touchWindow(4);store.mergeHistory(12,[row()],0);store.mergeHistory(4,[row(4)],0);store.apply({'@type':'updatePoll',poll:{...poll(),is_closed:true}});for(const chat of [12,4])assert.equal(store.listMessages(chat)[0].poll.closed,true);const result=store.listMessages(12);result[0].poll.options[0].text='bad';assert.equal(store.listMessages(12)[0].poll.options[0].text,'投票');store.flush();
});
test('a late or newly requested stale history copy cannot roll back a live poll state',()=>{
 const store=new ChatStore();store.touchWindow(12);store.apply({'@type':'updatePoll',poll:{...poll(),is_closed:true}});store.mergeHistory(12,[row()],0);assert.equal(store.listMessages(12)[0].poll.closed,true);store.mergeHistory(12,[row()],store.currentRevision());assert.equal(store.listMessages(12)[0].poll.closed,true);store.clear();store.touchWindow(12);store.mergeHistory(12,[row()],0);assert.equal(store.listMessages(12)[0].poll.closed,false);store.flush();
});
test('live poll updates do not resurrect deleted messages or unrelated poll identities',()=>{
 const store=new ChatStore();store.touchWindow(12);store.mergeHistory(12,[row(),row(12,209715200,{...poll(),id:'2'})],0);store.apply({'@type':'updateDeleteMessages',chat_id:12,message_ids:[104857600],is_permanent:true});store.apply({'@type':'updatePoll',poll:{...poll(),is_closed:true}});store.mergeHistory(12,[row()],store.currentRevision());assert.deepEqual(store.listMessages(12).map(m=>m.id),[209715200]);assert.equal(store.listMessages(12)[0].poll.closed,false);store.flush();
});
function controlled(t){let cb;const calls=[],held=[];const transport={start(fn){cb=fn},send(payload){const q=JSON.parse(payload);calls.push(q);held.push({q,reply:value=>cb(JSON.stringify({...value,'@extra':q['@extra']}))})},async stop(){}};const client=new TdClient(transport,1000);client.start();t.after(()=>client.stop());return{client,calls,held,emit:value=>cb(JSON.stringify(value))};}
test('chat-scoped search handles updatePoll despite the absence of chat_id',async t=>{
 const s=controlled(t),search=new MessageSearch(s.client);t.after(()=>search.stop());const pending=search.search('离线投票',12);s.held.shift().reply({'@type':'foundChatMessages',messages:[row()],total_count:1,next_from_message_id:0});await pending;s.emit({'@type':'updatePoll',poll:{...poll(),is_closed:true}});assert.equal(search.snapshot().results[0].poll.closed,true);assert.equal(search.snapshot().chatId,12);
});
test('a poll update arriving before a search page overlays that stale page and survives clear/research',async t=>{
 const s=controlled(t),search=new MessageSearch(s.client);t.after(()=>search.stop());s.emit({'@type':'updatePoll',poll:{...poll(),is_closed:true}});const pending=search.search('离线投票',12);s.held.shift().reply({'@type':'foundChatMessages',messages:[row()],total_count:1,next_from_message_id:0});await pending;assert.equal(search.snapshot().results[0].poll.closed,true);search.clear();const second=search.search('离线投票',12);s.held.shift().reply({'@type':'foundChatMessages',messages:[row()],total_count:1,next_from_message_id:0});await second;assert.equal(search.snapshot().results[0].poll.closed,true);
});
test('forum snapshots receive poll overlays without marking the topic stale or changing target scope',async t=>{
 const s=controlled(t),store=new ChatStore(),reader=new ForumReader(s.client,store,()=>true);t.after(()=>{reader.stop();store.flush()});const pending=reader.open(11,7);s.held.shift().reply({'@type':'forumTopic',info:{'@type':'forumTopicInfo',chat_id:11,forum_topic_id:7,name:'Poll topic',is_closed:false,is_hidden:false}});while(!s.held.length)await delay(1);s.emit({'@type':'updatePoll',poll:{...poll(),is_closed:true}});s.held.shift().reply({'@type':'messages',messages:[{...row(11),topic_id:{'@type':'messageTopicForum',forum_topic_id:7}}]});await pending;const snap=reader.snapshot();assert.equal(snap.messages[0].poll.closed,true);assert.equal(snap.stale,false);assert.equal(snap.topicId,7);
});
test('a question-only live change refreshes the matching last-message preview',()=>{
 const store=new ChatStore();store.apply({'@type':'updateNewChat',chat:{'@type':'chat',id:12,title:'Poll',type:{'@type':'chatTypeBasicGroup'},last_message:row()}});store.touchWindow(12);store.mergeHistory(12,[row()],0);store.apply({'@type':'updatePoll',poll:{...poll(),question:{text:'New question'}}});assert.equal(store.listMessages(12)[0].text,'[投票] New question');assert.equal(store.getChat(12).preview,'[投票] New question');store.flush();
});
