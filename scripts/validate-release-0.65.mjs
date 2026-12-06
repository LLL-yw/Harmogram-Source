import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
import { pngEvidence } from './png-evidence.mjs';
const version='0.65.0',root='dist/runtime-tests';
const voice=`${root}/voice-${version}-final-run2`,music=`${root}/music-privacy-${version}-final`,topic=`${root}/topic-search-${version}-final`,senders=`${root}/search-senders-${version}-final`,media=`${root}/topic-attachments-${version}-final`,automatic=`${root}/automatic-privacy-${version}-final`,forum=`${root}/forum-reader-${version}-final`,native=`${root}/native-tdlib-${version}-final`;
const packagedTdlib=[],pngCaptureEvidence=[],screenshotEvidence=[],voiceFiles=[];
await validateRelease({version,versionCode:66,coreCount:794,schemaSites:273,targets:['x86_64-demo','x86_64-tdlib','arm64'],
  runtime:[{key:'voicePlaybackAndAutomaticPrivacy',directory:voice,count:17,artifactTargets:['x86_64-demo','arm64']},{key:'systemMusicPrivacyRegression',directory:music,count:14,artifactTargets:['x86_64-demo','arm64']},{key:'fixedTopicSearchRegression',directory:topic,count:9,artifactTargets:['x86_64-demo','arm64']},{key:'senderSearchRegression',directory:senders,count:15,artifactTargets:['x86_64-demo','arm64']},{key:'topicAttachmentsRegression',directory:media,count:16,artifactTargets:['x86_64-demo','arm64']},{key:'automaticPrivacyRegression',directory:automatic,count:10,artifactTargets:['x86_64-demo','arm64']},{key:'readonlyTopicLinksRegression',directory:forum,count:10,artifactTargets:['x86_64-demo','arm64']},{key:'nativeTdlibRegression',directory:native,count:12,artifactTargets:['x86_64-tdlib','arm64']}],
  scope:'Synthetic normal/protected voice notes using original quiet AAC tones, synthetic waveform metadata, actual native AVPlayer playback/pause and owned AVSession metadata/service readback, server-driven synthetic content-open updates, source protection held by mini player and released on stop, two sandbox byte/hash matches. Music, topic/sender search, topic media/JPEG/H264/picker, automatic window and readonly link regressions. Real local TDLib lifecycle independently tested. No human speech, Opus/OGG/other-format voice playback, real Telegram account/network, recording/send, physical-device/ARM64 or lockscreen run.',
  extra:{nativeTdlibProbeTested:true,realAuthenticationTested:false,syntheticVoiceNativeTested:true,automaticProtectedVoiceNativeTested:true,voiceCodecNativeTested:['AAC LC in M4A'],voiceRecordingImplemented:false,voiceTranscriptionImplemented:false,voiceCacheCoreTested:true,packagedTdlib,pngCaptureEvidence,screenshotEvidence,voiceFiles},
  verify:async()=>{
    for(const directory of [voice,music,topic,senders,media,automatic,forum,native])for(const capture of await pngEvidence(directory))pngCaptureEvidence.push({directory,...capture});
    for(const target of ['x86_64-tdlib','arm64']){const manifest=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(manifest.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);packagedTdlib.push({target,...manifest.tdlibAudit});}
    for(const [directory,count] of [[automatic,7],[voice,4]]){const audit=await jsonFile(`${directory}/capture-audit.json`);assert.equal(audit.passed,true);assert.equal(audit.checks.length,count);for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);if(item.expectedBlack)assert.equal(item.black,item.samples);else assert.ok(item.bright/item.samples>=0.90);screenshotEvidence.push({directory,...item});}}
    const files=await jsonFile(`${voice}/voice-file-hashes.json`);assert.equal(files.length,2);for(const [index,id] of [[0,201],[1,202]]){const item=files[index],bytes=await readFile(`${voice}/${item.file}`),original=await readFile(`entry/src/main/resources/rawfile/media-demo/music-${id===201?103:104}.m4a`);assert.equal(item.id,id);assert.equal(item.sha256,sha256(bytes));assert.equal(item.originalSha256,sha256(original));assert.equal(item.sha256,item.originalSha256);assert.equal(item.bytes,bytes.length);voiceFiles.push(item);}
    assert.ok((await layoutFile(voice,'11-ready')).some(n=>n.id==='voice-listened-201'&&n.text==='未收听'));
    assert.ok((await layoutFile(voice,'23-listened')).some(n=>n.id==='voice-listened-201'&&n.text==='已收听'));
    assert.ok((await layoutFile(voice,'35-protected-title')).some(n=>n.id==='music-system-title'&&n.text==='受保护的音频'));
    assert.match(await readFile(`${voice}/36-private-os.log`,'utf8'),/assetid\s*: harmogram-private-audio/);
    assert.doesNotMatch(await readFile(`${voice}/36-private-os.log`,'utf8'),/assetid\s*: 202|title\s*: 语音消息/);
    assert.ok((await layoutFile(voice,'46-unprotected')).some(n=>n.id==='settings-screen-privacy-status'&&n.text==='窗口保护未开启'));
    assert.ok((await layoutFile(voice,'50-source-draft')).some(n=>n.type==='TextArea'&&n.text==='Voice_source_draft'));
    assert.ok((await layoutFile(topic,'30-focused')).some(n=>n.id==='forum-focused'&&n.visible==='true'));
    assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});
