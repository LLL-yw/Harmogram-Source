import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
import { pngEvidence } from './png-evidence.mjs';
const root='dist/runtime-tests',version='0.57.0';
const manager=`${root}/topic-manager-${version}-final`,media=`${root}/topic-attachments-${version}-final`,reply=`${root}/topic-replies-${version}-final`,automatic=`${root}/automatic-privacy-${version}-final`,forum=`${root}/forum-reader-${version}-final`,native=`${root}/native-tdlib-${version}-final`;
const packagedTdlib=[],pngCaptureEvidence=[],screenshotEvidence=[];
await validateRelease({version,versionCode:58,coreCount:716,schemaSites:253,targets:['x86_64-demo','x86_64-tdlib','arm64'],
  runtime:[{key:'topicManagement',directory:manager,count:14,artifactTargets:['x86_64-demo','arm64']},{key:'topicAttachmentsRegression',directory:media,count:16,artifactTargets:['x86_64-demo','arm64']},{key:'topicRepliesRegression',directory:reply,count:14,artifactTargets:['x86_64-demo','arm64']},{key:'automaticPrivacyRegression',directory:automatic,count:10,artifactTargets:['x86_64-demo','arm64']},{key:'readonlyTopicLinksRegression',directory:forum,count:10,artifactTargets:['x86_64-demo','arm64']},{key:'nativeTdlibRegression',directory:native,count:12,artifactTargets:['x86_64-tdlib','arm64']}],
  scope:'Synthetic owner role create/rename/close/reopen with explicit confirmation and post-RPC readback; newly created topic history and sending, independent main drafts. Native JPEG decode/H264 playback and document picker open/cancel, synthetic topic uploads/replies/window/link regressions. Real local TDLib lifecycle separately tested. No real account, real uploads/management, physical device or ARM64 runtime.',
  extra:{nativeTdlibProbeTested:true,realAuthenticationTested:false,topicManagementSyntheticRuntimeTested:true,realTopicManagementTested:false,nativeSystemMusicRegressionThisRelease:false,packagedTdlib,pngCaptureEvidence,screenshotEvidence},
  verify:async()=>{
    for(const directory of [manager,media,reply,automatic,forum,native])for(const capture of await pngEvidence(directory))pngCaptureEvidence.push({directory,...capture});
    for(const target of ['x86_64-tdlib','arm64']){const manifest=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(manifest.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);packagedTdlib.push({target,...manifest.tdlibAudit});}
    const audit=await jsonFile(`${automatic}/capture-audit.json`);assert.equal(audit.passed,true);assert.equal(audit.checks.length,7);for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${automatic}/${item.file}`)),item.sha256);if(item.expectedBlack)assert.equal(item.black,item.samples);else assert.ok(item.bright/item.samples>=0.90);screenshotEvidence.push(item);}
    assert.ok((await layoutFile(manager,'51-managed-message')).some(n=>n.id==='forum-message-1049624576'&&n.text==='Managed_topic_text'));
    assert.ok((await layoutFile(manager,'39-readonly')).some(n=>n.id==='forum-status'&&n.text==='该话题已关闭'));
    assert.ok((await layoutFile(manager,'44-reopen-done')).some(n=>n.id==='topic-manager-notice'&&n.text==='话题重新开放已回读确认'));
    assert.ok((await layoutFile(manager,'58-source-draft')).some(n=>n.type==='TextArea'&&n.text==='Topic_management_source'));
    assert.ok((await layoutFile(media,'25-photo-decoded')).some(n=>n.text==='图片已加载'));
    assert.ok((await layoutFile(media,'37-video-paused')).some(n=>n.id==='video-status'&&n.text.startsWith('已暂停')));
    assert.ok((await layoutFile(reply,'31-refreshed-reply')).some(n=>n.id==='forum-reply-preview-1050673152'&&n.text==='Seed_topic_reply'));
    assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});
