import assert from 'node:assert/strict';
import {validateRelease,layoutFile} from './release-validation.mjs';
const directory='dist/runtime-tests/chat-activity-0.31.0-final',selection='dist/runtime-tests/message-selection-0.31.0-final';
await validateRelease({version:'0.31.0',versionCode:32,coreCount:347,schemaSites:170,
  runtime:[{key:'chatActivity',directory,count:8},{key:'multiSelectionRegression',directory:selection,count:15}],
  scope:'Native incoming typing/recording/cancel display, actual input/Home/navigation/draft/send and multi-selection regression passed',
  extra:{device:'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',realTypingDeliveryTested:false,voiceRecordingImplemented:false,outgoingActivityTimingVerifiedBy:'core tests only'},
  verify:async()=>{
    assert.ok((await layoutFile(directory,'04-incoming-typing')).some(n=>n.id==='chat-activity'&&n.text.includes('小雨 林正在输入')));
    assert.ok((await layoutFile(directory,'05-recording-voice')).some(n=>n.id==='chat-activity'&&n.text.includes('阿明正在录音')&&!n.text.includes('小雨')));
    assert.equal((await layoutFile(directory,'06-activity-expired')).filter(n=>n.id==='chat-activity').length,0);
    assert.ok((await layoutFile(directory,'14-resumed-private')).some(n=>n.type==='TextArea'&&n.text==='Private_activity_draft'));
    assert.ok((await layoutFile(directory,'17-group-draft-restored')).some(n=>n.type==='TextArea'&&n.text==='Activity_draft_stays'));
    assert.ok((await layoutFile(directory,'25-sent-message')).some(n=>n.id==='message-text-2-1049624576'&&n.text==='Activity_draft_stays'));
    assert.ok((await layoutFile(selection,'23-forward-result')).some(n=>n.text.startsWith('转发：已提交 2 条，未成功 0 条，结果未确认 0 条')));
    assert.ok((await layoutFile(selection,'56-source-deleted')).some(n=>n.type==='TextArea'&&n.text==='Selection_draft_stays'));
  }
});
