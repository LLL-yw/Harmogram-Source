import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
import { pngEvidence } from './png-evidence.mjs';
const version='0.60.0',root='dist/runtime-tests';
const timed=`${root}/video-timestamps-${version}-final`,deep=`${root}/message-deep-links-${version}-final`,media=`${root}/topic-attachments-${version}-final`,automatic=`${root}/automatic-privacy-${version}-final`,forum=`${root}/forum-reader-${version}-final`,native=`${root}/native-tdlib-${version}-final`;
const packagedTdlib=[],pngCaptureEvidence=[],screenshotEvidence=[];
await validateRelease({version,versionCode:61,coreCount:744,schemaSites:261,targets:['x86_64-demo','x86_64-tdlib','arm64'],
  runtime:[{key:'videoTimestampLinks',directory:timed,count:12,artifactTargets:['x86_64-demo','arm64']},{key:'ordinaryMessageLinksRegression',directory:deep,count:13,artifactTargets:['x86_64-demo','arm64']},{key:'topicMediaAndNormalPlayerRegression',directory:media,count:16,artifactTargets:['x86_64-demo','arm64']},{key:'automaticPrivacyRegression',directory:automatic,count:10,artifactTargets:['x86_64-demo','arm64']},{key:'readonlyTopicLinksRegression',directory:forum,count:10,artifactTargets:['x86_64-demo','arm64']},{key:'nativeTdlibRegression',directory:native,count:12,artifactTargets:['x86_64-tdlib','arm64']}],
  scope:'Synthetic direct-video t=5 message link, explicit media/play confirmation and actual native paused seek to five seconds, manual seek/play/pause and source draft return. t=8 preview-only. Ordinary links/readonly forum, media/JPEG/H264/picker and automatic window regressions. Real local TDLib lifecycle separately tested. No real Telegram network/account, audio/voice/forum/preview-media timestamps or physical-device run.',
  extra:{nativeTdlibProbeTested:true,realAuthenticationTested:false,syntheticTimedVideoLinkNativeTested:true,audioTimestampLinksImplemented:false,forumTimestampLinksImplemented:false,packagedTdlib,pngCaptureEvidence,screenshotEvidence},
  verify:async()=>{
    for(const directory of [timed,deep,media,automatic,forum,native])for(const capture of await pngEvidence(directory))pngCaptureEvidence.push({directory,...capture});
    for(const target of ['x86_64-tdlib','arm64']){const manifest=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(manifest.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);packagedTdlib.push({target,...manifest.tdlibAudit});}
    const audit=await jsonFile(`${automatic}/capture-audit.json`);assert.equal(audit.passed,true);assert.equal(audit.checks.length,7);for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${automatic}/${item.file}`)),item.sha256);if(item.expectedBlack)assert.equal(item.black,item.samples);else assert.ok(item.bright/item.samples>=0.90);screenshotEvidence.push(item);}
    assert.ok((await layoutFile(timed,'13-initial-five')).some(n=>n.id==='video-status'&&/^已暂停 · 5\./.test(n.text)));
    assert.ok((await layoutFile(timed,'29-source-draft')).some(n=>n.type==='TextArea'&&n.text==='Timestamp_source_draft'));
    const invalid=await layoutFile(timed,'30-out-of-range-ready');assert.ok(!invalid.some(n=>n.id==='deep-link-video-open'));assert.ok(invalid.some(n=>n.id==='deep-link-open'&&n.enabled==='false'));
    assert.ok((await layoutFile(media,'37-video-paused')).some(n=>n.id==='video-status'&&n.text.startsWith('已暂停')));
    assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});
