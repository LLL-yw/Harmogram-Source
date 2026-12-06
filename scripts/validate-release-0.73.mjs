import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.73.0',root='dist/runtime-tests',names=['topic-manager','media-progress-links','native-tdlib'],counts=[17,12,12],directories=names.map(n=>`${root}/${n}-${version}-final`),[topic,links,native]=directories;
const priorPath=`${root}/Harmogram-0.72.0-validation.json`,prior=await jsonFile(priorPath);assert.equal(prior.coreTests.passed,858);assert.equal(prior.runtimeChecks.total,69);
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:74,coreCount:860,schemaSites:280,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:directories.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===2?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Synthetic forum owner create/rename/close/reopen, explicit confirm/cancel, directory readback, closed/read-only and reopened/writable transition, new topic message and two drafts; unrelated/related update races deterministically core-tested. Progress link preview/roundtrip/privacy and real local TDLib lifecycle regressions. No live Telegram management/concurrency, actual clipboard write, microphone capture, real account/network or physical device/ARM64 runtime.',
 extra:{nativeTdlibProbeTested:true,realAuthenticationTested:false,forumUpdateIsolationCoreTested:true,realForumConcurrencyTested:false,mediaProgressClipboardWriteNativeTested:false,voiceCaptureNativeTested:false,microphonePermissionNativeTested:false,priorBaseline:{version:'0.72.0',path:priorPath,sha256:sha256(await readFile(priorPath)),nativeChecks:69,scope:'Separately bound historical checks, not added to package count.'},pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of directories)for(const capture of await pngEvidence(directory))pngCaptureEvidence.push({directory,...capture});
  for(const[directory,count]of[[topic,2],[links,3]]){const a=await jsonFile(`${directory}/capture-audit.json`);assert.equal(a.passed,true);assert.equal(a.checks.length,count);for(const item of a.checks){assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);if(item.expectedBlack)assert.equal(item.black,item.samples);else assert.ok(item.bright/item.samples>=0.90);screenshotEvidence.push({directory,...item});}}
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  for(const[label,text]of[['35-close-done','当前已关闭'],['44-reopen-done','当前开放']])assert.ok((await layoutFile(topic,label)).some(n=>n.id==='topic-manager-status'&&n.text===text));
  assert.ok((await layoutFile(topic,'58-source-draft')).some(n=>n.type==='TextArea'&&n.text==='Topic_management_source'));
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
