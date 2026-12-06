import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.78.0',root='dist/runtime-tests',names=['forward-options','topic-reads','music-privacy','native-tdlib'],counts=[15,13,14,12],directories=names.map(n=>`${root}/${n}-${version}-final${n==='forward-options'?'-run2':''}`),[forward,,,native]=directories;
const priorPath=`${root}/Harmogram-0.77.0-validation.json`,prior=await jsonFile(priorPath);assert.equal(prior.coreTests.passed,883);assert.equal(prior.runtimeChecks.total,67);
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:79,coreCount:897,schemaSites:285,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:directories.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===3?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Separately scoped text/video/bulk forward-options baseline, NOT promoted: default attribution, hidden author, cloned media caption removal, original/plain text/draft preservation, protected-source omission; topic read/music privacy and real local TDLib regressions. Later discovered synthetic voice forwards inherit source listened state; fixed and awaiting native verification in 0.79. No passing voice-copy receipt claim, clipboard write, microphone, real server delivery or physical-device/ARM64 run.',
 extra:{nativeTdlibProbeTested:true,realAuthenticationTested:false,promotionDeferred:true,promotionDeferredForSyntheticVoiceReceipt:true,voiceForwardRecipientReceiptNativeTested:false,clipboardAccessed:false,voiceCaptureNativeTested:false,priorBaseline:{version:'0.77.0',path:priorPath,sha256:sha256(await readFile(priorPath)),nativeChecks:67,scope:'Historical baseline, not added to package count.'},pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of directories)for(const capture of await pngEvidence(directory))pngCaptureEvidence.push({directory,...capture});
  const audit=await jsonFile(`${forward}/capture-audit.json`);assert.equal(audit.passed,true);assert.equal(audit.checks.length,3);for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${forward}/${item.file}`)),item.sha256);assert.equal(item.expectedBlack,false);assert.ok(item.bright/item.samples>=0.90);screenshotEvidence.push({directory:forward,...item});}
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(forward,'10-copy-summary')).some(n=>n.id==='forward-options-summary'&&n.text.includes('文字消息保留正文')));
  assert.ok((await layoutFile(forward,'47-final-draft')).some(n=>n.type==='TextArea'&&n.text==='Forward_options_source'));
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
