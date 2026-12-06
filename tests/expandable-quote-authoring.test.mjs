import test from 'node:test';
import assert from 'node:assert/strict';
import {quoteText,messageTextParts} from '../entry/src/main/ets/core/BlockQuote.ts';
import {styleText,textRuns} from '../entry/src/main/ets/core/TextStyles.ts';
import {blockCodeText} from '../entry/src/main/ets/core/BlockCode.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
const e=(offset,length,type,fields={})=>({'@type':'textEntity',offset,length,type:{'@type':type,...fields}});
const q=(start,length,expandable=true)=>e(start,length,expandable?'textEntityTypeExpandableBlockQuote':'textEntityTypeBlockQuote');
test('expandable authoring preserves a six-line Unicode body and toggles off without truncation',()=>{
 const text='😀 一\n二\n三\n四\n五\n六',entities=quoteText(text,[],0,text.length,true);
 assert.deepEqual(entities,[q(0,text.length)]);assert.equal(messageTextParts(text,entities)[0].text,text);
 assert.equal(messageTextParts(text,entities)[0].expandable,true);assert.deepEqual(quoteText(text,entities,0,text.length,true),[]);
});
test('ordinary and expandable quote conversion replaces only the quote type and preserves its interior styles',()=>{
 const text='first\nsecond',bold=e(0,5,'textEntityTypeBold'),normal=quoteText(text,[bold],0,text.length);
 const folded=quoteText(text,normal,0,text.length,true);assert.deepEqual(folded,[q(0,text.length),bold]);
 assert.deepEqual(quoteText(text,folded,0,text.length),normal);assert.deepEqual(quoteText(text,folded,0,text.length,true),[bold]);
});
test('merging fully selected mixed quotes produces one chosen quote without nesting or losing outside text',()=>{
 const text='head\none\ntwo\ntail',before=[q(5,3,false),q(9,3)],snapshot=structuredClone(before);
 assert.deepEqual(quoteText(text,before,5,12,true),[q(5,7)]);assert.deepEqual(before,snapshot);
 assert.equal(messageTextParts(text,quoteText(text,before,5,12,true)).map(p=>p.text).join(''),text);
});
test('partial quote conversion and mixed nested or overlapping quotes refuse atomically',()=>{
 const text='one\ntwo\nthree';for(const expandable of [false,true]){
  const before=[q(0,text.length,!expandable)],snapshot=structuredClone(before);assert.throws(()=>quoteText(text,before,4,7,expandable),/完整选择/);assert.deepEqual(before,snapshot);
  assert.throws(()=>quoteText(text,[q(0,text.length),q(4,3,false)],0,text.length,expandable),/重叠/);
 }
});
test('inline code remains wholly inside an expandable quote and cannot cross its boundary',()=>{
 const text='one\ntwo\nthree',before=[q(4,3)],result=styleText(text,before,4,7,'code');
 assert.equal(result.length,2);assert.ok(result.some(x=>x.type['@type']==='textEntityTypeExpandableBlockQuote'&&x.offset===4&&x.length===3));assert.ok(result.some(x=>x.type['@type']==='textEntityTypeCode'&&x.offset===4&&x.length===3));assert.equal(textRuns(text,result).filter(r=>r.mono).map(r=>r.text).join(''),'two');
 assert.throws(()=>styleText(text,before,3,8,'code'),/重叠/);assert.throws(()=>blockCodeText(text,before,4,7,''),/代码块不能/);
});
test('whole clearing removes expandable structure while partial clearing retains its full range',()=>{
 const text='one\ntwo',before=[q(0,text.length),e(0,text.length,'textEntityTypeBold')];
 assert.deepEqual(styleText(text,before,0,text.length,'clear'),[]);const result=styleText(text,before,1,3,'clear');
 assert.ok(result.some(x=>x.type['@type']==='textEntityTypeExpandableBlockQuote'&&x.length===text.length));
 assert.equal(textRuns(text,result).filter(r=>r.bold).map(r=>r.text).join(''),'o\ntwo');
});
test('expandable authoring preserves contained link and mention identities and isolates the result',()=>{
 const text='link @friend',link=e(0,4,'textEntityTypeTextUrl',{url:'https://example.org'}),mention=e(5,7,'textEntityTypeMentionName',{user_id:1001}),input=[link,mention];
 const result=quoteText(text,input,0,text.length,true);assert.ok(result.some(x=>x.type.user_id===1001));assert.ok(result.some(x=>x.type.url===link.type.url));
 result.find(x=>x.type.url).type.url='changed';assert.equal(link.type.url,'https://example.org');
 assert.throws(()=>quoteText('one\ntwo',[e(1,6,'textEntityTypeTextUrl',{url:'https://example.org'})],4,7,true),/不兼容/);
});
test('expandable authoring validates UTF16, full lines, unsupported entities and entity budgets',()=>{
 assert.throws(()=>quoteText('😀',[],1,2,true),/完整/);assert.throws(()=>quoteText('one\ntwo',[],1,3,true),/完整的行/);
 assert.throws(()=>quoteText('word',[e(0,4,'textEntityTypeSpoiler')],0,4,true),/不兼容/);
 assert.throws(()=>quoteText('word',[e(0,4,'textEntityTypePre')],0,4,true),/不兼容/);
 assert.throws(()=>quoteText('x',Array(257).fill(e(0,1,'textEntityTypeBold')),0,1,true),/过多/);
 assert.throws(()=>quoteText('x',[e(0,2,'textEntityTypeBold')],0,1,true),/位置无效/);
});
test('many multiline Unicode conversions preserve every character and visual style across quote boundaries',()=>{
 for(let i=1;i<=100;i++){
  const body='😀'.repeat(i%5)+'引文'+i+'\nsecond',text='head\n'+body+'\ntail',bold=e(0,text.length,'textEntityTypeBold'),folded=quoteText(text,[bold],5,5+body.length,true);
  assert.equal(messageTextParts(text,folded).map(p=>p.text).join(''),text);assert.equal(textRuns(text,folded).filter(r=>r.bold).map(r=>r.text).join(''),text);
  const normal=quoteText(text,folded,5,5+body.length);assert.equal(messageTextParts(text,normal).filter(p=>p.kind==='quote')[0].expandable,false);
 }
});
class Recording extends DemoTransport {requests=[];send(payload){this.requests.push(JSON.parse(payload));super.send(payload)}calls(type){return this.requests.filter(x=>x['@type']===type)}}
async function fixture(t){const transport=new Recording(),service=new TelegramService(new TdClient(transport,1000),{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(1);return {service,transport}}
test('expandable quotes and reply survive cloud draft navigation and exact synthetic send roundtrip',async t=>{
 const {service,transport}=await fixture(t),text='Quote 1\nQuote 2\nQuote 3\nQuote 4\nQuote 5\nQuote 6';service.composer.change(text);service.composer.reply(service.store.listMessages(1)[0]);service.composer.quote(0,text.length,true);await service.composer.saveDraft();
 await service.openChat(4);service.composer.change('Other draft');await service.openChat(1);assert.deepEqual(service.composer.snapshot().entities,[q(0,text.length)]);assert.equal(service.composer.snapshot().replyId,104857600);
 await service.composer.submit();const sent=transport.calls('sendMessage').at(-1);assert.equal(sent.input_message_content.text.text,text);assert.deepEqual(sent.input_message_content.text.entities,[q(0,text.length)]);
 assert.equal(messageTextParts(service.store.listMessages(1).at(-1).text,service.store.listMessages(1).at(-1).textEntities)[0].expandable,true);
 await service.openChat(4);assert.equal(service.composer.snapshot().text,'Other draft');
});
test('editing converts an existing quoted message and restores the separate normal draft',async t=>{
 const {service,transport}=await fixture(t);service.composer.change('Sent quote');service.composer.quote(0,10);await service.composer.submit();const message=service.store.listMessages(1).at(-1);
 service.composer.change('Keep draft');service.composer.format(0,4,'italic');const draft=service.composer.snapshot();service.composer.edit(message);service.composer.quote(0,10,true);await service.composer.submit();
 assert.deepEqual(transport.calls('editMessageText').at(-1).input_message_content.text.entities,[q(0,10)]);assert.equal(service.composer.snapshot().text,draft.text);assert.deepEqual(service.composer.snapshot().entities,draft.entities);
 service.composer.edit(service.store.listMessages(1).at(-1));service.composer.quote(0,10);await service.composer.submit();assert.deepEqual(transport.calls('editMessageText').at(-1).input_message_content.text.entities,[q(0,10,false)]);
});
test('secret, unknown and stopped composers reject expandable formatting without changing input or dispatching',async t=>{
 const {service,transport}=await fixture(t);service.store.apply({'@type':'updateNewChat',chat:{'@type':'chat',id:99,title:'Secret fixture',type:{'@type':'chatTypeSecret',secret_chat_id:1,user_id:1002}}});
 for(const id of [99,999]){service.composer.select(id);const before=service.composer.snapshot();assert.throws(()=>service.composer.quote(0,4,true),/不能修改引用/);assert.deepEqual(service.composer.snapshot(),before)}
 await service.openChat(1);service.composer.change('Keep');await service.stop();assert.throws(()=>service.composer.quote(0,4,true),/不能修改引用/);assert.equal(transport.calls('sendMessage').length,0);
});
