import test from 'node:test';
import assert from 'node:assert/strict';
import {blockCodeText,blockLanguage,codeLanguage,textParts} from '../entry/src/main/ets/core/BlockCode.ts';
import {styleText,textRuns} from '../entry/src/main/ets/core/TextStyles.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
const e=(offset,length,type,fields={})=>({'@type':'textEntity',offset,length,type:{'@type':type,...fields}});
test('whole input becomes one Pre or language-tagged PreCode without altering line breaks',()=>{
 const body='const x = 1;\nprint(x);';assert.deepEqual(blockCodeText(body,[],0,body.length,''),[e(0,body.length,'textEntityTypePre')]);assert.deepEqual(blockCodeText(body,[],0,body.length,'ts'),[e(0,body.length,'textEntityTypePreCode',{language:'ts'})]);
});
test('same range and language toggle a block off and changing language replaces it exactly once',()=>{
 const first=blockCodeText('code',[],0,4,'ts');assert.deepEqual(blockCodeText('code',first,0,4,'ts'),[]);assert.deepEqual(blockCodeText('code',first,0,4,'py'),[e(0,4,'textEntityTypePreCode',{language:'py'})]);assert.deepEqual(blockCodeText('code',first,0,4,''),[e(0,4,'textEntityTypePre')]);
});
test('a full-line selection keeps outside styles and replaces all selected visual/inline styles',()=>{
 const body='head\ncode\ntail',before=[e(0,body.length,'textEntityTypeBold'),e(5,4,'textEntityTypeCode')],r=blockCodeText(body,before,5,9,'c++');assert.equal(r.filter(x=>x.type['@type']==='textEntityTypePreCode').length,1);assert.equal(r.some(x=>x.type['@type']==='textEntityTypeCode'),false);assert.equal(textRuns(body,r).filter(x=>x.bold).map(x=>x.text).join(''),'head\n\ntail');
});
test('partial lines and partial old block overlap are rejected before mutating original entities',()=>{
 assert.throws(()=>blockCodeText('abcdef',[],1,4,''),/完整的行/);const body='a\nb\nc',before=[e(0,5,'textEntityTypePreCode',{language:'ts'})],copy=structuredClone(before);assert.throws(()=>blockCodeText(body,before,2,3,''),/完整选择/);assert.deepEqual(before,copy);
});
test('block cannot silently discard any overlapping semantic entity',()=>{
 for(const type of ['textEntityTypeTextUrl','textEntityTypeMentionName','textEntityTypeSpoiler','textEntityTypeBlockQuote']){const before=[e(0,4,type,{user_id:123,url:'https://example.com'})];assert.throws(()=>blockCodeText('code',before,0,4,''),/重叠/);assert.equal(before.length,1);}
});
test('language accepts bounded plain identifiers and rejects code/whitespace/control injections',()=>{
 for(const value of ['', 'ts','c++','c#','objective-c','a.b','a_1'])assert.equal(codeLanguage(value),value);for(const value of ['a b','a\nb','`ts`','<script>','a'.repeat(33),null,12])assert.throws(()=>codeLanguage(value),/语言标注/);
});
test('surrogate-splitting selections and malformed or excessive entities are refused',()=>{
 assert.throws(()=>blockCodeText('😀',[],1,2,''),/完整/);assert.deepEqual(blockCodeText('😀',[],0,2,''),[e(0,2,'textEntityTypePre')]);assert.throws(()=>blockCodeText('x',[e(0,2,'textEntityTypeBold')],0,1,''),/位置无效/);assert.throws(()=>blockCodeText('x',Array(257).fill(e(0,1,'textEntityTypeBold')),0,1,''),/过多/);
});
test('clear removes an entirely selected block while partial clear preserves its language and range',()=>{
 const before=[e(0,4,'textEntityTypePreCode',{language:'ts'})];assert.deepEqual(styleText('code',before,0,4,'clear'),[]);assert.deepEqual(styleText('code',before,1,3,'clear'),before);
});
test('rich text partitions multiple blocks with exact body reconstruction and no invented newlines',()=>{
 const text='before\none\nbetween\ntwo\nafter',parts=textParts(text,[e(7,3,'textEntityTypePreCode',{language:'ts'}),e(19,3,'textEntityTypePre')]);assert.equal(parts.map(p=>p.text).join(''),text);assert.equal(parts.filter(p=>p.block).length,2);assert.deepEqual(parts.filter(p=>p.block).map(p=>p.language),['ts','']);
});
test('invalid and overlapping block ranges fall back without hiding or losing any original body',()=>{
 for(const entities of [[e(-1,4,'textEntityTypePre')],[e(1,1,'textEntityTypePre')],[e(0,4,'textEntityTypePre'),e(2,3,'textEntityTypePreCode',{language:'ts'})]]){const text='😀abcdef',parts=textParts(text,entities);assert.equal(parts.map(p=>p.text).join(''),text);assert.equal(parts.some(p=>p.block),false);}
});
test('unsafe incoming language is not presented as a language label and parsing does not mutate source',()=>{
 const before=[e(0,4,'textEntityTypePreCode',{language:'<unsafe>'})],parts=textParts('code',before);assert.equal(parts[0].language,'');assert.equal(before[0].type.language,'<unsafe>');assert.equal(blockLanguage(before,0,4),'');
});
test('outside visual spans are clipped/rebased and render-part entity snapshots are isolated',()=>{
 const entities=[e(0,8,'textEntityTypeBold'),e(2,4,'textEntityTypePre')],parts=textParts('a\ncode\nz',entities);assert.deepEqual(parts.filter(p=>!p.block).map(p=>p.entities[0].offset),[0,0]);parts[0].entities[0].length=999;assert.equal(entities[0].length,8);const plain=textParts('x',[e(0,1,'textEntityTypeBold')]);plain[0].entities[0].length=2;assert.equal(textParts('x',[e(0,1,'textEntityTypeBold')])[0].entities[0].length,1);
});
class Recording extends DemoTransport {requests=[];send(p){this.requests.push(JSON.parse(p));super.send(p)}calls(type){return this.requests.filter(q=>q['@type']===type)}}
async function fixture(t){const transport=new Recording(),service=new TelegramService(new TdClient(transport,1000),{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(1);return{service,transport};}
test('block format with reply survives cloud draft navigation and produces exact send entities',async t=>{
 const {service,transport}=await fixture(t);service.composer.change('print(1)\nprint(2)');service.composer.reply(service.store.listMessages(1)[0]);service.composer.blockCode(0,17,'py');await service.composer.saveDraft();await service.openChat(2);await service.openChat(1);assert.equal(blockLanguage(service.composer.snapshot().entities,0,17),'py');assert.equal(service.composer.snapshot().replyId,104857600);await service.composer.submit();assert.deepEqual(transport.calls('sendMessage').at(-1).input_message_content.text.entities,[e(0,17,'textEntityTypePreCode',{language:'py'})]);
});
test('code block editing stays separate from the ordinary draft and updates the original message',async t=>{
 const {service,transport}=await fixture(t);service.composer.change('ordinary draft');service.composer.format(0,8,'italic');const draft=service.composer.snapshot(),message=service.store.listMessages(1).at(-1);service.composer.edit(message);service.composer.blockCode(0,message.text.length,'ts');await service.composer.submit();assert.equal(transport.calls('editMessageText').at(-1).input_message_content.text.entities[0].type['@type'],'textEntityTypePreCode');assert.deepEqual(service.composer.snapshot().entities,draft.entities);assert.equal(service.composer.snapshot().text,'ordinary draft');
});
test('invalid language/selection and stopped composer leave the existing buffer untouched',async t=>{
 const {service}=await fixture(t);service.composer.change('draft');const before=service.composer.snapshot();assert.throws(()=>service.composer.blockCode(0,5,'bad language'),/语言标注/);assert.deepEqual(service.composer.snapshot(),before);await service.stop();assert.throws(()=>service.composer.blockCode(0,5,''),/当前不能/);
});
