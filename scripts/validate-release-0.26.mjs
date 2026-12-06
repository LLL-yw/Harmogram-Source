import assert from 'node:assert/strict';
import {validateRelease,layoutFile} from './release-validation.mjs';
const directory='dist/runtime-tests/chat-history-0.26.0-final-run2';
await validateRelease({version:'0.26.0',versionCode:27,coreCount:292,schemaSites:149,
  runtime:[{key:'historyActions',directory,count:15}],scope:'Native history self/all scope, cancel/Back, draft protection/retention, send after clear, capability refusal and personal Archive removal passed',
  extra:{device:'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',realHistoryDeletionTested:false,
    destructiveGroupDeletionImplemented:false,draftsMustBeClearedBeforePersonalChatRemoval:true},
  verify:async()=>{
    assert.ok((await layoutFile(directory,'08-self-confirm')).some(n=>n.text==='确认清空自己的历史'));
    assert.ok((await layoutFile(directory,'15-draft-protection')).some(n=>n.id==='chat-row-4'));
    const empty=await layoutFile(directory,'21-empty-history');assert.ok(!empty.some(n=>/^message-text-4-/.test(n.id)));assert.ok(empty.some(n=>n.type==='TextArea'&&n.text==='History_draft_keep'));
    assert.ok((await layoutFile(directory,'28-all-preview')).some(n=>n.text==='确认清空所有人的历史'));
    assert.ok((await layoutFile(directory,'39-permission-refusal')).some(n=>n.id==='chat-pin-notice'&&n.text==='Telegram 当前不允许清空此聊天历史'));
    const final=await layoutFile(directory,'53-other-chats');assert.ok(!final.some(n=>n.id==='chat-row-2'));assert.ok(final.some(n=>n.id==='chat-pin-1'));assert.ok(final.some(n=>n.id==='chat-row-4'));
  }
});
