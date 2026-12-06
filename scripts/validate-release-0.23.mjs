import assert from 'node:assert/strict';
import { validateRelease, layoutFile } from './release-validation.mjs';
const directory='dist/runtime-tests/chat-archive-0.23.0-final';
await validateRelease({ version:'0.23.0', versionCode:24, coreCount:264, schemaSites:142,
  runtime:[{key:'chatArchive',directory,count:14}],scope:'Native archive/main moves, own pin ordering, notification/unread/draft independence, filtering and eligibility failure passed',
  extra:{device:'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',realArchiveSyncTested:false,
    historicalNotificationsValidation:'dist/runtime-tests/Harmogram-0.22.0-validation.json'},
  verify:async()=>{
    assert.ok(!(await layoutFile(directory,'18-main-without-four')).some(n=>n.id==='chat-row-4'));
    const both=await layoutFile(directory,'26-two-archived');
    assert.deepEqual(both.filter(n=>/^chat-row-/.test(n.id)).map(n=>n.id),['chat-row-4','chat-row-2']);
    for(const id of ['chat-pin-4','chat-unread-4','chat-muted-4']) assert.ok(both.some(n=>n.id===id));
    const main=await layoutFile(directory,'37-four-in-main'); assert.ok(main.some(n=>n.id==='chat-row-4')); assert.ok(!main.some(n=>n.id==='chat-pin-4'));
    assert.ok((await layoutFile(directory,'39-draft-after-return')).some(n=>n.type==='TextArea'&&n.text==='Archive_draft_stays'));
    assert.ok((await layoutFile(directory,'42-server-refusal')).some(n=>n.id==='chat-pin-notice'&&n.text.includes('会话移动失败')));
  }
});
