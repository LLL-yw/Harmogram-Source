import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
import { pngEvidence } from './png-evidence.mjs';
const version='0.61.0',root='dist/runtime-tests';
const timed=`${root}/video-timestamps-${version}-final`,deep=`${root}/message-deep-links-${version}-final`,media=`${root}/topic-attachments-${version}-final`,automatic=`${root}/automatic-privacy-${version}-final`,forum=`${root}/forum-reader-${version}-final`,native=`${root}/native-tdlib-${version}-final`;
const audio=`${root}/audio-timestamps-${version}-final-run2`,music=`${root}/music-privacy-${version}-final`;
const packagedTdlib=[],pngCaptureEvidence=[],screenshotEvidence=[];
await validateRelease({version,versionCode:62,coreCount:758,schemaSites:261,targets:['x86_64-demo','x86_64-tdlib','arm64'],
  runtime:[{key:'audioTimestampLinks',directory:audio,count:12,artifactTargets:['x86_64-demo','arm64']},{key:'systemMusicPrivacyRegression',directory:music,count:14,artifactTargets:['x86_64-demo','arm64']},{key:'videoTimestampLinks',directory:timed,count:12,artifactTargets:['x86_64-demo','arm64']},{key:'ordinaryMessageLinksRegression',directory:deep,count:13,artifactTargets:['x86_64-demo','arm64']},{key:'topicMediaAndNormalPlayerRegression',directory:media,count:16,artifactTargets:['x86_64-demo','arm64']},{key:'automaticPrivacyRegression',directory:automatic,count:10,artifactTargets:['x86_64-demo','arm64']},{key:'readonlyTopicLinksRegression',directory:forum,count:10,artifactTargets:['x86_64-demo','arm64']},{key:'nativeTdlibRegression',directory:native,count:12,artifactTargets:['x86_64-tdlib','arm64']}],
  scope:'Synthetic direct-video t=5 message link, explicit media/play confirmation and actual native paused seek to five seconds, manual seek/play/pause and source draft return. t=8 preview-only. Ordinary links/readonly forum, media/JPEG/H264/picker and automatic window regressions. Real local TDLib lifecycle separately tested. Audio t=12 paused native seek and actual AVSession metadata readback, public/private music transitions; management post-ack readback errors covered in core only. No real Telegram network/account, voice/forum/preview-media timestamps or physical-device run.',
  extra:{nativeTdlibProbeTested:true,realAuthenticationTested:false,syntheticTimedVideoLinkNativeTested:true,audioTimestampLinksImplemented:true,detachedMediaDownloadFixNativeTested:true,managerReadbackErrorClassificationCoreTested:true,forumTimestampLinksImplemented:false,packagedTdlib,pngCaptureEvidence,screenshotEvidence},
  verify:async()=>{
    for(const directory of [timed,audio,music,deep,media,automatic,forum,native])for(const capture of await pngEvidence(directory))pngCaptureEvidence.push({directory,...capture});
    for(const target of ['x86_64-tdlib','arm64']){const manifest=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(manifest.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);packagedTdlib.push({target,...manifest.tdlibAudit});}
    const audit=await jsonFile(`${automatic}/capture-audit.json`);assert.equal(audit.passed,true);assert.equal(audit.checks.length,7);for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${automatic}/${item.file}`)),item.sha256);if(item.expectedBlack)assert.equal(item.black,item.samples);else assert.ok(item.bright/item.samples>=0.90);screenshotEvidence.push(item);}
    assert.ok((await layoutFile(timed,'13-initial-five')).some(n=>n.id==='video-status'&&/^已暂停 · 5\./.test(n.text)));
    assert.ok((await layoutFile(audio,'13-initial-twelve')).some(n=>n.id==='music-status'&&/^已暂停 · 12\./.test(n.text)));
    const audioSession=await layoutFile(audio,'15-system-ready');assert.ok(audioSession.some(n=>n.id==='music-session-state'&&n.text==='已接入系统媒体播控'));assert.ok(audioSession.some(n=>n.id==='music-system-privacy'&&n.text==='系统标题已同步'));
    assert.ok((await layoutFile(audio,'30-source-draft')).some(n=>n.type==='TextArea'&&n.text==='Audio_timestamp_source'));
    assert.ok(!(await layoutFile(audio,'31-out-of-range-ready')).some(n=>n.id==='deep-link-audio-open'));
    assert.ok((await layoutFile(timed,'29-source-draft')).some(n=>n.type==='TextArea'&&n.text==='Timestamp_source_draft'));
    const invalid=await layoutFile(timed,'30-out-of-range-ready');assert.ok(!invalid.some(n=>n.id==='deep-link-video-open'));assert.ok(invalid.some(n=>n.id==='deep-link-open'&&n.enabled==='false'));
    assert.ok((await layoutFile(media,'37-video-paused')).some(n=>n.id==='video-status'&&n.text.startsWith('已暂停')));
    assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});
