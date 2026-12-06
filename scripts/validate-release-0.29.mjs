import assert from 'node:assert/strict';
import {validateRelease,layoutFile} from './release-validation.mjs';
const directory='dist/runtime-tests/reaction-members-0.29.0-final-run2',reactions='dist/runtime-tests/reactions-0.29.0-final';
await validateRelease({version:'0.29.0',versionCode:30,coreCount:323,schemaSites:164,
  runtime:[{key:'reactionMembers',directory,count:12},{key:'ordinaryReactionRegression',directory:reactions,count:14}],
  scope:'Native reaction member filters/pagination/privacy/back/draft and parent/child long-press separation passed; ordinary reactions regressed',
  extra:{device:'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',realReactionSyncTested:false,realMemberProfilesTested:false,paidReactionImplemented:false,customEmojiReactionImplemented:false},
  verify:async()=>{
    const filtered=await layoutFile(directory,'09-filtered-three');
    assert.equal(filtered.filter(n=>n.id?.startsWith('reaction-member-')).length,3);
    assert.ok(filtered.some(n=>n.text==='@carol_demo'));
    const all=await layoutFile(directory,'18-all-four');
    assert.equal(all.filter(n=>n.id?.startsWith('reaction-member-')).length,4);
    assert.ok(all.some(n=>n.text==='@harmogram_me'));
    const denied=await layoutFile(directory,'28-privacy-error');
    assert.ok(denied.some(n=>n.id==='reaction-members-error'&&n.text==='此消息未开放回应成员列表'));
    assert.equal(denied.filter(n=>n.id?.startsWith('reaction-member-')).length,0);
    assert.ok((await layoutFile(directory,'44-original-draft')).some(n=>n.type==='TextArea'&&n.text==='Members_draft_stays'));
    assert.ok((await layoutFile(directory,'46-bubble-menu')).some(n=>n.id==='message-reactions-open'));
    assert.ok((await layoutFile(reactions,'07-thumb-added')).some(n=>n.id==='reaction-chip-2-742391808-0'&&n.text==='👍 4'));
    assert.ok((await layoutFile(reactions,'10-picker')).some(n=>n.id==='reaction-option-3'&&n.enabled==='false'));
    assert.ok((await layoutFile(reactions,'39-original-draft')).some(n=>n.type==='TextArea'&&n.text==='Reaction_draft_stays'));
  }
});
