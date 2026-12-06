import test from 'node:test';
import assert from 'node:assert/strict';
import {messageTextParts} from '../entry/src/main/ets/core/BlockQuote.ts';
import {demoQuoteContent,DEMO_QUOTE_FIRST,DEMO_QUOTE_MIDDLE,DEMO_QUOTE_SECOND} from '../entry/src/main/ets/core/DemoQuoteSamples.ts';
import {textRuns} from '../entry/src/main/ets/core/TextStyles.ts';
import {TelegramService} from '../entry/src/main/ets/core/TelegramService.ts';
import {DemoTransport} from '../entry/src/main/ets/core/DemoTransport.ts';
import {TdClient} from '../entry/src/main/ets/core/TdClient.ts';
const e=(offset,length,type)=>({'@type':'textEntity',offset,length,type:{'@type':type}});
test('independent expandable quotes retain exact bodies, global ranges and ordinary text between them',()=>{
 const content=demoQuoteContent().text,original=structuredClone(content),parts=messageTextParts(content.text,content.entities),quotes=parts.filter(p=>p.kind==='quote');assert.equal(parts.map(p=>p.text).join(''),content.text);assert.equal(quotes.length,2);assert.equal(quotes[0].expandable,true);assert.equal(quotes[1].expandable,true);assert.equal(quotes[0].text,DEMO_QUOTE_FIRST);assert.equal(quotes[1].text,DEMO_QUOTE_SECOND);assert.equal(quotes[1].start,DEMO_QUOTE_FIRST.length+DEMO_QUOTE_MIDDLE.length);assert.deepEqual(content,original);
});
test('normal and expandable quotes preserve interior formatting without turning folding into text truncation',()=>{
 const body='😀 first\nsecond\nthird\nfourth',tail='\nordinary\nlast',text=body+tail,parts=messageTextParts(text,[e(0,body.length,'textEntityTypeExpandableBlockQuote'),e(3,5,'textEntityTypeBold'),e(text.length-4,4,'textEntityTypeBlockQuote')]);assert.equal(parts[0].expandable,true);assert.ok(parts[0].text.endsWith('fourth'));assert.equal(textRuns(parts[0].text,parts[0].entities).filter(r=>r.bold).map(r=>r.text).join(''),'first');assert.equal(parts.at(-1).expandable,false);
});
test('nested, overlapping or surrogate-splitting expandable entities fall back without dropping text',()=>{
 const text='😀 first\nsecond';for(const entities of [[e(1,5,'textEntityTypeExpandableBlockQuote')],[e(0,text.length,'textEntityTypeBlockQuote'),e(3,5,'textEntityTypeExpandableBlockQuote')],[e(0,8,'textEntityTypeExpandableBlockQuote'),e(3,8,'textEntityTypeExpandableBlockQuote')]]){const parts=messageTextParts(text,entities);assert.equal(parts.map(p=>p.text).join(''),text);assert.equal(parts.some(p=>p.expandable),false)}
});
test('the dedicated offline quote chat loads two incoming expandable quotes without changing another draft',async t=>{
 const service=new TelegramService(new TdClient(new DemoTransport(),1000),{apiId:1,apiHash:'0'.repeat(32),databaseDirectory:'',filesDirectory:'',databaseEncryptionKey:'A'.repeat(43)+'='});t.after(()=>service.stop());await service.start();await service.loadChats();await service.openChat(1);service.composer.change('Expansion_other_draft');await service.openChat(13);const messages=service.store.listMessages(13);assert.equal(messages.length,1);assert.equal(messages[0].outgoing,false);assert.equal(messageTextParts(messages[0].text,messages[0].textEntities).filter(p=>p.expandable).length,2);assert.equal(messages[0].text,DEMO_QUOTE_FIRST+DEMO_QUOTE_MIDDLE+DEMO_QUOTE_SECOND);await service.openChat(1);assert.equal(service.composer.snapshot().text,'Expansion_other_draft');
});
