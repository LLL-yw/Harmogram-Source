import test from 'node:test';
import assert from 'node:assert/strict';
import {styleText,textRuns,textBoundary} from '../entry/src/main/ets/core/TextStyles.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
import {ChatStore} from '../entry/src/main/ets/core/ChatStore.ts';
import {decodeMessage} from '../entry/src/main/ets/core/Models.ts';
const entity=(offset,length,type,fields={})=>({'@type':'textEntity',offset,length,type:{'@type':type,...fields}});
const flags=(text,entities)=>textRuns(text,entities).map(run=>[run.text,run.bold,run.italic,run.underline,run.strike,run.mono]);
test('UTF-16 styled segmentation preserves Chinese, surrogate emoji and exact original text',()=>{
  const text='中😀文 bold';const runs=textRuns(text,[entity(1,2,'textEntityTypeBold'),entity(4,5,'textEntityTypeItalic')]);assert.equal(runs.map(run=>run.text).join(''),text);assert.deepEqual(runs.map(run=>run.text),['中','😀','文',' bold']);assert.equal(runs[1].bold,true);assert.equal(runs[3].italic,true);
  assert.equal(textBoundary(text,2),false);assert.throws(()=>styleText(text,[],2,3,'bold'),/完整/);
});
test('malformed, unsafe and surrogate-splitting entities do not affect rendering or lose text',()=>{
  const text='a😀b';const bad=[entity(2,1,'textEntityTypeBold'),entity(-1,1,'textEntityTypeItalic'),entity(0,20,'textEntityTypeUnderline'),entity(1,Infinity,'textEntityTypeBold')];assert.deepEqual(flags(text,bad),[[text,false,false,false,false,false]]);
  assert.equal(textRuns(text,Array.from({length:257},()=>entity(0,1,'textEntityTypeBold')))[0].bold,false);assert.equal(textRuns('',[]).length,0);
});
test('overlapping styles split into bounded runs and code uses monospace without inventing formatting',()=>{
  assert.deepEqual(flags('abcdef',[entity(0,4,'textEntityTypeBold'),entity(2,4,'textEntityTypeItalic')]),[['ab',true,false,false,false,false],['cd',true,true,false,false,false],['ef',false,true,false,false,false]]);
  assert.equal(textRuns('code',[entity(0,4,'textEntityTypePreCode',{language:'ts'})])[0].mono,true);
});
test('selection style toggles add/remove only its range and keep outside formatting',()=>{
  const first=styleText('abcdef',[],1,5,'bold');assert.deepEqual(flags('abcdef',first),[['a',false,false,false,false,false],['bcde',true,false,false,false,false],['f',false,false,false,false,false]]);
  const second=styleText('abcdef',first,2,4,'bold');assert.equal(textRuns('abcdef',second).filter(run=>run.bold).map(run=>run.text).join(''),'be');assert.equal(textRuns('abcdef',styleText('abcdef',second,2,4,'italic')).filter(run=>run.italic).map(run=>run.text).join(''),'cd');
});
test('formatting across a mention/link preserves metadata and produces non-crossing atomic style ranges',()=>{
  const mention=entity(2,3,'textEntityTypeMentionName',{user_id:123});const styles=styleText('abcdefg',[mention],1,6,'bold');assert.deepEqual(styles.find(value=>value.type['@type']==='textEntityTypeMentionName'),mention);
  const typed=styles.filter(value=>value.type['@type']==='textEntityTypeBold');assert.deepEqual(typed.map(value=>[value.offset,value.length]),[[1,1],[2,3],[5,1]]);styles.find(value=>value.type['@type']==='textEntityTypeMentionName').type.user_id=999;assert.equal(mention.type.user_id,123);
});
test('clear removes the four styles within selection and preserves link/mention entities',()=>{
  const link=entity(0,6,'textEntityTypeTextUrl',{url:'https://example.com'});const styled=styleText('abcdef',[link],0,6,'underline');const cleared=styleText('abcdef',styled,2,4,'clear');assert.ok(cleared.some(value=>value.type['@type']==='textEntityTypeTextUrl'));assert.equal(textRuns('abcdef',cleared).filter(run=>run.underline).map(run=>run.text).join(''),'abef');
});
test('code overlap, invalid ranges/types and entity explosion are rejected before changing input',()=>{
  assert.throws(()=>styleText('code',[entity(0,4,'textEntityTypeCode')],0,4,'bold'),/代码/);assert.throws(()=>styleText('text',[],4,1,'bold'),/完整/);assert.throws(()=>styleText('text',[],0,4,'weird'),/不支持/);assert.throws(()=>styleText('text',[entity(0,99,'textEntityTypeBold')],0,4,'bold'),/位置无效/);
  const many=Array.from({length:256},(_,i)=>entity(i,1,'textEntityTypeTextUrl',{url:'https://example.com'}));assert.throws(()=>styleText('a'.repeat(256),many,0,256,'bold'),/组合格式过多/);
});
class RecordingDemo extends DemoTransport {
  requests=[];
  send(payload){this.requests.push(JSON.parse(payload));super.send(payload);}
  calls(type){return this.requests.filter(request=>request['@type']===type);}
}
async function fixture(t){const transport=new RecordingDemo(),service=new TelegramService(new TdClient(transport,1000),{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(1);return {transport,service};}
test('composer formatting preserves reply, UTF-16 entities, cloud draft, copy isolation and send payload',async t=>{
  const {service,transport}=await fixture(t);service.composer.change('中😀文 styled');service.composer.reply(service.store.listMessages(1)[0]);service.composer.format(1,3,'bold');const snapshot=service.composer.snapshot();assert.equal(snapshot.replyId,100*1048576);assert.equal(snapshot.text,'中😀文 styled');assert.equal(snapshot.entities[0].length,2);snapshot.entities[0].length=999;assert.equal(service.composer.snapshot().entities[0].length,2);
  await service.composer.saveDraft();assert.deepEqual(transport.calls('setChatDraftMessage').at(-1).draft_message.content.text.entities,service.composer.snapshot().entities);
  await service.openChat(2);await service.openChat(1);assert.equal(service.composer.snapshot().entities[0].type['@type'],'textEntityTypeBold');await service.composer.submit();assert.equal(transport.calls('sendMessage').at(-1).input_message_content.text.entities[0].length,2);assert.equal(service.store.listMessages(1).at(-1).textEntities[0].length,2);
});
test('editing formats use a separate buffer, cancel restores draft and confirm updates the original message',async t=>{
  const {service,transport}=await fixture(t);service.composer.change('normal draft');service.composer.format(0,6,'underline');const draft=service.composer.snapshot();const message=service.store.listMessages(1).at(-1);service.composer.edit(message);service.composer.format(0,4,'bold');assert.equal(service.composer.snapshot().entities[0].type['@type'],'textEntityTypeBold');service.composer.cancelEdit();assert.equal(service.composer.snapshot().text,'normal draft');assert.deepEqual(service.composer.snapshot().entities,draft.entities);
  service.composer.edit(message);service.composer.format(0,4,'italic');await service.composer.submit();assert.equal(transport.calls('editMessageText').at(-1).input_message_content.text.entities[0].type['@type'],'textEntityTypeItalic');assert.equal(service.composer.snapshot().text,'normal draft');assert.equal(service.store.listMessages(1).at(-1).textEntities[0].type['@type'],'textEntityTypeItalic');
});
test('caption entities decode, live update and stale history protections match text messages',()=>{
  const content={ '@type':'messageDocument',document:{document:{id:99},file_name:'a.txt'},caption:{text:'caption',entities:[entity(0,7,'textEntityTypeBold')]}};
  const raw={'@type':'message',id:123,chat_id:1,date:1,is_outgoing:true,sending_state:null,content};const decoded=decodeMessage(raw);assert.equal(decoded.textEntities[0].type['@type'],'textEntityTypeBold');decoded.textEntities[0].length=1;assert.equal(content.caption.entities[0].length,7);
  const store=new ChatStore();store.touchWindow(1);store.mergeSent(raw);const revision=store.currentRevision();store.apply({'@type':'updateMessageContent',chat_id:1,message_id:123,new_content:{...content,caption:{text:'caption edited',entities:[entity(0,7,'textEntityTypeItalic')]}}});
  store.mergeHistory(1,[raw],revision);assert.equal(store.listMessages(1)[0].textEntities[0].type['@type'],'textEntityTypeItalic');assert.equal(store.listMessages(1)[0].text,'caption edited');store.flush();
});
test('style changes refuse invalid surrogate selection and stopped/submitting/conflicted composer before mutation',async t=>{
  const {service}=await fixture(t);service.composer.change('a😀b');const before=service.composer.snapshot();assert.throws(()=>service.composer.format(2,3,'bold'),/完整/);assert.deepEqual(service.composer.snapshot().entities,before.entities);await service.stop();assert.throws(()=>service.composer.format(0,1,'bold'),/当前不能/);
});
test('format-only edits refresh existing search results and exposed entities remain isolated',async t=>{
  const {service}=await fixture(t),message=service.store.listMessages(1).at(-1);await service.search.search(message.text,1);assert.equal(service.search.snapshot().results[0].textEntities.length,0);
  service.composer.edit(message);service.composer.format(0,4,'bold');await service.composer.submit();const result=service.search.snapshot().results[0];assert.equal(result.text,message.text);assert.equal(result.textEntities[0].type['@type'],'textEntityTypeBold');result.textEntities[0].length=999;assert.equal(service.search.snapshot().results[0].textEntities[0].length,4);
});
test('history overlay preserves edited caption entities even when a newer request returns old content',()=>{
  const store=new ChatStore(),content={ '@type':'messageDocument',document:{document:{id:99},file_name:'a.txt'},caption:{text:'caption',entities:[]}},raw={'@type':'message',id:123,chat_id:1,date:1,is_outgoing:true,content};
  store.touchWindow(1);store.mergeSent(raw);store.apply({'@type':'updateMessageContent',chat_id:1,message_id:123,new_content:{...content,caption:{text:'caption',entities:[entity(0,7,'textEntityTypeUnderline')]}}});
  store.mergeHistory(1,[raw],store.currentRevision());assert.equal(store.listMessages(1)[0].textEntities[0].type['@type'],'textEntityTypeUnderline');store.flush();
});
