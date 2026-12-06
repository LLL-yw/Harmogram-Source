import test from 'node:test';
import assert from 'node:assert/strict';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {ChatStore} from '../entry/src/main/ets/core/ChatStore.ts';
import {MessageReactions} from '../entry/src/main/ets/core/MessageReactions.ts';
import {decodeReactions,reactionOptions} from '../entry/src/main/ets/core/ReactionModels.ts';
import {MessageSearch} from '../entry/src/main/ets/core/MessageSearch.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
const state=(chosen=false,emoji='👍',count=3)=>({'@type':'messageReactions',are_tags:false,can_get_added_reactions:true,reactions:[{'@type':'messageReaction',type:{'@type':'reactionTypeEmoji',emoji},total_count:count,is_chosen:chosen}]});
const msg=(chosen=false)=>({'@type':'message',id:10,chat_id:1,date:1,content:{'@type':'messageText',text:{text:'Hello',entities:[]}},interaction_info:{'@type':'messageInteractionInfo',reactions:state(chosen)}});
const available=(extra={})=>({'@type':'availableReactions',are_tags:false,allow_custom_emoji:true,unavailability_reason:null,
  top_reactions:[{type:{'@type':'reactionTypeEmoji',emoji:'👍'},needs_premium:false},{type:{'@type':'reactionTypeEmoji',emoji:'😍'},needs_premium:true}],
  recent_reactions:[{type:{'@type':'reactionTypeEmoji',emoji:'👍'},needs_premium:false}],popular_reactions:[{type:{'@type':'reactionTypePaid'},needs_premium:false},{type:{'@type':'reactionTypeCustomEmoji',custom_emoji_id:'9007199254740993'},needs_premium:false}],...extra});
class Transport{requests=[];callback;chosen=false;holdRead=false;options=available();pending=false;
  start(cb){this.callback=cb;}send(payload){const r=JSON.parse(payload);this.requests.push(r);if(!this.holdRead&&r['@type']==='getMessage')this.reply(r,{...msg(this.chosen),sending_state:this.pending?{'@type':'messageSendingStatePending'}:null});if(!this.holdRead&&r['@type']==='getMessageAvailableReactions')this.reply(r,this.options);}
  reply(r,v){this.callback?.(JSON.stringify({...v,'@extra':r['@extra']}));}emit(v){this.callback?.(JSON.stringify(v));}async stop(){this.callback=undefined;}calls(type){return this.requests.filter(r=>r['@type']===type);}}
function setup(t){const transport=new Transport(),client=new TdClient(transport,2000),store=new ChatStore(),reactions=new MessageReactions(client,store);client.start();client.subscribe(u=>store.apply(u));store.mergeChat({id:1,type:{'@type':'chatTypeBasicGroup',basic_group_id:2},positions:[{list:{'@type':'chatListMain'},order:'99'}]});store.touchWindow(1);store.mergeHistory(1,[msg()],store.currentRevision());t.after(async()=>{reactions.stop();store.clear();await client.stop();});return {transport,store,reactions,client};}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('reaction models bound counters and preserve custom int64 identifiers without enabling paid/custom choices',()=>{
  const decoded=decodeReactions({...state(),reactions:[...state().reactions,{type:{'@type':'reactionTypeCustomEmoji',custom_emoji_id:'9007199254740993'},total_count:2,is_chosen:true},{type:{'@type':'reactionTypePaid'},total_count:8},{type:{'@type':'reactionTypeEmoji',emoji:'bad\n'},total_count:3},{type:{'@type':'reactionTypeEmoji',emoji:'🔥'},total_count:-1}]});
  assert.deepEqual(decoded.entries.map(v=>v.kind),['emoji','custom','paid']);assert.equal(decoded.entries[1].key,'custom:9007199254740993');
  const options=reactionOptions(available());assert.deepEqual(options.choices,[{emoji:'👍',premium:false},{emoji:'😍',premium:true}]);assert.equal(options.allowed,true);assert.throws(()=>reactionOptions({...available(),are_tags:undefined}));
});
test('ordinary reaction add uses fresh availability and exact free emoji RPC with no optimistic count change',async t=>{
  const {transport,store,reactions}=setup(t),job=reactions.set(1,10,'👍',true);await tick();const r=transport.calls('addMessageReaction')[0];assert.deepEqual(r.reaction_type,{'@type':'reactionTypeEmoji',emoji:'👍'});assert.equal(r.is_big,false);assert.equal(r.update_recent_reactions,true);transport.reply(r,{'@type':'ok'});await job;
  assert.equal(store.listMessages(1)[0].reactions.entries[0].chosen,false);transport.emit({'@type':'updateMessageInteractionInfo',chat_id:1,message_id:10,interaction_info:{reactions:state(true,'👍',4)}});assert.equal(store.listMessages(1)[0].reactions.entries[0].count,4);
});
test('chosen reaction can be removed even if additions are restricted, without querying availability',async t=>{
  const {transport,reactions}=setup(t);transport.chosen=true;transport.options=available({unavailability_reason:{'@type':'reactionUnavailabilityReasonRestricted'}});const job=reactions.set(1,10,'👍',false);await tick();assert.equal(transport.calls('getMessageAvailableReactions').length,0);const r=transport.calls('removeMessageReaction')[0];assert.equal(r.reaction_type.emoji,'👍');transport.reply(r,{'@type':'ok'});await job;
});
test('premium, paid/custom alternatives and unavailable additions cannot send mutation RPC',async t=>{
  const {transport,reactions}=setup(t);await assert.rejects(reactions.set(1,10,'😍',true));await assert.rejects(reactions.set(1,10,'⭐',true));transport.options=available({unavailability_reason:{'@type':'reactionUnavailabilityReasonRestricted'}});await assert.rejects(reactions.set(1,10,'👍',true));assert.equal(transport.calls('addMessageReaction').length,0);assert.ok(!transport.requests.some(r=>/Paid|payment|Purchase/.test(r['@type'])));
});
test('message tags, unsettled messages and invalid parameters are refused',async t=>{
  const {transport,reactions}=setup(t);transport.options=available({are_tags:true});await assert.rejects(reactions.set(1,10,'👍',true));transport.pending=true;await assert.rejects(reactions.set(1,10,'👍',true));
  for(const [id,emoji] of [[0,'👍'],[NaN,'👍'],[10,''],[10,'bad\n']])await assert.rejects(reactions.set(1,id,emoji,true));assert.equal(transport.calls('addMessageReaction').length,0);
});
test('matching intent shares flight, opposite intent is blocked, and completed selected state is idempotent',async t=>{
  const {transport,reactions}=setup(t),job=reactions.set(1,10,'👍',true);assert.equal(reactions.set(1,10,'👍',true),job);await assert.rejects(reactions.set(1,10,'👍',false),/正在同步/);await tick();transport.reply(transport.calls('addMessageReaction')[0],{'@type':'ok'});await job;transport.chosen=true;await reactions.set(1,10,'👍',true);assert.equal(transport.calls('addMessageReaction').length,1);
});
test('new interaction update while reading a message prevents duplicate reaction based on a stale snapshot',async t=>{
  const {transport,reactions}=setup(t);transport.holdRead=true;const job=reactions.set(1,10,'👍',true),read=transport.calls('getMessage')[0];transport.emit({'@type':'updateMessageInteractionInfo',chat_id:1,message_id:10,interaction_info:{reactions:state(true)}});transport.reply(read,msg(false));await job;assert.equal(transport.calls('addMessageReaction').length,0);
});
test('menu shows server choices, protects selected updates, returns copies and isolates a canceled request',async t=>{
  const {transport,reactions}=setup(t);await reactions.open(1,10);assert.equal(reactions.snapshot().choices.length,2);reactions.snapshot().choices[0].emoji='mutated';assert.equal(reactions.snapshot().choices[0].emoji,'👍');
  transport.holdRead=true;const job=reactions.open(1,10),read=transport.calls('getMessage').at(-1),options=transport.calls('getMessageAvailableReactions').at(-1);reactions.clear();transport.reply(read,msg());transport.reply(options,available());await job;assert.equal(reactions.snapshot().chatId,0);
});
test('interaction updates survive late history/search snapshots and copies cannot mutate stored counts',async t=>{
  const {transport,client,store}=setup(t),revision=store.currentRevision();store.apply({'@type':'updateMessageInteractionInfo',chat_id:1,message_id:20,interaction_info:{reactions:state(true,'👍',4)}});store.mergeHistory(1,[{...msg(),id:20}],revision);assert.equal(store.listMessages(1).find(m=>m.id===20).reactions.entries[0].count,4);store.listMessages(1)[0].reactions.entries[0].count=99;assert.notEqual(store.listMessages(1)[0].reactions.entries[0].count,99);
  const search=new MessageSearch(client);t.after(()=>search.stop());const job=search.search('Hello',1),r=transport.calls('searchChatMessages')[0];transport.emit({'@type':'updateMessageInteractionInfo',chat_id:1,message_id:10,interaction_info:{reactions:state(true,'👍',4)}});transport.reply(r,{'@type':'foundChatMessages',messages:[msg()],total_count:1,next_from_message_id:0});await job;assert.equal(search.snapshot().results[0].reactions.entries[0].count,4);
});
test('closed controller hides private errors and cannot issue late mutation after a read',async t=>{
  const {transport,reactions}=setup(t);transport.holdRead=true;const job=reactions.set(1,10,'👍',true);reactions.stop();transport.reply(transport.calls('getMessage')[0],msg());await assert.rejects(job,/连接已关闭/);assert.equal(transport.calls('addMessageReaction').length,0);await assert.rejects(reactions.set(1,10,'👍',true));
});
test('offline ordinary reactions toggle counts and own state; restrictions still allow chosen removal',async t=>{
  const service=new TelegramService(new TdClient(new DemoTransport({prepare:async fixture=>`/demo/${fixture.fileName}`})),{apiId:1,apiHash:'a'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(2);const id=708*1048576;service.composer.change('Reaction_draft');
  await service.reactions.set(2,id,'👍',true);assert.equal(service.store.listMessages(2).find(m=>m.id===id).reactions.entries.find(r=>r.label==='👍').count,4);await service.reactions.set(2,id,'👍',false);assert.equal(service.store.listMessages(2).find(m=>m.id===id).reactions.entries.find(r=>r.label==='👍').count,3);assert.equal(service.composer.snapshot().text,'Reaction_draft');
  await service.openChat(3);await assert.rejects(service.reactions.set(3,300*1048576,'👍',true));await service.reactions.set(3,300*1048576,'❤️',false);assert.equal(service.store.listMessages(3).find(m=>m.id===300*1048576).reactions.entries.length,0);
});
