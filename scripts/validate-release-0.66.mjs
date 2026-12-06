import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
import { pngEvidence } from './png-evidence.mjs';
const version='0.66.0',root='dist/runtime-tests',voice=`${root}/voice-${version}-final-run2`,native=`${root}/native-tdlib-${version}-final-run2`;
const basePath=`${root}/Harmogram-0.65.0-validation.json`,base=await jsonFile(basePath);
assert.equal(base.version,'0.65.0');assert.equal(base.coreTests.passed,794);assert.equal(base.coreTests.failed,0);assert.equal(base.runtimeChecks.total,103);assert.equal(base.realTelegramAccountTested,false);
const baseEvidence={version:base.version,path:basePath,sha256:sha256(await readFile(basePath)),nativeChecks:103,scope:'Prior full functional baseline, counted separately; no inherited ARM64 or real account execution.'};
const packagedTdlib=[],pngCaptureEvidence=[],screenshotEvidence=[],voiceFiles=[];
await validateRelease({version,versionCode:67,coreCount:796,schemaSites:273,targets:['x86_64-demo','x86_64-tdlib','arm64'],
  runtime:[{key:'opusAndProtectedAacVoice',directory:voice,count:18,artifactTargets:['x86_64-demo','arm64']},{key:'nativeTdlibRegression',directory:native,count:12,artifactTargets:['x86_64-tdlib','arm64']}],
  scope:'Voice-format and sender-direction follow-up to separately validated 0.65.0 full functional baseline. Synthetic mono 48kHz Ogg/Opus and protected AAC voice notes, actual native AVPlayer playback/pause, owned AVSession/service metadata readback, synthetic listened updates, protected mini retention/stop release, two sandbox hashes and four screenshot pixel audits. Real local TDLib lifecycle separately tested. No human speech, all-codec/all-profile guarantee, real Telegram account/network, physical-device/ARM64, recording/send or lockscreen run.',
  extra:{nativeTdlibProbeTested:true,realAuthenticationTested:false,priorFullFunctionalBaseline:baseEvidence,outgoingVoiceGuardCoreTested:true,outgoingVoiceNativeTested:false,voiceCodecNativeTested:['Opus mono 48kHz in Ogg','AAC LC in M4A'],packagedTdlib,pngCaptureEvidence,screenshotEvidence,voiceFiles},
  verify:async()=>{
    for(const directory of [voice,native])for(const capture of await pngEvidence(directory))pngCaptureEvidence.push({directory,...capture});
    for(const target of ['x86_64-tdlib','arm64']){const manifest=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(manifest.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);packagedTdlib.push({target,...manifest.tdlibAudit});}
    const audit=await jsonFile(`${voice}/capture-audit.json`);assert.equal(audit.passed,true);assert.equal(audit.checks.length,4);for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${voice}/${item.file}`)),item.sha256);if(item.expectedBlack)assert.equal(item.black,item.samples);else assert.ok(item.bright/item.samples>=0.90);screenshotEvidence.push(item);}
    const files=await jsonFile(`${voice}/voice-file-hashes.json`),fixture=await jsonFile('dist/voice-opus-fixture-0.66.0.json');assert.equal(files.length,2);
    for(const [index,id,name,codec] of [[0,201,'voice-201.ogg','Opus in Ogg'],[1,202,'music-104.m4a','AAC LC in M4A']]){const item=files[index],bytes=await readFile(`${voice}/${item.file}`),original=await readFile(`entry/src/main/resources/rawfile/media-demo/${name}`);assert.equal(item.id,id);assert.equal(item.codec,codec);assert.equal(item.sha256,sha256(bytes));assert.equal(item.originalSha256,sha256(original));assert.equal(item.sha256,item.originalSha256);assert.equal(item.bytes,bytes.length);if(id===201){assert.equal(bytes.subarray(0,4).toString(),'OggS');assert.ok(bytes.subarray(0,80).includes(Buffer.from('OpusHead')));assert.equal(item.sha256,fixture.sha256);assert.equal(item.bytes,fixture.bytes);}else assert.equal(bytes.subarray(4,8).toString(),'ftyp');voiceFiles.push(item);}
    assert.ok((await layoutFile(voice,'17-paused')).some(n=>n.id==='music-artist'&&n.text==='45 秒语音'));
    assert.ok((await layoutFile(voice,'13-playing')).some(n=>n.id==='music-status'&&/^播放中 · [1-9]/.test(n.text)));
    assert.ok((await layoutFile(voice,'23-listened')).some(n=>n.id==='voice-listened-201'&&n.text==='已收听'));
    assert.ok((await layoutFile(voice,'35-protected-title')).some(n=>n.id==='music-system-title'&&n.text==='受保护的音频'));
    assert.match(await readFile(`${voice}/36-private-os.log`,'utf8'),/assetid\s*: harmogram-private-audio/);
    assert.doesNotMatch(await readFile(`${voice}/36-private-os.log`,'utf8'),/assetid\s*: 202|title\s*: 语音消息/);
    assert.ok((await layoutFile(voice,'46-unprotected')).some(n=>n.id==='settings-screen-privacy-status'&&n.text==='窗口保护未开启'));
    assert.ok((await layoutFile(voice,'50-source-draft')).some(n=>n.type==='TextArea'&&n.text==='Voice_source_draft'));
    assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});
