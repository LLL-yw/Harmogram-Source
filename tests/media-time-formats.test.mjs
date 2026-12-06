import test from 'node:test';
import assert from 'node:assert/strict';
import { messageMediaTimestamp, parseMessageDeepLink } from '../entry/src/main/ets/core/MessageDeepLink.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
test('seconds, clock minutes and ordered time units share a bounded canonical media position',()=>{
  for(const [input,value] of [['0',0],['00012',12],['0:12',12],['00:5',5],['10:23',623],['12s',12],['0h0m12s',12],['1h23m10s',4990],['1H23M10S',4990],['2m',120],['1h',3600],['1h5s',3605],['1m99s',159]])assert.equal(messageMediaTimestamp(input),value);
});
test('the fixed TDLib timestamp maximum is checked after multiplication and addition',()=>{
  for(const input of ['10000000','166666:40','2777h46m40s'])assert.equal(messageMediaTimestamp(input),10000000);
  for(const input of ['10000001','166666:41','2777h46m41s','99999999h','9999999999','999999999999999999h'])assert.throws(()=>messageMediaTimestamp(input));
});
test('malformed, negative, fractional and reordered clock/unit values never become a playable position',()=>{
  for(const input of ['',undefined,null,12,'-1','+1','1.5','1:60','1:2:3','1:','1m2','1s2m','1h2h','1m1m','12ms','1 d',' 12','12\n','１２','Infinity','NaN'])assert.throws(()=>messageMediaTimestamp(input));
});
test('equivalent public/private/TG forms preserve one signature and canonicalize only the time argument',()=>{
  const urls=['https://t.me/Alice_demo/703?t=12','https://telegram.me/alice_demo/703?%74=0%3A12','tg://resolve?domain=alice_demo&post=703&t=0h0m12s'];
  const requests=urls.map(parseMessageDeepLink);assert.equal(new Set(requests.map(x=>x.signature)).size,1);assert.ok(requests.every(x=>x.mediaTimestamp===12&&x.timedCompatible&&x.url.endsWith('t=12')));
  assert.equal(parseMessageDeepLink('https://t.me/c/20/703?t=0:12').signature,parseMessageDeepLink('tg://privatepost?channel=20&post=703&t=12s').signature);
  const special=parseMessageDeepLink('tg://resolve?post=703&t=0%3A12&domain=Alice_demo&comment=2');assert.equal(special.url,'tg://resolve?post=703&t=12&domain=Alice_demo&comment=2');assert.equal(special.timedCompatible,false);
});
test('normalizing time cannot merge duplicate query keys, bypass destination guards or hide an injection',()=>{
  for(const input of ['https://t.me/a/1?t=12s&%74=12','https://t.me/a/1?t=0:12&post=2','https://t.me/a/1?t=1s%26domain=evil','https://t.me/a/1?t=1s#x','https://t.me/a/1?t=1s%00'])assert.throws(()=>parseMessageDeepLink(input));
  for(const input of ['https://t.me/a/7/1?t=1s','https://t.me/a/1?t=1s&comment=2','https://t.me/a/1?t=1s&task=2'])assert.equal(parseMessageDeepLink(input).timedCompatible,false);
});
test('canonical clock/unit links resolve exact synthetic audio and video targets without draft/read/send effects',async t=>{
  const service=new TelegramService(new TdClient(new DemoTransport({})),{apiId:1,apiHash:'0'.repeat(32),databaseEncryptionKey:'A'.repeat(43)+'=',databaseDirectory:'/demo',filesDirectory:'/demo-files'});t.after(()=>service.stop());await service.start();await service.openChat(1);service.composer.change('Time_format_draft');
  for(const time of ['0:12','0h0m12s','12s']){await service.links.prepare(`https://t.me/media_demo/703?t=${encodeURIComponent(time)}`);assert.equal(service.links.snapshot().canPlayAudio,true);const target=await service.links.audioTarget(service.links.snapshot().scope);assert.equal(target.timestamp,12);assert.equal(target.media.file.id,103);assert.equal(service.composer.snapshot().chatId,1);assert.equal(service.composer.snapshot().text,'Time_format_draft');}
  await service.links.prepare('https://t.me/media_demo/500?t=0:05');const video=await service.links.videoTarget(service.links.snapshot().scope);assert.equal(video.timestamp,5);assert.equal(video.media.file.id,102);
});
