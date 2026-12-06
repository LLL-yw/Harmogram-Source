import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.71.0',root='dist/runtime-tests';
const names=['voice-timestamps','voice-speed','recorder-demo','music-privacy','audio-timestamps','media-time-formats','native-tdlib'];
const counts=[16,20,20,14,15,15,12],directories=names.map(name=>`${root}/${name}-${version}-final`);
const [voice,speed,recorder,,,,native]=directories;
const baselinePath=`${root}/Harmogram-0.70.0-validation.json`,baseline=await jsonFile(baselinePath);
assert.equal(baseline.coreTests.passed,837);assert.equal(baseline.runtimeChecks.total,109);
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[],sampleFiles=[],voiceMeasurements=[];
await validateRelease({version,versionCode:72,coreCount:847,schemaSites:275,targets:['x86_64-demo','x86_64-tdlib','arm64'],
 runtime:directories.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===6?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Synthetic ordinary Opus/protected AAC voice body timestamp links: distinct action, native paused seek at twelve/five, unheard until explicit play, detached message listened readback, protected metadata/window/black pixels and source draft. Playback ownership and opened-during-read races core-tested. Voice speed, explicit non-microphone recorder sample, music privacy, audio/time formats and real local TDLib lifecycle regressions. No real account/network/upload, actual microphone permission/capture/encoding, native outgoing voice-link direction, browser dispatch or ARM64/physical-device execution.',
 extra:{nativeTdlibProbeTested:true,realAuthenticationTested:false,voiceCaptureNativeTested:false,microphonePermissionNativeTested:false,realVoiceUploadTested:false,voiceTimestampsNativeTested:true,outgoingVoiceTimestampNativeTested:false,playbackOwnershipRaceCoreTested:true,openedDuringReadRaceCoreTested:true,priorBaseline:{version:'0.70.0',path:baselinePath,sha256:sha256(await readFile(baselinePath)),nativeChecks:109,scope:'Separately bound historical baseline; not added to current package native count.'},pngCaptureEvidence,screenshotEvidence,packagedTdlib,sampleFiles,voiceMeasurements},
 verify:async()=>{
  for(const directory of directories)for(const capture of await pngEvidence(directory))pngCaptureEvidence.push({directory,...capture});
  for(const [directory,count] of [[voice,4],[speed,3],[recorder,5]]){const audit=await jsonFile(`${directory}/capture-audit.json`);assert.equal(audit.passed,true);assert.equal(audit.checks.length,count);for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);if(item.expectedBlack)assert.equal(item.black,item.samples);else assert.ok(item.bright/item.samples>=0.90);screenshotEvidence.push({directory,...item});}}
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  const original=await readFile('entry/src/main/resources/rawfile/media-demo/music-103.m4a'),item=await jsonFile(`${recorder}/sample-file-hash.json`),bytes=await readFile(`${recorder}/${item.file}`);assert.equal(item.sha256,sha256(bytes));assert.equal(item.originalSha256,sha256(original));assert.equal(item.sha256,item.originalSha256);assert.equal(item.bytes,bytes.length);sampleFiles.push({directory:recorder,...item});
  for(const [label,id,pattern] of [['11-twelve-paused','music-status',/^已暂停 · 12\.0/],['29-five-paused','music-status',/^已暂停 · 5\.0/]])assert.ok((await layoutFile(voice,label)).some(n=>n.id===id&&pattern.test(n.text)));
  for(const [label,rate,min,max] of [['14-opus-measured',1.5,1.05,1.9],['17-opus-double-measured',2,1.4,2.6],['33-aac-measured',2,1.4,2.6]]){const data=await jsonFile(`${speed}/${label}-measurement.json`);assert.equal(data.requestedRate,rate);assert.ok(data.wallSeconds>=5);assert.ok(data.afterSeconds>data.beforeSeconds);assert.ok(Math.abs(data.observedRatio-(data.afterSeconds-data.beforeSeconds)/data.wallSeconds)<0.000001);assert.ok(data.observedRatio>min&&data.observedRatio<max);voiceMeasurements.push(data);}
  const metadata=await readFile(`${recorder}/13-preview-os.log`,'utf8');assert.match(metadata,/assetid\s*: local-voice-preview-\d+-\d+/);assert.doesNotMatch(metadata,/recording:|\/outgoing\/|\/data\/storage\/|file:\/\//);
  assert.ok((await layoutFile(voice,'41-source-draft')).some(n=>n.type==='TextArea'&&n.text==='Voice_timestamp_source'));
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
