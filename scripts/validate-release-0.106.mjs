import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.106.0',root='dist/runtime-tests',names=['scheduled-queue','ordinary-receipt','topic-search','music-privacy','native-tdlib'],counts=[15,11,9,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final`),[queue,receipt,topic,,native]=dirs;
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
const labels=['scheduled-queue-known','scheduled-queue-unknown','scheduled-queue-empty','scheduled-queue-protected','scheduled-queue-released'];
await validateRelease({version,versionCode:107,coreCount:1318,schemaSites:349,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===4?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Independent read-only scheduled queue with fresh account checks before/after, fresh chat/protection, decreasing exact message ID order, bounded whole-vector validation (1000) and first100 display, known/unknown schedule description, no ordinary store/history/read/download/mutation. Synthetic group8 four states, protected group5 and separate empty queues; native refresh, source draft/history, protected black capture/release and unrelated draft. Account, lifecycle, invalid rows/order/hidden-tail/limits races core-tested only. Same-package ordinary receipt, topic search, AVSession and real TDLib local probes. No schedule create/edit/send-now/cancel or real account/server/physical/ARM runtime.',
 extra:{promotionDeferred:true,promotionDeferralReason:'Do not promote: synthetic queue IDs collide with ordinary group8 poll. Fixed and separately validated in 0.107; no 0.106 native queue run.',scheduledQueueImplemented:true,scheduledQueueReadOnly:true,scheduledSendingImplemented:false,scheduledMutationImplemented:false,nativeTdlibProbeTested:true,realAuthenticationTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  for(const[directory,count]of[[queue,5],[receipt,3],[topic,2]]){const audit=await jsonFile(`${directory}/capture-audit.json`);assert.equal(audit.passed,true);assert.equal(audit.checks.length,count);for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,item.file==='scheduled-queue-protected.png');assert.ok(item.expectedBlack?item.black===item.samples:item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);screenshotEvidence.push({directory,...item});}}
  assert.ok((await layoutFile(queue,'11-queue')).some(n=>n.id==='scheduled-count'&&n.text==='本次读取 4 条'));
  assert.ok((await layoutFile(queue,'13-unknown')).some(n=>n.id==='scheduled-state-416284672'&&n.text==='未知定时状态 · 等待刷新'));
  assert.ok((await layoutFile(queue,'22-empty')).some(n=>n.id==='scheduled-empty'&&n.text==='暂无定时消息'));
  assert.ok((await layoutFile(queue,'30-protected')).some(n=>n.id==='scheduled-text-419430400'&&n.text==='合成受保护定时内容'));
  for(const file of ['17-source-return','37-other-draft'])assert.ok((await layoutFile(queue,file)).some(n=>n.type==='TextArea'&&n.text===(file.startsWith('17')?'Queue_native_source':'Queue_native_other')));
  if(process.argv.includes('--reviewed')){const visual=await jsonFile(`${root}/scheduled-queue-0.106.0-visual-review.json`);assert.equal(visual.version,version);assert.equal(visual.method,'Actual view_image inspection in this conversation');assert.deepEqual(visual.files.map(v=>v.file).sort(),labels.map(v=>`${v}.png`).sort());for(const item of visual.files)assert.equal(sha256(await readFile(`${queue}/${item.file}`)),item.sha256);}
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
