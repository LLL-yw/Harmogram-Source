import assert from 'node:assert/strict';
import {validateRelease,layoutFile} from './release-validation.mjs';
const directory='dist/runtime-tests/message-pins-0.27.0-final';
await validateRelease({version:'0.27.0',versionCode:28,coreCount:304,schemaSites:153,
  runtime:[{key:'messagePins',directory,count:20}],scope:'Native pinned bar/list/cursor, old original jump, permissions, group notification choice, private scopes, cancel/unpin/new pin and draft preservation passed',
  extra:{device:'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',realMessagePinSyncTested:false,
    realMemberNotificationDeliveryTested:false,unpinAllImplemented:false,listBudget:200},
  verify:async()=>{
    const page=await layoutFile(directory,'09-three-pins');assert.equal(page.filter(n=>/^pinned-result-/.test(n.id)).length,3);
    assert.ok((await layoutFile(directory,'11-old-focused')).some(n=>n.id==='message-text-3-10485760'&&n.visible==='true'));
    assert.ok(!(await layoutFile(directory,'12-no-pin-right')).some(n=>n.id==='message-pin-action'));
    assert.ok((await layoutFile(directory,'36-notify-on')).some(n=>n.id==='message-pin-notify'&&n.text==='通知成员：开'));
    assert.ok((await layoutFile(directory,'38-link-pinned')).some(n=>n.id==='message-pinned-742391808'));
    assert.ok((await layoutFile(directory,'44-group-draft-retained')).some(n=>n.type==='TextArea'&&n.text==='Pin_group_draft'));
    assert.ok((await layoutFile(directory,'50-self-default')).some(n=>n.id==='message-pin-scope'&&n.text==='范围：仅自己'));
    assert.ok(!(await layoutFile(directory,'55-private-unpinned')).some(n=>n.id==='pinned-bar-preview'));
    assert.ok((await layoutFile(directory,'58-both-choice')).some(n=>n.id==='message-pin-scope'&&n.text==='范围：双方'));
  }
});
