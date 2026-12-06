import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.79.0',root='dist/runtime-tests',names=['voice-forward-receipts','forward-options','voice-timestamps','music-privacy','native-tdlib'],counts=[16,15,16,14,12],directories=names.map(n=>`${root}/${n}-${version}-final${n==='voice-forward-receipts'?'-run3':''}`),[voice,forward,time,,native]=directories;
const baselinePath=`${root}/Harmogram-0.78.0-validation.json`,baseline=await jsonFile(baselinePath);assert.equal(baseline.coreTests.passed,897);assert.equal(baseline.runtimeChecks.total,54);assert.equal(baseline.promotionDeferred,true);
const guard=await jsonFile(`${root}/promotion-deferred-0.78.0-check.json`);assert.equal(guard.rejected,true);assert.equal(guard.indexUnchanged,true);
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:80,coreCount:906,schemaSites:285,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:directories.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===4?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Synthetic original Opus actually played/listened, then default/single-copy/mixed-bulk forwards start recipient-unheard and outgoing native playback cannot fabricate receiver hearing. Same-file message queue preserves exact clicked source, distinct selection/next, current move and other-copy removal. Advanced text/video/bulk forwarding, voice timestamps/music privacy and real local TDLib regressions. Mixed privacy for same-file copies and shuffle identity core-tested only. No actual server recipient delivery, microphone capture, clipboard, OS-issued same-file next, real account/network or ARM64/physical-device run.',
 extra:{nativeTdlibProbeTested:true,realAuthenticationTested:false,syntheticVoiceForwardReceiptNativeTested:true,sameFileMessageQueueNativeTested:true,sameFileMixedPrivacyNativeTested:false,realRecipientVoiceReceiptTested:false,voiceCaptureNativeTested:false,microphoneRecordingSaveNativePassed:false,clipboardAccessed:false,priorScopedBaseline:{version:'0.78.0',path:baselinePath,sha256:sha256(await readFile(baselinePath)),nativeChecks:54,promotionDeferred:true,scope:'Bound separately, not added to package count. Never promoted due synthetic voice-receipt issue now fixed.'},pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of directories)for(const capture of await pngEvidence(directory))pngCaptureEvidence.push({directory,...capture});
  for(const[directory,count]of[[voice,3],[forward,3],[time,4]]){const a=await jsonFile(`${directory}/capture-audit.json`);assert.equal(a.passed,true);assert.equal(a.checks.length,count);for(const item of a.checks){assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);if(item.expectedBlack)assert.equal(item.black,item.samples);else assert.ok(item.bright/item.samples>=0.90);screenshotEvidence.push({directory,...item});}}
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  for(const label of ['40-new-voices','47-copy-unheard','68-bulk-voice'])assert.ok((await layoutFile(voice,label)).some(n=>n.id==='voice-listened-201'&&n.text==='接收方未收听'));
  assert.ok((await layoutFile(voice,'45b-exact-copy-selected')).some(n=>n.id==='music-track-201-4-1050673152'&&/^♫ /.test(n.text)));
  assert.ok((await layoutFile(voice,'45p-current-remains')).some(n=>n.id==='music-track-201'&&/^♫ /.test(n.text)));
  assert.ok((await layoutFile(voice,'74-unrelated-draft')).some(n=>n.type==='TextArea'&&n.text==='Voice_forward_unrelated'));
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
