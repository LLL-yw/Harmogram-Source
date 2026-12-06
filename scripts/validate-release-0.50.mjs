import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
const privacy='dist/runtime-tests/screen-privacy-0.50.0-final', forum='dist/runtime-tests/forum-reader-0.50.0-final', native='dist/runtime-tests/native-tdlib-0.50.0-final';
const packagedTdlib=[], screenshotEvidence=[];
await validateRelease({version:'0.50.0',versionCode:51,coreCount:615,schemaSites:238,targets:['x86_64-demo','x86_64-tdlib','arm64'],
  runtime:[{key:'screenPrivacy',directory:privacy,count:10,artifactTargets:['x86_64-demo','arm64']},
    {key:'forumReaderRegression',directory:forum,count:10,artifactTargets:['x86_64-demo','arm64']},
    {key:'nativeTdlibRegression',directory:native,count:12,artifactTargets:['x86_64-tdlib','arm64']}],
  scope:'Manual whole-window privacy API and actual property readback; five separately hashed capture audits; settings/draft/forum/disconnect and fresh-process defaults, forum and real local TDLib lifecycle regressions. No automatic protected-chat policy, recording, recent-task-thumbnail, real-account or physical-device validation',
  extra:{nativeTdlibProbeTested:true,realAuthenticationTested:false,manualScreenPrivacyImplemented:true,automaticProtectedChatPrivacyImplemented:false,recordingTested:false,recentTaskThumbnailsTested:false,packagedTdlib,screenshotEvidence},
  verify:async()=>{
    for(const target of ['x86_64-tdlib','arm64']){const manifest=await jsonFile(`dist/Harmogram-0.50.0-${target}-unsigned.manifest.json`);assert.equal(manifest.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);packagedTdlib.push({target,...manifest.tdlibAudit});}
    for(const target of ['x86_64-demo','x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-0.50.0-${target}-unsigned.manifest.json`);assert.ok(m.moduleJson.module.requestPermissions.some(p=>p.name==='ohos.permission.PRIVACY_WINDOW'));}
    const captures=await jsonFile(`${privacy}/capture-audit.json`);assert.equal(captures.passed,true);assert.equal(captures.checks.length,5);
    for(const item of captures.checks){assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${privacy}/${item.file}`)),item.sha256);assert.ok(item.samples>1000);if(item.expectedBlack)assert.equal(item.black,item.samples);else assert.ok(item.bright/item.samples>=0.90);screenshotEvidence.push(item);}
    assert.ok((await layoutFile(privacy,'10-enabled')).some(n=>n.id==='settings-screen-privacy-status'&&n.text==='系统已确认窗口保护开启'));
    assert.ok((await layoutFile(privacy,'36-restart-off')).some(n=>n.id==='settings-screen-privacy-status'&&n.text==='窗口保护未开启'));
    assert.ok((await layoutFile(forum,'28-draft')).some(n=>n.type==='TextArea'&&n.text==='Forum_source_draft'));
    assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});
