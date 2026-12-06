import test from 'node:test';
import assert from 'node:assert/strict';
import {styleText,textRuns} from '../entry/src/main/ets/core/TextStyles.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
const e=(offset,length,type,fields={})=>({'@type':'textEntity',offset,length,type:{'@type':type,...fields}});
const code=r=>r.filter(x=>x.type['@type']==='textEntityTypeCode').map(x=>[x.offset,x.length]);
test('inline code replaces only selected visual styles and merges adjacent code segments',()=>{
 const input=[e(0,6,'textEntityTypeBold'),e(2,2,'textEntityTypeItalic')],copy=structuredClone(input);
 const r=styleText('abcdef',input,1,5,'code');assert.deepEqual(code(r),[[1,4]]);assert.equal(textRuns('abcdef',r).filter(x=>x.bold).map(x=>x.text).join(''),'af');assert.equal(r.some(x=>x.type['@type']==='textEntityTypeItalic'),false);assert.deepEqual(input,copy);
});
test('fully coded selection toggles off while partial-code selection becomes one code span',()=>{
 assert.deepEqual(code(styleText('abcdef',[e(1,4,'textEntityTypeCode')],2,4,'code')),[[1,1],[4,1]]);
 assert.deepEqual(code(styleText('abcdef',[e(1,2,'textEntityTypeCode')],1,5,'code')),[[1,4]]);
});
test('clear splits inline code and preserves semantic entities outside selection',()=>{
 const link=e(6,2,'textEntityTypeTextUrl',{url:'https://example.com'}),r=styleText('abcdefgh',[e(0,6,'textEntityTypeCode'),link],2,4,'clear');assert.deepEqual(code(r),[[0,2],[4,2]]);assert.deepEqual(r.find(x=>x.type['@type']==='textEntityTypeTextUrl'),link);
});
test('code refuses overlapping semantic entities without discarding their metadata',()=>{
 for(const type of ['textEntityTypeTextUrl','textEntityTypeMentionName','textEntityTypeSpoiler','textEntityTypePre','textEntityTypePreCode','textEntityTypeBlockQuote']){const input=[e(1,2,type,{url:'https://example.com',user_id:123})],copy=structuredClone(input);assert.throws(()=>styleText('abcd',input,0,4,'code'),/重叠/);assert.deepEqual(input,copy);}
 const outside=e(0,1,'textEntityTypeMentionName',{user_id:123});assert.deepEqual(styleText('abcd',[outside],1,4,'code').find(x=>x.type['@type']==='textEntityTypeMentionName'),outside);
});
test('inline code respects UTF-16 emoji boundaries and never changes the original body',()=>{
 const text='中😀文',r=styleText(text,[],1,3,'code');assert.deepEqual(code(r),[[1,2]]);assert.equal(textRuns(text,r).map(x=>x.text).join(''),text);assert.equal(textRuns(text,r).find(x=>x.mono).text,'😀');assert.throws(()=>styleText(text,[],2,3,'code'),/完整/);
});
test('code cannot acquire nested visual styles and clear leaves block code untouched',()=>{
 const inline=[e(0,4,'textEntityTypeCode')];for(const type of ['bold','italic','underline','strike'])assert.throws(()=>styleText('code',inline,1,3,type),/代码/);
 const block=e(0,4,'textEntityTypePreCode',{language:'ts'});assert.deepEqual(styleText('code',[block],1,3,'clear'),[block]);
});
class Transport extends DemoTransport {requests=[];send(p){this.requests.push(JSON.parse(p));super.send(p)}calls(type){return this.requests.filter(x=>x['@type']===type)}}
async function fixture(t){const transport=new Transport(),service=new TelegramService(new TdClient(transport,1000),{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(1);return{service,transport};}
test('inline code survives reply draft restoration and is sent as a TDLib code entity',async t=>{
 const {service,transport}=await fixture(t);service.composer.change('Hi 😀 code');service.composer.reply(service.store.listMessages(1)[0]);service.composer.format(3,5,'code');await service.composer.saveDraft();assert.deepEqual(code(transport.calls('setChatDraftMessage').at(-1).draft_message.content.text.entities),[[3,2]]);await service.openChat(2);await service.openChat(1);assert.deepEqual(code(service.composer.snapshot().entities),[[3,2]]);assert.equal(service.composer.snapshot().replyId,104857600);await service.composer.submit();assert.deepEqual(code(transport.calls('sendMessage').at(-1).input_message_content.text.entities),[[3,2]]);assert.deepEqual(code(service.store.listMessages(1).at(-1).textEntities),[[3,2]]);
});
test('format rejection is atomic in composer and code edits retain an independent ordinary draft',async t=>{
 const {service,transport}=await fixture(t);service.composer.change('draft');service.composer.format(0,5,'underline');const draft=service.composer.snapshot(),message=service.store.listMessages(1).at(-1);service.composer.edit(message);service.composer.format(0,4,'code');const before=service.composer.snapshot();assert.throws(()=>service.composer.format(0,4,'bold'),/代码/);assert.deepEqual(service.composer.snapshot(),before);await service.composer.submit();assert.deepEqual(code(transport.calls('editMessageText').at(-1).input_message_content.text.entities),[[0,4]]);assert.equal(service.composer.snapshot().text,'draft');assert.deepEqual(service.composer.snapshot().entities,draft.entities);
});
