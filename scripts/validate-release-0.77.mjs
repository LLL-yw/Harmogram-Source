import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.77.0',root='dist/runtime-tests',names=['topic-reads','topic-search','topic-manager','topic-attachments','native-tdlib'],counts=[13,9,17,16,12],directories=names.map(n=>`${root}/${n}-${version}-final`),[reads,,,,native]=directories;
const priorPath=`${root}/Harmogram-0.76.0-validation.json`,prior=await jsonFile(priorPath);assert.equal(prior.coreTests.passed,868);assert.equal(prior.runtimeChecks.total,74);
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:78,coreCount:883,schemaSites:285,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:directories.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===4?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Synthetic explicit single-topic mark-read confirmation: preview/cancel do not write, fresh range preflight, source-specific viewMessages, TDLib count readback, consumed confirmation/already-read no-op, automatic directory badge refresh, initially-read second topic and three drafts. Topic search/management/attachments and real local TDLib regressions. Background/authority/range/close races core-tested. No real server read synchronization, two simultaneously unread topics, automatic visible-topic reads, microphone capture, real account/network or ARM64/physical-device run.',
 extra:{nativeTdlibProbeTested:true,realAuthenticationTested:false,explicitForumTopicReadNativeTested:true,automaticForumTopicReadImplemented:false,twoUnreadTopicsNativeTested:false,realServerReadSynchronizationTested:false,voiceCaptureNativeTested:false,microphoneRecordingSaveNativePassed:false,priorBaseline:{version:'0.76.0',path:priorPath,sha256:sha256(await readFile(priorPath)),nativeChecks:74,scope:'Historical baseline bound separately, not added to package count. Its prior failed capture remains failed.'},pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of directories)for(const capture of await pngEvidence(directory))pngCaptureEvidence.push({directory,...capture});
  const audit=await jsonFile(`${reads}/capture-audit.json`);assert.equal(audit.passed,true);assert.equal(audit.checks.length,3);for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${reads}/${item.file}`)),item.sha256);assert.equal(item.expectedBlack,false);assert.ok(item.bright/item.samples>=0.90);screenshotEvidence.push({directory:reads,...item});}
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  for(const[label,count]of[['16-confirmation',3],['20-still-unread',3],['22-confirmed',0],['24-already-read',0],['40-read-persists',0]])assert.ok((await layoutFile(reads,label)).some(n=>n.id==='topic-read-count'&&n.text===`未读消息：${count}`));
  assert.ok(!(await layoutFile(reads,'28-directory-refreshed')).some(n=>n.id==='topics-unread-7'));
  assert.ok((await layoutFile(reads,'38-topic-draft')).some(n=>n.id==='forum-send-input'&&n.text==='Topic_read_topic'));
  assert.ok((await layoutFile(reads,'46-main-draft')).some(n=>n.type==='TextArea'&&n.text==='Topic_read_main'));
  assert.ok((await layoutFile(reads,'50-source-draft')).some(n=>n.type==='TextArea'&&n.text==='Topic_read_source'));
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
