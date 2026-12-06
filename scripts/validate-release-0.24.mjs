import assert from 'node:assert/strict';
import {validateRelease,layoutFile} from './release-validation.mjs';
const directory='dist/runtime-tests/latest-messages-0.24.0-final';
await validateRelease({version:'0.24.0',versionCode:25,coreCount:271,schemaSites:143,
  runtime:[{key:'latestMessages',directory,count:10}],scope:'Native old-result return, latest actual message, focus clearing, manual scroll return and cross-chat draft preservation passed',
  extra:{device:'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',realHistoryNetworkTested:false,historyWindowStillBounded:true},
  verify:async()=>{
    const old=await layoutFile(directory,'12-latest-control');assert.ok(old.some(n=>n.id==='return-latest-messages'));assert.ok(old.some(n=>n.id==='search-focused-message'));
    const latest=await layoutFile(directory,'14-latest-restored');assert.ok(latest.some(n=>n.id==='message-text-3-314572800'&&n.visible==='true'));assert.ok(!latest.some(n=>n.id==='search-focused-message'));
    for(const label of ['14-latest-restored','24-original-draft'])assert.ok((await layoutFile(directory,label)).some(n=>n.type==='TextArea'&&n.text==='Latest_draft_stays'));
    assert.ok((await layoutFile(directory,'16-scroll-away')).some(n=>n.id==='return-latest-messages'));
  }
});
