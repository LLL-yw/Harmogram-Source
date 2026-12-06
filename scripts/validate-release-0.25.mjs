import assert from 'node:assert/strict';
import {validateRelease,layoutFile} from './release-validation.mjs';
const directory='dist/runtime-tests/chat-bulk-read-0.25.0-final-run2', latest='dist/runtime-tests/latest-messages-0.25.0-final';
await validateRelease({version:'0.25.0',versionCode:26,coreCount:281,schemaSites:146,
  runtime:[{key:'bulkReadAndHeader',directory,count:13},{key:'latestRegression',directory:latest,count:10}],
  scope:'Native scoped bulk read confirmation/cancel/manual/Archive independence and phone header passed; latest/draft regression passed',
  extra:{device:'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',realReadReceiptNetworkTested:false,
    bulkScope:'loaded current list and current name filter, max 80 chats, 4 RPC workers',notificationDeliveryImplemented:false},
  verify:async()=>{
    assert.ok((await layoutFile(directory,'08-two-targets')).some(n=>/^主列表已加载的当前筛选结果：本次 2 个聊天/.test(n.text)&&n.text.includes('可能发送已读回执')));
    const manual=await layoutFile(directory,'14-manual-submitted');assert.ok(!manual.some(n=>n.id==='chat-unread-4'));
    assert.ok((await layoutFile(directory,'17-count-independent')).some(n=>n.text==='3'));
    assert.ok(!(await layoutFile(directory,'28-archive-submitted')).some(n=>n.text==='3'));
    const header=await layoutFile(directory,'37-header-ready');assert.ok(header.some(n=>n.id==='chat-title'&&n.text==='Telegram X 研究 · 演示'));
    assert.ok(header.some(n=>n.id==='chat-subtitle'&&n.text==='3 位成员 · 离线演示'));
    assert.ok((await layoutFile(latest,'14-latest-restored')).some(n=>n.id==='message-text-3-314572800'&&n.visible==='true'));
  }
});
