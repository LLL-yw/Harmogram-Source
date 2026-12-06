import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
const forum='dist/runtime-tests/forum-reader-0.49.0-final', links='dist/runtime-tests/message-deep-links-0.49.0-final', native='dist/runtime-tests/native-tdlib-0.49.0-final';
const packagedTdlib=[];
await validateRelease({version:'0.49.0',versionCode:50,coreCount:609,schemaSites:238,targets:['x86_64-demo','x86_64-tdlib','arm64'],
  runtime:[{key:'forumReader',directory:forum,count:10,artifactTargets:['x86_64-demo','arm64']},
    {key:'messageDeepLinksRegression',directory:links,count:13,artifactTargets:['x86_64-demo','arm64']},
    {key:'nativeTdlibRegression',directory:native,count:12,artifactTargets:['x86_64-tdlib','arm64']}],
  scope:'Synthetic independent read-only forum topic with anchored message, latest and older pagination, cross-topic isolation, preview return and source draft preservation; message deep link and real local TDLib lifecycle regressions. No real account, topic sending, topic list or physical device tested',
  extra:{nativeTdlibProbeTested:true,realAuthenticationTested:false,forumTopicReadOnly:true,forumTopicSendingImplemented:false,mediaTimestampNavigationImplemented:false,packagedTdlib},
  verify:async()=>{
    for(const target of ['x86_64-tdlib','arm64']){const manifest=await jsonFile(`dist/Harmogram-0.49.0-${target}-unsigned.manifest.json`);assert.equal(manifest.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);packagedTdlib.push({target,...manifest.tdlibAudit});}
    assert.ok((await layoutFile(forum,'14-target')).some(n=>n.id==='forum-focused'&&n.visible==='true'));
    assert.ok((await layoutFile(forum,'21-exhausted')).some(n=>n.id==='forum-count'&&n.text==='已显示 45 条话题消息'));
    assert.ok((await layoutFile(forum,'28-draft')).some(n=>n.type==='TextArea'&&n.text==='Forum_source_draft'));
    assert.ok((await layoutFile(links,'40-final-draft')).some(n=>n.type==='TextArea'&&n.text==='Deep_link_draft'));
    assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});
