import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeMessageLink,messageLinks,messageLinkLabel,messageLinkDisplay} from '../entry/src/main/ets/core/MessageLinks.ts';
const message=(text,entities=[])=>({id:1,chatId:1,date:1,text,state:'sent',outgoing:false,textEntities:entities});
const entity=(offset,length,url)=>({'@type':'textEntity',offset,length,type:url===undefined?{'@type':'textEntityTypeUrl'}:{'@type':'textEntityTypeTextUrl',url}});
test('web target normalization keeps the real host/port/path and canonicalizes only equivalent authority',()=>{
  assert.deepEqual(normalizeMessageLink('HTTPS://EXAMPLE.COM:443/path?q=1#anchor','label'),{url:'https://example.com/path?q=1#anchor',label:'label',host:'example.com',kind:'web'});
  assert.equal(normalizeMessageLink('www.example.com').url,'https://www.example.com/');assert.equal(normalizeMessageLink('http://127.0.0.1:8080/a').host,'127.0.0.1:8080');
});
test('credentials, executable/file schemes, controls, spoofed authority and invalid ports never become openable targets',()=>{
  for(const value of ['javascript:alert(1)','file:///data/a','data:text/html,abc','https://user:pass@example.com','https://example.com\\@evil.test','https://exam\u202eple.com','https://example.com/%GG','https://a..com','https://example.com:0','https://example.com:65536','https://999.1.1.1','https://01.2.3.4'])assert.throws(()=>normalizeMessageLink(value),/暂不支持/);
});
test('Telegram supported profile/message previews stay internal while login/payment and reserved paths remain explicitly unsupported',()=>{
  for(const value of ['t.me/alice_demo','https://telegram.me/alice_demo','tg://resolve?domain=alice_demo','https://t.me/+demo-group'])assert.equal(normalizeMessageLink(value).kind,'telegram');
  for(const value of ['https://t.me/c/123/4','https://t.me/alice_demo/5'])assert.equal(normalizeMessageLink(value).kind,'telegram');
  for(const value of ['tg://login?token=secret','https://t.me/invoice/token'])assert.equal(normalizeMessageLink(value).kind,'unsupported');
});
test('text URL label cannot conceal its actual destination or produce a second fallback for the visible label',()=>{
  const text='https://bank.example',links=messageLinks(message(text,[entity(0,text.length,'https://other.example/path')]));assert.equal(links.length,1);assert.equal(links[0].label,text);assert.equal(links[0].host,'other.example');
  assert.equal(messageLinks(message(text,[entity(0,text.length,'javascript:alert(1)')])).length,0);
});
test('UTF-16 entity offsets and captions are extracted without splitting emoji or substituting media placeholders',()=>{
  const text='😀 https://example.com',links=messageLinks(message(text,[entity(3,19)]));assert.equal(links.length,1);assert.equal(links[0].url,'https://example.com/');
  const captioned={...message('[文件]'),media:{caption:'https://example.com/caption'}};assert.equal(messageLinks(captioned)[0].url,'https://example.com/caption');
});
test('plain links handle punctuation, preserve balanced parentheses and deduplicate normalized targets',()=>{
  const links=messageLinks(message('看看 https://example.com/a(b)。 https://EXAMPLE.com/a(b) https://t.me/alice_demo，'));assert.equal(links.length,2);assert.equal(links[0].url,'https://example.com/a(b)');assert.equal(links[1].kind,'telegram');
});
test('link count and text/target budgets reject truncation rather than opening a different destination',()=>{
  assert.equal(messageLinks(message(Array.from({length:100},(_,i)=>`https://example.com/${i}`).join(' '))).length,16);assert.equal(messageLinks(message('https://example.com/'+'a'.repeat(2048))).length,0);assert.equal(messageLinks(message('a'.repeat(65537))).length,0);
});
test('explicit bare-domain entities normalize to HTTPS and proxy/login display never exposes credentials',()=>{
  const value=messageLinks(message('example.com',[entity(0,11)]))[0];assert.equal(value.url,'https://example.com/');
  const proxy=normalizeMessageLink('tg://socks?server=proxy.example.com&port=1080&user=alice&pass=secret');assert.equal(proxy.kind,'telegram');assert.equal(messageLinkLabel(proxy),'Telegram 代理链接');assert.equal(messageLinkDisplay(proxy).includes('secret'),false);
  const login=normalizeMessageLink('tg://login?token=secret');assert.equal(messageLinkDisplay(login).includes('secret'),false);assert.equal(messageLinkLabel(login).includes('secret'),false);
});
