import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
const links='dist/runtime-tests/message-deep-links-0.48.0-final', regression='dist/runtime-tests/message-links-0.48.0-final', native='dist/runtime-tests/native-tdlib-0.48.0-final';
const packagedTdlib=[];
await validateRelease({version:'0.48.0',versionCode:49,coreCount:601,schemaSites:236,targets:['x86_64-demo','x86_64-tdlib','arm64'],
  runtime:[{key:'messageDeepLinks',directory:links,count:13,artifactTargets:['x86_64-demo','arm64']},
    {key:'messageLinksRegression',directory:regression,count:10,artifactTargets:['x86_64-demo','arm64']},
    {key:'nativeTdlibRegression',directory:native,count:12,artifactTargets:['x86_64-tdlib','arm64']}],
  scope:'Synthetic message links from bubble, scanner paste and warm external intent, explicit preview/cancel and older original positioning; topic-only preview without main-conversation fallback; existing link and real local TDLib regressions. No real account, physical QR scan or full forum view tested',
  extra:{device:'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',nativeTdlibProbeTested:true,realAuthenticationTested:false,forumTopicNavigationImplemented:false,mediaTimestampNavigationImplemented:false,packagedTdlib},
  verify:async()=>{
    for(const target of ['x86_64-tdlib','arm64']){const manifest=await jsonFile(`dist/Harmogram-0.48.0-${target}-unsigned.manifest.json`);assert.equal(manifest.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);packagedTdlib.push({target,...manifest.tdlibAudit});}
    assert.ok((await layoutFile(links,'09-first-preview')).some(n=>n.id==='deep-link-title'&&n.text==='Telegram X 研究 · 演示'));
    assert.ok((await layoutFile(links,'15-target-text')).some(n=>n.id==='search-focused-message'));
    assert.ok((await layoutFile(links,'31-topic-target')).some(n=>n.id==='deep-link-open'&&n.enabled==='false'));
    assert.ok((await layoutFile(links,'40-final-draft')).some(n=>n.type==='TextArea'&&n.text==='Deep_link_draft'));
    assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});
