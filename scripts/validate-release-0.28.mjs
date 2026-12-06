import assert from 'node:assert/strict';
import {validateRelease,layoutFile} from './release-validation.mjs';
const directory='dist/runtime-tests/reactions-0.28.0-final-run2',latest='dist/runtime-tests/latest-messages-0.28.0-final';
await validateRelease({version:'0.28.0',versionCode:29,coreCount:315,schemaSites:161,runtime:[{key:'reactions',directory,count:14},{key:'scrollLatestRegression',directory:latest,count:10}],
  scope:'Native ordinary reaction counters/toggle/picker/restrictions/tags/draft passed; keyboard bottom intent and latest/manual-scroll regression passed',
  extra:{device:'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',realReactionSyncTested:false,
    paidReactionImplemented:false,customEmojiReactionImplemented:false,premiumReactionAdditionImplemented:false,reactorListImplemented:false},
  verify:async()=>{
    assert.ok((await layoutFile(directory,'07-thumb-added')).some(n=>n.id==='reaction-chip-2-742391808-0'&&n.text==='👍 4'));
    assert.ok((await layoutFile(directory,'10-picker')).some(n=>n.id==='reaction-option-3'&&n.enabled==='false'));
    assert.ok((await layoutFile(directory,'15-fire-added')).some(n=>n.id==='reaction-chip-2-742391808-2'&&n.text==='🔥 1'));
    const restricted=await layoutFile(directory,'28-restriction-hint');assert.ok(restricted.some(n=>n.id==='reaction-option-0'&&n.enabled==='false'));assert.ok(restricted.some(n=>n.id==='reaction-option-1'&&n.enabled==='true'));
    assert.ok((await layoutFile(directory,'39-original-draft')).some(n=>n.type==='TextArea'&&n.text==='Reaction_draft_stays'));
    assert.ok((await layoutFile(latest,'16-scroll-away')).some(n=>n.id==='return-latest-messages'));
    assert.ok((await layoutFile(latest,'18-latest-again')).some(n=>n.id==='message-text-3-314572800'&&n.visible==='true'));
  }
});
