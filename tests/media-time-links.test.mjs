import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as tick} from 'node:timers/promises';
import {MediaTimeLinks} from '../entry/src/main/ets/core/MediaTimeLinks.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {decodeMessage} from '../entry/src/main/ets/core/Models.ts';
import {musicTrack} from '../entry/src/main/ets/core/MusicPlayer.ts';
import {parseMessageDeepLink} from '../entry/src/main/ets/core/MessageDeepLink.ts';
const file=id=>({'@type':'file',id,size:1000,local:{path:'/sandbox/original.m4a',is_downloading_completed:true}});
const message=(voice=false)=>({'@type':'message',id:(voice?801:703)*1048576,chat_id:2,is_outgoing:false,can_be_saved:true,content:voice?{'@type':'messageVoiceNote',voice_note:{'@type':'voiceNote',voice:file(201),duration:45,mime_type:'audio/ogg'},is_listened:false,caption:{text:'',entities:[]}}:{'@type':'messageAudio',audio:{'@type':'audio',audio:file(103),duration:45,title:'Owned fixture',performer:'Synthetic',file_name:'original.m4a'},caption:{text:'',entities:[]}}});
const track=(voice=false)=>musicTrack(decodeMessage(message(voice)).media);
function fixture(t){let callback,current=true,allowed=true;const calls=[],held=[],mode={voice:false,raw:{},props:{},chat:{},info:{},infoMessage:undefined,link:undefined,hold:false,onInfo:undefined};
 const raw=()=>({...message(mode.voice),...mode.raw});
 const client=new TdClient({start(fn){callback=fn},send(payload){const r=JSON.parse(payload);calls.push(r);const reply=value=>callback(JSON.stringify({...value,'@extra':r['@extra']}));const url=`https://t.me/media_demo/${mode.voice?801:703}?single&t=12`;
 if(r['@type']==='getMessage')reply(raw());
 else if(r['@type']==='getMessageProperties')reply({'@type':'messageProperties',can_be_saved:true,can_be_copied:true,can_get_link:false,can_get_media_timestamp_links:true,has_protected_content_by_current_user:false,has_protected_content_by_other_user:false,...mode.props});
 else if(r['@type']==='getChat')reply({'@type':'chat',id:2,type:{'@type':'chatTypeSupergroup',supergroup_id:20,is_channel:false},has_protected_content:false,...mode.chat});
 else if(r['@type']==='getMessageLink'){if(mode.hold)held.push(()=>reply(mode.link||{'@type':'messageLink',link:url,is_public:true}));else reply(mode.link||{'@type':'messageLink',link:url,is_public:true})}
 else if(r['@type']==='getMessageLinkInfo'){reply({'@type':'messageLinkInfo',chat_id:2,message:mode.infoMessage||raw(),media_timestamp:12,topic_id:null,checklist_task_id:0,poll_option_id:'',for_album:false,...mode.info});mode.onInfo?.()}
 },async stop(){}});client.start();const links=new MediaTimeLinks(client,()=>allowed);t.after(async()=>{links.stop();await client.stop()});return{client,links,mode,calls,held,current:()=>current,cancel(){current=false},deny(){allowed=false}}}
test('audio and voice progress links use explicit timestamp permission even when normal links are unavailable',async t=>{
 const s=fixture(t);for(const voice of [false,true]){s.mode.voice=voice;const result=await s.links.create(track(voice),12,s.current);assert.equal(result.url,`https://t.me/media_demo/${voice?801:703}?single&t=12`);assert.equal(result.seconds,12);assert.equal(result.isPublic,true);const request=s.calls.findLast(x=>x['@type']==='getMessageLink');assert.equal(request.media_timestamp,12);assert.equal(request.for_album,false);assert.equal(request.in_message_thread,false);assert.equal(request.checklist_task_id,0);assert.equal(request.poll_option_id,'')}
});
test('official single-and-time syntax selects one media while album-wide and comment targets stay guarded',async t=>{
 for(const url of ['https://t.me/media_demo/703?single&t=12','https://t.me/media_demo/703?t=0%3A12&single=1'])assert.equal(parseMessageDeepLink(url).timedCompatible,true);
 const s=fixture(t);s.mode.info.for_album=true;await assert.rejects(s.links.create(track(),12,s.current));s.mode.info={topic_id:{'@type':'messageTopicThread',message_thread_id:8}};await assert.rejects(s.links.create(track(),12,s.current));
});
test('invalid time, opaque local preview and absent or unsafe provenance cannot reach link generation',async t=>{
 const s=fixture(t);for(const seconds of [0,-1,NaN,Infinity,1.5,10000001,45])await assert.rejects(s.links.create(track(),seconds,s.current));
 for(const patch of [{id:'local-voice-preview-42'},{id:'0'},{id:'2147483648'},{sourceChatId:0},{sourceMessageId:undefined},{sourceMessageId:1.5},{sourceCanSave:false},{sourceCanSave:undefined},{kind:'video'}])await assert.rejects(s.links.create({...track(),...patch},12,s.current));assert.equal(s.calls.filter(x=>x['@type']==='getMessageLink').length,0);
});
test('save, copy, timestamp, protection, lifecycle and secret/topic checks cannot be bypassed by cached availability',async t=>{
 const s=fixture(t);const cases=[['props',{can_be_saved:false}],['props',{can_be_copied:false}],['props',{can_get_media_timestamp_links:false}],['props',{can_get_media_timestamp_links:undefined}],['props',{has_protected_content_by_current_user:true}],['props',{has_protected_content_by_other_user:true}],['chat',{has_protected_content:true}],['chat',{has_protected_content:undefined}],['chat',{type:{'@type':'chatTypeSecret',secret_chat_id:5}}],['raw',{can_be_saved:false}],['raw',{topic_id:{'@type':'messageTopicForum',forum_topic_id:7}}],['raw',{scheduling_state:{'@type':'messageSchedulingStateSendWhenOnline'}}],['raw',{sending_state:{'@type':'messageSendingStatePending'}}],['raw',{self_destruct_type:{'@type':'messageSelfDestructTypeImmediately'}}]];
 for(const [key,value]of cases){s.mode.raw={};s.mode.props={};s.mode.chat={};s.mode[key]=value;await assert.rejects(s.links.create(track(),12,s.current));}assert.equal(s.calls.filter(x=>x['@type']==='getMessageLink').length,0);
});
test('returned URLs cannot substitute a host, time, destination flag or non-message response',async t=>{
 const s=fixture(t);for(const link of [ {'@type':'ok',link:'https://t.me/media_demo/703?single&t=12',is_public:true},{'@type':'messageLink',link:'https://evil.example/703?t=12',is_public:true},{'@type':'messageLink',link:'http://t.me/media_demo/703?t=12',is_public:true},{'@type':'messageLink',link:'https://t.me/media_demo/703?single&t=13',is_public:true},{'@type':'messageLink',link:'https://t.me/media_demo/703?single&t=12&comment=2',is_public:true},{'@type':'messageLink',link:'https://t.me/media_demo/703?single&t=12',is_public:false}]){s.mode.link=link;await assert.rejects(s.links.create(track(),12,s.current),error=>!error.message.includes('evil.example'))}
});
test('link readback must resolve the same exact message, file, kind, duration and timestamp',async t=>{
 const s=fixture(t);for(const patch of [{chat_id:3},{media_timestamp:13},{checklist_task_id:1},{poll_option_id:'a'},{for_album:true}]){s.mode.info=patch;await assert.rejects(s.links.create(track(),12,s.current))}s.mode.info={};for(const raw of [{...message(),id:704*1048576},{...message(),chat_id:3},message(true),{...message(),content:{...message().content,audio:{...message().content.audio,audio:file(104)}}},{...message(),content:{...message().content,audio:{...message().content.audio,duration:44}}}]){s.mode.infoMessage=raw;await assert.rejects(s.links.create(track(),12,s.current))}
});
test('permissions are read again after link generation and readback before a URL can leave the core',async t=>{
 const s=fixture(t);s.mode.onInfo=()=>{s.mode.props={can_be_copied:false}};await assert.rejects(s.links.create(track(),12,s.current));assert.equal(s.calls.filter(x=>x['@type']==='getMessageProperties').length,2);
});
test('switching playback, closing the actor or losing authorization rejects late generated links',async t=>{
 for(const action of ['cancel','stop','deny']){const s=fixture(t);s.mode.hold=true;const work=s.links.create(track(),12,s.current);await tick();if(action==='stop')s.links.stop();else s[action]();s.held.shift()();await assert.rejects(work);assert.equal(s.calls.filter(x=>x['@type']==='getMessageLinkInfo').length,0)}
});
test('mutable caller metadata cannot redirect an in-flight source or returned link',async t=>{
 const s=fixture(t);s.mode.hold=true;const input=track(),work=s.links.create(input,12,s.current);await tick();input.id='201';input.sourceChatId=3;input.sourceMessageId=99;s.held.shift()();assert.equal((await work).url,'https://t.me/media_demo/703?single&t=12');assert.ok(s.calls.filter(x=>x['@type']==='getMessage').every(x=>x.chat_id===2&&x.message_id===703*1048576));
});
test('ordinary music conversion preserves valid source message identity for progress links',()=>{
 const result=track();assert.equal(result.sourceChatId,2);assert.equal(result.sourceMessageId,703*1048576);for(const sourceMessageId of [0,1.5,NaN,9007199254740992]){const media=decodeMessage(message()).media;media.sourceMessageId=sourceMessageId;assert.equal(musicTrack(media).sourceMessageId,undefined)}
});
test('actual synthetic service generates and consumes its own official-shaped progress links without altering a draft',async t=>{
 const service=new TelegramService(new TdClient(new DemoTransport({})),{apiId:1,apiHash:'0'.repeat(32),databaseEncryptionKey:'A'.repeat(43)+'=',databaseDirectory:'/demo',filesDirectory:'/demo-files'});t.after(()=>service.stop());await service.start();await service.openChat(1);service.composer.change('Progress_link_source');for(const voice of [false,true]){const generated=await service.mediaLinks.create(track(voice),12,()=>true);assert.match(generated.url,/\?single&t=12$/);await service.links.prepare(generated.url);assert.equal(service.links.snapshot()[voice?'canPlayVoice':'canPlayAudio'],true);const target=voice?await service.links.voiceTarget(service.links.snapshot().scope):await service.links.audioTarget(service.links.snapshot().scope);assert.equal(target.timestamp,12);assert.equal(target.media.file.id,voice?201:103);assert.equal(service.composer.snapshot().chatId,1);assert.equal(service.composer.snapshot().text,'Progress_link_source')}
});
