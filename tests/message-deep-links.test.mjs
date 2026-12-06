import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as turn, setTimeout as delay } from 'node:timers/promises';
import { parseMessageDeepLink } from '../entry/src/main/ets/core/MessageDeepLink.ts';
import { incomingLinkKind, IncomingLinks } from '../entry/src/main/ets/core/IncomingLinks.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { MessageDeepLinks } from '../entry/src/main/ets/core/MessageDeepLinks.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
const message=(id=10485760)=>({'@type':'message',id,chat_id:3,date:1,content:{'@type':'messageText',text:{'@type':'formattedText',text:'Synthetic target',entities:[]}}});
const info=()=>({'@type':'messageLinkInfo',chat_id:3,is_public:true,message:message(),topic_id:null,media_timestamp:0,checklist_task_id:0,poll_option_id:'',for_album:false});
function setup(t){let callback,allowed=true;const sent=[],held=[];
  const transport={current:info(),hold:false,kind:'internalLinkTypeMessage',chatId:3,
    start(cb){callback=cb},send(payload){const r=JSON.parse(payload);sent.push(r);const reply=value=>callback(JSON.stringify({...value,'@extra':r['@extra']}));
      if(r['@type']==='getInternalLinkType')reply({'@type':this.kind,url:r.link});
      else if(r['@type']==='getMessageLinkInfo'){if(this.hold)held.push({r,reply});else reply(this.current)}
      else if(r['@type']==='getChat')reply({'@type':'chat',id:this.chatId,title:'Synthetic chat',type:{'@type':'chatTypeSupergroup',supergroup_id:30,is_channel:false},positions:[{list:{'@type':'chatListMain'},order:'123'}]});
    },async stop(){callback=undefined}};
  const client=new TdClient(transport,1000),store=new ChatStore();client.start();const links=new MessageDeepLinks(client,store,()=>allowed);
  t.after(async()=>{links.stop();store.flush();await client.stop()});return {links,store,transport,sent,held,set allowed(v){allowed=v},emit(v){callback(JSON.stringify(v))}};
}
test('public, private and tg message URLs canonicalize only equivalent owners and posts',()=>{
  const forms=['https://t.me/Alice_demo/42','https://telegram.me/alice_demo/42','tg://resolve?post=42&domain=alice_demo'];
  assert.equal(new Set(forms.map(v=>parseMessageDeepLink(v).signature)).size,1);
  assert.equal(parseMessageDeepLink('https://t.me/c/123/42').signature,parseMessageDeepLink('tg://privatepost?channel=123&post=42').signature);
  assert.notEqual(parseMessageDeepLink('https://t.me/alice/42').signature,parseMessageDeepLink('https://t.me/alice/43').signature);
});
test('duplicate, forged, overflow and action-bearing message links fail without exposing raw input',()=>{
  for(const url of ['https://t.me.evil/a/1','https://t.me@evil/a/1','https://t.me/a/0','https://t.me/a/2147483648','https://t.me/c/9007199254740992/1','tg://resolve?domain=a&post=1&%70ost=2','https://t.me/a/1?start=secret','https://t.me/a/1#x','https://t.me/invoice/1','https://t.me/a/1?t=%00','https://t.me/a/1?thread=1&thread=2'])assert.throws(()=>parseMessageDeepLink(url),e=>!e.message.includes('secret'));
});
test('special message destinations remain explicit even when an information response drops their options',()=>{
  for(const url of ['https://t.me/a/7/9','https://t.me/a/9?comment=4','https://t.me/a/9?%74=20','tg://privatepost?channel=3&post=9&thread=7'])assert.equal(parseMessageDeepLink(url).special,true);
  assert.equal(parseMessageDeepLink('https://t.me/a/9?single').special,false);
});
test('message inbox requests wait for account authorization and preserve the exact URL',()=>{
  const inbox=new IncomingLinks(),url='tg://privatepost?channel=123&post=42';assert.equal(incomingLinkKind(url),'message');inbox.receive(url);assert.equal(inbox.take(true,false),undefined);assert.equal(inbox.take(true,true).uri,url);
});
test('preview is read-only and confirmation rereads the same target without joining or marking it read',async t=>{
  const s=setup(t);await s.links.prepare('https://t.me/alice/42');assert.equal(s.links.snapshot().canOpen,true);const target=await s.links.confirm(s.links.snapshot().scope);assert.equal(target.messageId,10485760);
  assert.deepEqual([...new Set(s.sent.map(r=>r['@type']))].sort(),['getChat','getInternalLinkType','getMessageLinkInfo']);assert.equal(s.sent.filter(r=>r['@type']==='getMessageLinkInfo').length,2);
});
test('changed or missing messages cannot redirect a previously confirmed preview',async t=>{
  const s=setup(t);await s.links.prepare('https://t.me/alice/42');s.transport.current.message=message(20971520);await assert.rejects(s.links.confirm(s.links.snapshot().scope));assert.equal(s.links.snapshot().canOpen,false);
  s.transport.current.message=null;await s.links.prepare('https://t.me/alice/42');assert.equal(s.links.snapshot().canOpen,false);
});
test('forum/thread, media timestamp, album and unknown metadata never fall back to the main conversation',async t=>{
  const s=setup(t);
  for(const extra of [{topic_id:{'@type':'messageTopicForum',forum_topic_id:7}},{media_timestamp:12},{for_album:true},{topic_id:{'@type':'futureTopic',id:1}}]){s.transport.current={...info(),...extra};await s.links.prepare('https://t.me/alice/42');assert.equal(s.links.snapshot().canOpen,false)}
  s.transport.current=info();await s.links.prepare('https://t.me/alice/42?t=8');assert.equal(s.links.snapshot().canOpen,false);
});
test('deletion during a pending read prevents stale preview resurrection',async t=>{
  const s=setup(t);s.transport.hold=true;const work=s.links.prepare('https://t.me/alice/42');await turn();s.emit({'@type':'updateDeleteMessages',chat_id:3,message_ids:[10485760],is_permanent:true});s.held.shift().reply(info());await work;assert.equal(s.links.snapshot().loaded,false);
});
test('old page cleanup cannot clear a newer scope and authorization loss clears identity fields',async t=>{
  const s=setup(t);await s.links.prepare('https://t.me/alice/42');const old=s.links.snapshot().scope;await s.links.prepare('https://t.me/alice/43');s.links.close(old);assert.equal(s.links.snapshot().loaded,true);
  s.allowed=false;s.emit({'@type':'updateAuthorizationState',authorization_state:{'@type':'authorizationStateClosed'}});assert.equal(s.links.snapshot().title,'');assert.equal(s.links.snapshot().messageId,0);
});
test('server link classification and returned chat ownership are validated before exposing a target',async t=>{
  const s=setup(t);s.transport.kind='internalLinkTypePublicChat';await s.links.prepare('https://t.me/alice/42');assert.equal(s.links.snapshot().loaded,false);
  s.transport.kind='internalLinkTypeMessage';s.transport.chatId=4;await s.links.prepare('https://t.me/alice/42');assert.equal(s.links.snapshot().loaded,false);
});
test('synthetic message links locate a cache-external original and preserve the source draft',async t=>{
  const transport=new DemoTransport(),client=new TdClient(transport),service=new TelegramService(client,{apiId:1,apiHash:'0'.repeat(32),databaseEncryptionKey:'A'.repeat(43)+'=',databaseDirectory:'/demo',filesDirectory:'/demo-files'});t.after(()=>service.stop());await service.start();await delay(70);await service.openChat(1);service.composer.change('Source_draft');
  await service.links.prepare('https://t.me/tgx_demo/10');const target=await service.links.confirm(service.links.snapshot().scope);await service.openSearchResult(target.chat.id,target.messageId);assert.match(service.store.listMessages(3).find(m=>m.id===10*1048576).text,/深层搜索样例 00/);assert.equal(service.drafts.get(1).text,'Source_draft');
});
