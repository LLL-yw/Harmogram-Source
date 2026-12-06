import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.123.0',root='dist/runtime-tests',names=['scheduled-storage','scheduled-kind','music-privacy','native-tdlib'],counts=[21,18,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final`),[storage,kind,,native]=dirs;
const labels=[['scheduled-storage-written','scheduled-storage-restored','scheduled-storage-cleared','scheduled-storage-poll-isolated','scheduled-storage-folder-isolated'],['kind-date','kind-intersection-empty','kind-online','kind-video','kind-unknown','kind-after-cancel','kind-hidden-protected','kind-public-protected','kind-child-public','kind-released']],black=['kind-hidden-protected.png','kind-public-protected.png'];
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:124,coreCount:1586,schemaSites:397,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===3?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Independent scheduled-text submission journal and native ASSET diagnostic only: one unresolved operation per mode/account, exact target and 16-byte CSPRNG token/time, no text or selected date. Hashed diagnostic/submission alias domains, SECRET and first-unlocked accessibility, strict UTF-8/1023 bytes, only OS item-not-found is absence. Exact reserve/clear readback, stale-target/token and failed-write recovery; injected adapter faults are core simulations. Two actual normal force-stop/start cycles and three distinct application PIDs; exact target/token/time restored without reinstall or rewrite and cleared state survives another restart. Existing poll and folder diagnostic markers survive scheduled operations and baseline presence is restored. Production namespaces untouched. Same-HAP scheduled state/query/mixed-source/draft regression, AVSession and real local TDLib probes. No scheduled creation actor/UI/RPC, real account/server/delivery, sudden-power-loss, multiprocess lock, native OS lock fault, microphone/clipboard or physical/ARM runtime proof.',
 extra:{promotionDeferred:!process.argv.includes('--reviewed'),promotionDeferralReason:process.argv.includes('--reviewed')?'':'Actual same-package captures require visual inspection and SHA review proof.',scheduledSubmissionJournalImplemented:true,nativeScheduledSubmissionStorageTested:true,scheduledMessageCreationImplemented:false,productionScheduledCreationIntegrated:false,normalProcessRestartPersistenceTested:true,powerLossPersistenceTested:false,multiprocessStorageLockTested:false,nativeStorageLockFaultTested:false,nativeTdlibProbeTested:true,realAuthenticationTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  for(let i=0;i<labels.length;i++){
   const audit=await jsonFile(`${dirs[i]}/capture-audit.json`);assert.equal(audit.passed,true);assert.deepEqual(audit.checks.map(v=>v.file).sort(),labels[i].map(v=>`${v}.png`).sort());
   for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,black.includes(item.file));assert.ok(item.expectedBlack?item.black===item.samples:item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${dirs[i]}/${item.file}`)),item.sha256);screenshotEvidence.push({directory:dirs[i],...item});}
  }
  const proof=await jsonFile(`${storage}/process-restarts.json`);
  assert.equal(proof.pids.length,3);assert.equal(new Set(proof.pids).size,3);assert.ok(proof.pids.every(v=>Number.isInteger(v)&&v>0));
  for(const key of ['normalProcessRestartOnly','pollDiagnosticPreservedAcrossScheduledOperations','folderDiagnosticPreservedAcrossScheduledOperations','restoredExactMarker'])assert.equal(proof[key],true);
  for(const key of ['reinstalledBetweenRestarts','productionScheduledCreationIntegrated','diagnosticWritesProductionNamespace'])assert.equal(proof[key],false);
  assert.match(proof.markerWritten,/^-1000123\/[a-f0-9]{32}\/[1-9]\d+$/);
  for(const[index,label]of ['10-before','13-restored','19-cleared'].entries())assert.equal(Number((await readFile(`${storage}/${label}-pid.log`,'utf8')).replace(/^\uFEFF/,'').trim()),proof.pids[index]);
  for(const label of ['08-written','14-restored']){const n=await layoutFile(storage,label);assert.ok(n.some(v=>v.id==='scheduled-storage-status'&&v.text==='已读取：合成定时文字未确认标记'));assert.ok(n.some(v=>v.id==='scheduled-storage-marker'&&v.text===proof.markerWritten));}
  for(const label of ['16-cleared','20-empty-restored'])assert.ok((await layoutFile(storage,label)).some(v=>v.id==='scheduled-storage-status'&&v.text==='已读取：无合成定时文字标记'));
  for(const label of ['03-open','12-new-process','18-last-process'])assert.equal((await layoutFile(storage,label)).filter(v=>['scheduled-storage-write','scheduled-storage-clear'].includes(v.id)&&v.enabled==='false').length,2);
  assert.ok((await layoutFile(storage,'03-open')).some(v=>v.id==='scheduled-storage-scope'&&v.text.includes('不创建定时消息')&&v.text.includes('尚未接入定时文字创建流程')));
  for(const [name,yes,no]of [['poll','合成未确认标记','无合成标记'],['folder','合成文件夹未确认标记','无合成文件夹标记']]){
   assert.ok((await layoutFile(storage,`21-${name}-preserved`)).some(v=>v.id===`${name}-storage-status`&&v.text===`已读取：${yes}`));
   assert.ok((await layoutFile(storage,`21-${name}-baseline-restored`)).some(v=>v.id===`${name}-storage-status`&&v.text===`已读取：${proof[`${name}DiagnosticInitiallyAbsent`]?no:yes}`));
  }
  for(const label of ['47-hidden','51-public','53-child-return'])assert.ok((await layoutFile(kind,label)).some(v=>v.id==='screen-privacy-automatic'));
  assert.equal((await layoutFile(kind,'47-hidden')).some(v=>/^scheduled-text-/.test(v.id)),false);
  assert.equal((await layoutFile(kind,'52-child')).some(v=>v.id==='screen-privacy-automatic'),false);
  assert.ok((await layoutFile(kind,'64-reopened')).some(v=>v.id==='scheduled-kind-all'&&v.text==='全部 ✓'));
  assert.ok((await layoutFile(kind,'40-source')).some(v=>v.type==='TextArea'&&v.text==='Kind_native_source'));
  assert.ok((await layoutFile(kind,'59-other')).some(v=>v.type==='TextArea'&&v.text==='Kind_native_other'));
  if(process.argv.includes('--reviewed')){
   const review=await jsonFile(`${root}/scheduled-storage-${version}-visual-review.json`);assert.equal(review.version,version);assert.equal(review.method,'Actual view_image inspection in this conversation');assert.deepEqual(review.files.map(v=>v.file).sort(),labels.flat().map(v=>`${v}.png`).sort());
   for(const item of review.files){const i=labels.findIndex(group=>group.includes(item.file.replace(/\.png$/,'')));assert.equal(sha256(await readFile(`${dirs[i]}/${item.file}`)),item.sha256);}
  }
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(native,'19-final-result')).some(v=>v.id==='native-probe-commit'&&v.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
