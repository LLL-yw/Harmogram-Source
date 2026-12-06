import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
import { pngEvidence } from './png-evidence.mjs';
const music='dist/runtime-tests/music-privacy-0.56.0-final', bubbles='dist/runtime-tests/topic-bubbles-0.56.0-final', sending='dist/runtime-tests/topic-attachments-0.56.0-final', automatic='dist/runtime-tests/automatic-privacy-0.56.0-final', forum='dist/runtime-tests/forum-reader-0.56.0-final', native='dist/runtime-tests/native-tdlib-0.56.0-final';
const packagedTdlib=[], screenshotEvidence=[], pngCaptureEvidence=[];
await validateRelease({version:'0.56.0',versionCode:57,coreCount:702,schemaSites:246,targets:['x86_64-demo','x86_64-tdlib','arm64'],
  runtime:[{key:'sameTopicReplies',directory:'dist/runtime-tests/topic-replies-0.56.0-final',count:14,artifactTargets:['x86_64-demo','arm64']},{key:'systemMusicPrivacy',directory:music,count:14,artifactTargets:['x86_64-demo','arm64']},
    {key:'topicBubbleLayout',directory:bubbles,count:3,artifactTargets:['x86_64-demo','arm64']},
    {key:'topicAttachments',directory:sending,count:16,artifactTargets:['x86_64-demo','arm64']},
    {key:'automaticPrivacyRegression',directory:automatic,count:10,artifactTargets:['x86_64-demo','arm64']},
    {key:'readonlyTopicLinksRegression',directory:forum,count:10,artifactTargets:['x86_64-demo','arm64']},
    {key:'nativeTdlibRegression',directory:native,count:12,artifactTargets:['x86_64-tdlib','arm64']}],
  scope:'Native JPEG decode, H264 playback/pause and system document picker open/cancel; synthetic topic photo/video/document uploads and pending-ID replacement, independent file/caption drafts and refresh. Synthetic same-topic reply selection, target/body retention, cancel/reselect, quoted submitted/refreshed history and draft isolation. Actual AAC/AVSession owned-controller readback and OS service dumps confirm manual metadata redaction, next/pause/public restoration and stop cleanup. Adaptive bounds/text sending and window/link regressions. Real local TDLib lifecycle separately tested. No real account, automatic protected-audio runtime, injected OS failure, lockscreen UI, recording, recents or physical-device validation',
  extra:{topicMediaNativeTested:true,realTelegramUploadTested:false,nativeFileImportRoundTripTested:false,sameTopicReplyNativeTested:true,nativeTdlibProbeTested:true,realAuthenticationTested:false,systemMusicMetadataPrivacyImplemented:true,manualSystemMusicMetadataRuntimeTested:true,automaticProtectedMusicRuntimeTested:false,lockscreenUiTested:false,recordingTested:false,recentTaskThumbnailsTested:false,packagedTdlib,screenshotEvidence,pngCaptureEvidence},
  verify:async()=>{
    const replyLayout=await layoutFile('dist/runtime-tests/topic-replies-0.56.0-final','31-refreshed-reply'); assert.ok(replyLayout.some(n=>n.id==='forum-reply-preview-1050673152'&&n.text==='Seed_topic_reply')); assert.ok(replyLayout.some(n=>n.id==='forum-message-1050673152'&&n.text==='Reply_topic_text')); assert.ok(!replyLayout.some(n=>n.id==='forum-reply-target')); for(const capture of await pngEvidence('dist/runtime-tests/topic-replies-0.56.0-final')) pngCaptureEvidence.push({directory:'dist/runtime-tests/topic-replies-0.56.0-final',...capture});
    for(const directory of [music,bubbles,sending,automatic,forum,native]) for(const capture of await pngEvidence(directory)) pngCaptureEvidence.push({directory,...capture});
    for(const target of ['x86_64-tdlib','arm64']){const manifest=await jsonFile(`dist/Harmogram-0.56.0-${target}-unsigned.manifest.json`);assert.equal(manifest.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);packagedTdlib.push({target,...manifest.tdlibAudit});}
    const captures=await jsonFile(`${automatic}/capture-audit.json`);assert.equal(captures.passed,true);assert.equal(captures.checks.length,7);for(const item of captures.checks){assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${automatic}/${item.file}`)),item.sha256);if(item.expectedBlack)assert.equal(item.black,item.samples);else assert.ok(item.bright/item.samples>=0.90);screenshotEvidence.push(item);}
    const privateOs=await readFile(`${music}/24-private-os.log`,'utf8');assert.match(privateOs,/assetid\s*: harmogram-private-audio/);assert.match(privateOs,/title\s*: 受保护的音频/);assert.doesNotMatch(privateOs,/Harmogram 音乐测试 A|assetid\s*: 103/);
    assert.match(await readFile(`${music}/36-restored-os.log`,'utf8'),/title\s*: Harmogram 音乐测试 B/);
    assert.match(await readFile(`${music}/42-stopped-os.log`,'utf8'),/Count\s*: 0/);
    const box=n=>{const m=n.bounds.match(/^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$/);assert.ok(m);return {width:+m[3]-m[1],height:+m[4]-m[2],right:+m[3]};};
    const layout=await layoutFile(bubbles,'24-both-geometry'), short=box(layout.find(n=>n.id==='forum-bubble-1049624576')),long=box(layout.find(n=>n.id==='forum-bubble-1050673152')),list=box(layout.find(n=>n.id==='forum-message-list'));
    assert.ok(short.width<list.width*0.5&&long.width>short.width&&long.height>short.height&&long.width<=list.width*0.87&&Math.abs(long.right-list.right)<=6);
    assert.ok((await layoutFile(sending,'58-source-draft')).some(n=>n.type==='TextArea'&&n.text==='Topic_attachment_source'));
    assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});


