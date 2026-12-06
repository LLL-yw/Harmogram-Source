import test from 'node:test';
import assert from 'node:assert/strict';
import {quoteText,messageTextParts} from '../entry/src/main/ets/core/BlockQuote.ts';
import {styleText,textRuns} from '../entry/src/main/ets/core/TextStyles.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
const e=(offset,length,type,fields={})=>({'@type':'textEntity',offset,length,type:{'@type':type,...fields}}),q=(offset,length)=>e(offset,length,'textEntityTypeBlockQuote');
test('whole-input normal quote uses exact UTF16 body and the same range toggles off',()=>{
 const text='😀 quoted\nnext';const first=quoteText(text,[],0,text.length);assert.deepEqual(first,[q(0,text.length)]);assert.deepEqual(quoteText(text,first,0,text.length),[]);
});
test('quote editor requires complete lines without inserting or removing newlines',()=>{
 const text='head\nquote\ntail';assert.deepEqual(quoteText(text,[],5,10),[q(5,5)]);assert.deepEqual(quoteText(text,[],5,11),[q(5,6)]);assert.throws(()=>quoteText(text,[],6,9),/完整的行/);
});
test('a containing selection merges separate existing quotes instead of nesting them',()=>{
 const text='one\ntwo\nthree';const result=quoteText(text,[q(0,3),q(8,5)],0,text.length);assert.deepEqual(result,[q(0,text.length)]);
});
test('partial existing quotes and malformed nested quotes reject without changing the original',()=>{
 const text='one\ntwo\nthree',before=[q(0,text.length)];assert.throws(()=>quoteText(text,before,4,7),/完整选择/);assert.deepEqual(before,[q(0,text.length)]);assert.throws(()=>quoteText(text,[q(0,text.length),q(4,3)],0,text.length),/重叠/);
});
test('visual formatting crossing a new quote is split but keeps all styled characters',()=>{
 const text='head\nquote\ntail',before=[e(0,text.length,'textEntityTypeBold')],result=quoteText(text,before,5,10);assert.equal(result.filter(x=>x.type['@type']==='textEntityTypeBlockQuote').length,1);assert.equal(textRuns(text,result).filter(r=>r.bold).map(r=>r.text).join(''),text);assert.equal(result.some(x=>x.type['@type']==='textEntityTypeBold'&&x.offset<5&&x.offset+x.length>5),false);
});
test('fully contained links and mentions retain their exact semantics and offsets',()=>{
 const text='Visit link @friend',before=[e(6,4,'textEntityTypeTextUrl',{url:'https://example.org'}),e(11,7,'textEntityTypeMentionName',{user_id:1001})],result=quoteText(text,before,0,text.length);assert.ok(result.some(x=>x.type.url==='https://example.org'));assert.ok(result.some(x=>x.type.user_id===1001));assert.deepEqual(before,[e(6,4,'textEntityTypeTextUrl',{url:'https://example.org'}),e(11,7,'textEntityTypeMentionName',{user_id:1001})]);
});
test('crossing semantic ranges, pre blocks and spoilers are preserved on refusal',()=>{
 const text='one\ntwo\nthree';for(const entity of [e(1,6,'textEntityTypeTextUrl',{url:'https://example.org'}),e(4,3,'textEntityTypePre'),e(4,3,'textEntityTypePreCode',{language:'ts'}),e(4,3,'textEntityTypeSpoiler')]){const before=structuredClone(entity);assert.throws(()=>quoteText(text,[entity],4,7),/不兼容/);assert.deepEqual(entity,before)}
});
test('inline code can be inside a quote while crossing a quote boundary is refused',()=>{
 const text='one\ntwo\nthree',quoted=[q(4,3)],result=styleText(text,quoted,4,7,'code');assert.ok(result.some(x=>x.type['@type']==='textEntityTypeCode'));assert.ok(result.some(x=>x.type['@type']==='textEntityTypeBlockQuote'));assert.throws(()=>styleText(text,quoted,3,8,'code'),/重叠/);assert.deepEqual(quoteText('code',[e(0,4,'textEntityTypeCode')],0,4),[q(0,4),e(0,4,'textEntityTypeCode')]);
});
test('clear removes a wholly selected quote while partial clear retains the quote and body',()=>{
 const text='quote',before=[q(0,5),e(0,5,'textEntityTypeBold')];assert.deepEqual(styleText(text,before,0,5,'clear'),[]);const partial=styleText(text,before,1,4,'clear');assert.ok(partial.some(x=>x.type['@type']==='textEntityTypeBlockQuote'&&x.length===5));assert.equal(textRuns(text,partial).filter(r=>r.bold).map(r=>r.text).join(''),'qe');
});
test('invalid UTF16 selections, bad entities and excessive budgets cannot mutate quote input',()=>{
 assert.throws(()=>quoteText('😀',[],1,2),/完整/);assert.throws(()=>quoteText('x',[e(0,2,'textEntityTypeBold')],0,1),/位置无效/);assert.throws(()=>quoteText('x',Array(257).fill(e(0,1,'textEntityTypeBold')),0,1),/过多/);assert.throws(()=>quoteText(' ',[],0,1),/完整/);
});
test('mixed ordinary, quoted and code sections reconstruct the exact text with global offsets',()=>{
 const text='head\nquote\ncode\ntail',parts=messageTextParts(text,[q(5,5),e(11,4,'textEntityTypePreCode',{language:'ts'})]);assert.equal(parts.map(p=>p.text).join(''),text);assert.deepEqual(parts.filter(p=>p.kind!=='plain').map(p=>[p.kind,p.start,p.end,p.language]),[['quote',5,10,''],['code',11,15,'ts']]);for(const p of parts)assert.equal(text.slice(p.start,p.end),p.text);
});
test('incoming code nested wholly in a quote remains readable and monospace',()=>{
 const text='say code now',parts=messageTextParts(text,[q(0,text.length),e(4,4,'textEntityTypePreCode',{language:'ts'})]);assert.equal(parts.length,1);assert.equal(parts[0].kind,'quote');assert.equal(textRuns(parts[0].text,parts[0].entities).filter(r=>r.mono).map(r=>r.text).join(''),'code');
});
test('invalid, nested or crossing incoming quote entities fall back without losing any body',()=>{
 const text='a\nb\nc';for(const entities of [[q(0,20)],[q(0,5),q(2,1)],[q(1,4),e(0,3,'textEntityTypePre')],[q(0,5),e(-1,2,'textEntityTypeBold')]]){const parts=messageTextParts(text,entities);assert.equal(parts.map(p=>p.text).join(''),text)}assert.equal(messageTextParts(text,[q(0,20)]).some(p=>p.kind==='quote'),false);
});
test('quoted partitions deeply isolate semantic entities from callers and siblings',()=>{
 const entity=e(0,4,'textEntityTypeTextUrl',{url:'https://example.org'}),input=[q(0,4),entity],parts=messageTextParts('link',input);parts[0].entities[0].type.url='Changed';assert.equal(entity.type.url,'https://example.org');assert.equal(messageTextParts('link',input)[0].entities[0].type.url,'https://example.org');
});
test('an excessive incoming entity count is bounded and still retains the entire text',()=>{
 const text='quote',parts=messageTextParts(text,[q(0,5),...Array(256).fill(e(0,1,'textEntityTypeBold'))]);assert.equal(parts.map(p=>p.text).join(''),text);assert.equal(parts.some(p=>p.kind==='quote'),false);
});
test('many Unicode quote/code placements retain every original character and valid part bounds',()=>{
 for(let i=1;i<=100;i++){const before='😀'.repeat(i%8)+' head\n',body='引文'+String(i),after='\nlet a = 1;\ntail',text=before+body+after,codeStart=before.length+body.length+1;const parts=messageTextParts(text,[q(before.length,body.length),e(codeStart,10,'textEntityTypePre')]);assert.equal(parts.map(p=>p.text).join(''),text);assert.ok(parts.every(p=>text.slice(p.start,p.end)===p.text))}
});
class Recording extends DemoTransport {requests=[];send(p){this.requests.push(JSON.parse(p));super.send(p)}calls(type){return this.requests.filter(q=>q['@type']===type)}}
async function fixture(t){const transport=new Recording(),service=new TelegramService(new TdClient(transport,1000),{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(1);return{service,transport}}
test('quote and reply survive cloud draft navigation and send exact entities',async t=>{
 const {service,transport}=await fixture(t);service.composer.change('Quoted text');service.composer.reply(service.store.listMessages(1)[0]);service.composer.quote(0,11);await service.composer.saveDraft();await service.openChat(4);service.composer.change('Other draft');await service.openChat(1);assert.deepEqual(service.composer.snapshot().entities,[q(0,11)]);assert.equal(service.composer.snapshot().replyId,104857600);await service.composer.submit();assert.deepEqual(transport.calls('sendMessage').at(-1).input_message_content.text.entities,[q(0,11)]);await service.openChat(4);assert.equal(service.composer.snapshot().text,'Other draft');
});
test('message quote editing stays separate from the ordinary formatted draft',async t=>{
 const {service,transport}=await fixture(t);service.composer.change('Normal draft');service.composer.format(0,6,'italic');const draft=service.composer.snapshot(),message=service.store.listMessages(1).at(-1);service.composer.edit(message);service.composer.quote(0,message.text.length);await service.composer.submit();assert.deepEqual(transport.calls('editMessageText').at(-1).input_message_content.text.entities,[q(0,message.text.length)]);assert.equal(service.composer.snapshot().text,draft.text);assert.deepEqual(service.composer.snapshot().entities,draft.entities);
});
test('unsupported secret or unknown chats and a stopped composer reject quote formatting',async t=>{
 const {service}=await fixture(t);service.store.apply({'@type':'updateNewChat',chat:{'@type':'chat',id:99,title:'Secret fixture',type:{'@type':'chatTypeSecret',secret_chat_id:1,user_id:1002}}});for(const chatId of [99,999]){service.composer.select(chatId);const before=service.composer.snapshot();assert.throws(()=>service.composer.quote(0,4),/不能修改引用/);assert.deepEqual(service.composer.snapshot(),before)}await service.openChat(1);service.composer.change('Keep');await service.stop();assert.throws(()=>service.composer.quote(0,4),/不能修改引用/);
});
test('quote clear and toggle retain bold characters, reply and the normal input body',async t=>{
 const {service}=await fixture(t);service.composer.change('Quoted text');service.composer.reply(service.store.listMessages(1)[0]);service.composer.format(0,6,'bold');service.composer.quote(0,11);service.composer.quote(0,11);let snapshot=service.composer.snapshot();assert.equal(snapshot.text,'Quoted text');assert.equal(snapshot.replyId,104857600);assert.equal(textRuns(snapshot.text,snapshot.entities).filter(r=>r.bold).map(r=>r.text).join(''),'Quoted');service.composer.quote(0,11);service.composer.format(0,11,'clear');assert.deepEqual(service.composer.snapshot().entities,[]);
});
