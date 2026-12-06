import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
import { pngEvidence } from './png-evidence.mjs';
const sending='dist/runtime-tests/topic-sending-0.53.0-final', automatic='dist/runtime-tests/automatic-privacy-0.53.0-final', forum='dist/runtime-tests/forum-reader-0.53.0-final', native='dist/runtime-tests/native-tdlib-0.53.0-final';
const packagedTdlib=[], screenshotEvidence=[], pngCaptureEvidence=[];
await validateRelease({version:'0.53.0',versionCode:54,coreCount:654,schemaSites:244,targets:['x86_64-demo','x86_64-tdlib','arm64'],
  runtime:[{key:'topicSending',directory:sending,count:14,artifactTargets:['x86_64-demo','arm64']},
    {key:'automaticPrivacyRegression',directory:automatic,count:10,artifactTargets:['x86_64-demo','arm64']},
    {key:'readonlyTopicLinksRegression',directory:forum,count:10,artifactTargets:['x86_64-demo','arm64']},
    {key:'nativeTdlibRegression',directory:native,count:12,artifactTargets:['x86_64-tdlib','arm64']}],
  scope:'Two synthetic directory topics send explicitly scoped text with independent in-memory drafts, one-message history refresh and directory preview update; closed topic remains readonly, main/unrelated drafts retained. Readonly link, automatic window privacy and real local TDLib lifecycle regressions. No real sends, cloud topic drafts, attachments, management or physical-device validation',
  extra:{nativeTdlibProbeTested:true,realAuthenticationTested:false,forumTopicTextSendingImplemented:true,topicCloudDraftsImplemented:false,closedTopicAdminSendingImplemented:false,packagedTdlib,screenshotEvidence,pngCaptureEvidence},
  verify:async()=>{
    for(const directory of [sending,automatic,forum,native]) for(const capture of await pngEvidence(directory)) pngCaptureEvidence.push({directory,...capture});
    for(const target of ['x86_64-tdlib','arm64']){const manifest=await jsonFile(`dist/Harmogram-0.53.0-${target}-unsigned.manifest.json`);assert.equal(manifest.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);packagedTdlib.push({target,...manifest.tdlibAudit});}
    const captures=await jsonFile(`${automatic}/capture-audit.json`);assert.equal(captures.passed,true);assert.equal(captures.checks.length,7);for(const item of captures.checks){assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${automatic}/${item.file}`)),item.sha256);if(item.expectedBlack)assert.equal(item.black,item.samples);else assert.ok(item.bright/item.samples>=0.90);screenshotEvidence.push(item);}
    assert.ok((await layoutFile(sending,'30-first-draft-cleared')).some(n=>n.id==='forum-send-input'&&n.text===''));
    assert.ok((await layoutFile(sending,'36-updated-preview')).some(n=>n.id==='topics-preview-102'&&n.text==='Topic_03_draft'));
    assert.ok((await layoutFile(sending,'40-second-message')).some(n=>n.id==='forum-message-1050673152'&&n.text==='Topic_04_draft'));
    assert.ok((await layoutFile(sending,'43-closed')).some(n=>n.id==='forum-read-only'));
    assert.ok((await layoutFile(sending,'46-main-draft')).some(n=>n.type==='TextArea'&&n.text==='Topic_send_main'));
    assert.ok((await layoutFile(sending,'50-source-draft')).some(n=>n.type==='TextArea'&&n.text==='Topic_send_source'));
    assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});
