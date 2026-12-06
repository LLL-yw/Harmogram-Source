import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
const automatic='dist/runtime-tests/automatic-privacy-0.51.0-final', manual='dist/runtime-tests/screen-privacy-0.51.0-final', forum='dist/runtime-tests/forum-reader-0.51.0-final', native='dist/runtime-tests/native-tdlib-0.51.0-final';
const packagedTdlib=[], screenshotEvidence=[];
await validateRelease({version:'0.51.0',versionCode:52,coreCount:626,schemaSites:238,targets:['x86_64-demo','x86_64-tdlib','arm64'],
  runtime:[{key:'automaticPrivacy',directory:automatic,count:10,artifactTargets:['x86_64-demo','arm64']},
    {key:'manualPrivacyRegression',directory:manual,count:10,artifactTargets:['x86_64-demo','arm64']},
    {key:'forumReaderRegression',directory:forum,count:10,artifactTargets:['x86_64-demo','arm64']},
    {key:'nativeTdlibRegression',directory:native,count:12,artifactTargets:['x86_64-tdlib','arm64']}],
  scope:'Synthetic protected chat/global search/message preview automatically trigger window privacy, manual disable cannot override scopes, list body redaction and independent release; manual privacy, ordinary forum and real local TDLib lifecycle regressions. Twelve separate screenshot audits. No real account, protected-media runtime, recording, recents or physical-device validation',
  extra:{nativeTdlibProbeTested:true,realAuthenticationTested:false,automaticProtectedChatPrivacyImplemented:true,protectedMediaRuntimeTested:false,systemMetadataPrivacyImplemented:false,recordingTested:false,recentTaskThumbnailsTested:false,packagedTdlib,screenshotEvidence},
  verify:async()=>{
    for(const target of ['x86_64-tdlib','arm64']){const manifest=await jsonFile(`dist/Harmogram-0.51.0-${target}-unsigned.manifest.json`);assert.equal(manifest.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);packagedTdlib.push({target,...manifest.tdlibAudit});}
    for(const [directory,count] of [[automatic,7],[manual,5]]){const captures=await jsonFile(`${directory}/capture-audit.json`);assert.equal(captures.passed,true);assert.equal(captures.checks.length,count);for(const item of captures.checks){assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);assert.ok(item.samples>1000);if(item.expectedBlack)assert.equal(item.black,item.samples);else assert.ok(item.bright/item.samples>=0.90);screenshotEvidence.push({directory,...item});}}
    assert.ok((await layoutFile(automatic,'17-auto-retained')).some(n=>n.id==='settings-screen-privacy-status'&&n.text==='当前内容已自动保护'));
    assert.ok((await layoutFile(automatic,'42-draft')).some(n=>n.type==='TextArea'&&n.text==='Automatic_privacy_draft'));
    assert.ok((await layoutFile(manual,'36-restart-off')).some(n=>n.id==='settings-screen-privacy-status'&&n.text==='窗口保护未开启'));
    assert.ok((await layoutFile(forum,'28-draft')).some(n=>n.type==='TextArea'&&n.text==='Forum_source_draft'));
    assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});
