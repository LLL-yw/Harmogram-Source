import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
import { pngEvidence } from './png-evidence.mjs';
const version='0.63.0',root='dist/runtime-tests';
const video=`${root}/video-controls-${version}-final-run2`,audio=`${root}/audio-timestamps-${version}-final`,music=`${root}/music-privacy-${version}-final`,media=`${root}/topic-attachments-${version}-final`,automatic=`${root}/automatic-privacy-${version}-final`,forum=`${root}/forum-reader-${version}-final`,native=`${root}/native-tdlib-${version}-final`;
const senders=`${root}/search-senders-${version}-final`,identities=`${root}/search-identities-${version}-final`;
const packagedTdlib=[],pngCaptureEvidence=[],screenshotEvidence=[];
await validateRelease({version,versionCode:64,coreCount:770,schemaSites:268,targets:['x86_64-demo','x86_64-tdlib','arm64'],
  runtime:[{key:'nativeVideoControls',directory:video,count:13,artifactTargets:['x86_64-demo','arm64']},{key:'linkedMusicPresentation',directory:audio,count:15,artifactTargets:['x86_64-demo','arm64']},{key:'systemMusicPrivacyRegression',directory:music,count:14,artifactTargets:['x86_64-demo','arm64']},{key:'senderSearch',directory:senders,count:15,artifactTargets:['x86_64-demo','arm64']},{key:'searchIdentitiesRegression',directory:identities,count:13,artifactTargets:['x86_64-demo','arm64']},{key:'automaticPrivacyRegression',directory:automatic,count:10,artifactTargets:['x86_64-demo','arm64']},{key:'readonlyTopicLinksRegression',directory:forum,count:10,artifactTargets:['x86_64-demo','arm64']},{key:'nativeTdlibRegression',directory:native,count:12,artifactTargets:['x86_64-tdlib','arm64']}],
  scope:'Actual local H264 native playback at selected 0.5x and 2x with elapsed-position evidence tolerant of UITest command latency, bounded ten-second skips, paused speed changes and fresh-view reset. Linked audio t=12 actual AVPlayer/AVSession plus single full music panel and restored mini player. Music privacy, typed user/anonymous-source sender search, username picker/cancel/filter intersection/pagination/scope reset, search identities, automatic window and readonly links regressions. Real local TDLib lifecycle separately tested. No real Telegram network/account, precision rate benchmark, sound-track/HDR/other-codec speed test or physical device.',
  extra:{nativeTdlibProbeTested:true,realAuthenticationTested:false,senderSearchNativeTested:true,musicRoundedClipNativeViewed:true,musicPanelDuplicationFixNativeTested:true,videoRatesNativeMeasured:[0.5,2],packagedTdlib,pngCaptureEvidence,screenshotEvidence},
  verify:async()=>{
    const senderResult=await layoutFile(senders,'16-user-results');assert.ok(senderResult.some(n=>n.id==='search-result-2-209715200'));assert.ok(senderResult.some(n=>n.id==='search-result-2-524288000'));
    assert.ok((await layoutFile(senders,'28-anonymous-result')).some(n=>n.id==='search-result-2-104857600'));
    assert.ok((await layoutFile(senders,'43-all-pages')).some(n=>n.id==='message-search-count'&&/^7 条已加载.*7 条/.test(n.text)));
    assert.ok(!(await layoutFile(senders,'45-global')).some(n=>n.id==='search-select-sender'));
    assert.ok((await layoutFile(senders,'53-source-draft')).some(n=>n.type==='TextArea'&&n.text==='Sender_unrelated_draft'));
    for(const directory of [video,audio,music,senders,identities,automatic,forum,native])for(const capture of await pngEvidence(directory))pngCaptureEvidence.push({directory,...capture});
    for(const target of ['x86_64-tdlib','arm64']){const manifest=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(manifest.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);packagedTdlib.push({target,...manifest.tdlibAudit});}
    const audit=await jsonFile(`${automatic}/capture-audit.json`);assert.equal(audit.passed,true);assert.equal(audit.checks.length,7);for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${automatic}/${item.file}`)),item.sha256);if(item.expectedBlack)assert.equal(item.black,item.samples);else assert.ok(item.bright/item.samples>=0.90);screenshotEvidence.push(item);}
    for(const [label,rate,min,max] of [['24-half-measured',0.5,0.2,0.85],['28-double-measured',2,1.15,2.6]]){const data=await jsonFile(`${video}/${label}-measurement.json`);assert.equal(data.requestedRate,rate);assert.ok(data.wallSeconds>1.6);assert.ok(data.nativeSeconds>0&&data.nativeSeconds<8);assert.ok(Math.abs(data.observedRatio-data.nativeSeconds/data.wallSeconds)<0.000001);assert.ok(data.observedRatio>min&&data.observedRatio<max);}
    const initial=await layoutFile(audio,'13-initial-twelve');assert.ok(initial.some(n=>n.id==='music-status'&&/^已暂停 · 12\./.test(n.text)));assert.equal(initial.filter(n=>n.id==='music-player-surface'&&n.visible==='true').length,1);assert.equal(initial.filter(n=>n.id==='music-mini-surface'&&n.visible==='true').length,0);
    assert.equal((await layoutFile(audio,'22-card-return')).filter(n=>n.id==='music-mini-surface'&&n.visible==='true').length,1);
    assert.ok((await layoutFile(video,'36-reopened-five')).some(n=>n.id==='video-speed'&&n.text==='1×'));
    assert.ok((await layoutFile(video,'46-source-draft')).some(n=>n.type==='TextArea'&&n.text==='Video_controls_source'));
    assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});
