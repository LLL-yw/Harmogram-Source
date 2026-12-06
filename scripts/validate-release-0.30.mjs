import assert from 'node:assert/strict';
import {validateRelease,layoutFile} from './release-validation.mjs';
const directory='dist/runtime-tests/message-selection-0.30.0-final',reactions='dist/runtime-tests/reactions-0.30.0-final';
await validateRelease({version:'0.30.0',versionCode:31,coreCount:335,schemaSites:168,
  runtime:[{key:'messageSelection',directory,count:15},{key:'ordinaryReactionRegression',directory:reactions,count:14}],
  scope:'Native multi-selection, common permissions, copy, batch forward/attribution, explicit self/all deletion, cancellation/navigation/draft preservation and ordinary reaction regression passed',
  extra:{device:'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',realBulkForwardTested:false,realBulkDeletionTested:false,nativeClipboardContentsRead:false},
  verify:async()=>{
    const selected=await layoutFile(directory,'08-selected-two');assert.ok(selected.some(n=>n.id==='selection-count'&&n.text==='已选择 2 / 100 条'));
    assert.equal(selected.filter(n=>n.type==='TextArea'&&n.visible==='true').length,0);
    const forwarded=await layoutFile(directory,'26-forwarded-ready');assert.ok(forwarded.some(n=>n.id==='message-text-4-1049624576'));assert.ok(forwarded.some(n=>n.id==='message-text-4-1050673152'));
    const all=await layoutFile(directory,'33-own-all-preview');assert.ok(all.some(n=>n.id==='selection-delete-scope'&&n.text==='将为所有成员删除所选 2 条消息。'));
    const self=await layoutFile(directory,'45-self-preview');assert.ok(self.some(n=>n.id==='selection-delete-self'));assert.equal(self.filter(n=>n.id==='selection-delete-all').length,0);
    const deleted=await layoutFile(directory,'56-source-deleted');assert.equal(deleted.filter(n=>n.id==='message-text-1-104857600'||n.id==='message-text-1-209715200').length,0);assert.ok(deleted.some(n=>n.type==='TextArea'&&n.text==='Selection_draft_stays'));
    assert.ok((await layoutFile(reactions,'07-thumb-added')).some(n=>n.id==='reaction-chip-2-742391808-0'&&n.text==='👍 4'));
    assert.ok((await layoutFile(reactions,'39-original-draft')).some(n=>n.type==='TextArea'&&n.text==='Reaction_draft_stays'));
  }
});
