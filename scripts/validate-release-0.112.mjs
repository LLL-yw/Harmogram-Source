import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.112.0',root='dist/runtime-tests',names=['folder-storage','poll-storage','folder-rename','music-privacy','native-tdlib'],counts=[17,14,20,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final`),[folder,poll,rename,,native]=dirs;
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
const labels=['folder-storage-written','folder-storage-restored','folder-storage-cleared','folder-storage-poll-isolated'];
await validateRelease({version,versionCode:113,coreCount:1394,schemaSites:366,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===4?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Independent minimal folder-creation submission journal and native ASSET diagnostic only. One unresolved create per mode/account, CSPRNG token, hashed diagnostic/submission aliases, SECRET and 1023-byte budget, exact reserve/clear readback, stale-token/owner/corruption/lost-response/concurrency failure core tests. Two actual app force-stop/start cycles and three PIDs prove normal-process marker/clear persistence; poll diagnostic marker remains present during folder writes/clear and baseline presence is restored. Existing production poll namespaces untouched. Same-package poll storage, folder rename, AVSession and real TDLib local regressions. Folder creation UI/RPC is not implemented or integrated; locked/corrupt/capacity faults are simulated core cases, not native OS locking. No power-loss, multiprocess-lock, real account/server, microphone/clipboard or physical/ARM runtime proof.',
 extra:{promotionDeferred:!process.argv.includes('--reviewed'),promotionDeferralReason:process.argv.includes('--reviewed')?'':'Actual four new folder storage captures require inspection.',folderSubmissionJournalImplemented:true,nativeFolderSubmissionStorageTested:true,productionFolderCreationIntegrated:false,folderCreationImplemented:false,normalProcessRestartPersistenceTested:true,powerLossPersistenceTested:false,multiprocessStorageLockTested:false,nativeStorageLockFaultTested:false,nativeTdlibProbeTested:true,realAuthenticationTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  for(const[directory,count]of[[folder,4],[poll,3],[rename,6]]){const audit=await jsonFile(`${directory}/capture-audit.json`);assert.equal(audit.passed,true);assert.equal(audit.checks.length,count);for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,false);assert.ok(item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);screenshotEvidence.push({directory,...item});}}
  for(const[directory,integrated]of[[folder,false],[poll,true]]){
   const proof=await jsonFile(`${directory}/process-restarts.json`);assert.equal(proof.pids.length,3);assert.equal(new Set(proof.pids).size,3);assert.ok(proof.pids.every(value=>Number.isInteger(value)&&value>0));assert.equal(proof.normalProcessRestartOnly,true);assert.equal(proof.reinstalledBetweenRestarts,false);assert.equal(proof.diagnosticWritesProductionNamespace,false);
   assert.equal(directory===folder?proof.productionFolderCreationIntegrated:proof.productionPollCreationIntegrated,integrated);
   for(const[index,label]of ['10-before','13-restored','19-cleared'].entries())assert.equal(Number((await readFile(`${directory}/${label}-pid.log`,'utf8')).replace(/^\uFEFF/,'').trim()),proof.pids[index]);
  }
  for(const[label,text]of [['08-written','已读取：合成文件夹未确认标记'],['14-restored','已读取：合成文件夹未确认标记'],['16-cleared','已读取：无合成文件夹标记'],['20-empty-restored','已读取：无合成文件夹标记']])assert.ok((await layoutFile(folder,label)).some(n=>n.id==='folder-storage-status'&&n.text===text));
  assert.ok((await layoutFile(folder,'03-open')).some(n=>n.id==='folder-storage-scope'&&n.text.includes('尚未接入文件夹创建流程')));
  assert.ok((await layoutFile(folder,'21-poll-preserved')).some(n=>n.id==='poll-storage-status'&&n.text==='已读取：合成未确认标记'));
  const proof=await jsonFile(`${folder}/process-restarts.json`);assert.equal(proof.pollDiagnosticPreservedAcrossFolderOperations,true);
  assert.ok((await layoutFile(folder,'21-poll-baseline-restored')).some(n=>n.id==='poll-storage-status'&&n.text===(proof.pollDiagnosticInitiallyAbsent?'已读取：无合成标记':'已读取：合成未确认标记')));
  assert.ok((await layoutFile(rename,'32-accepted')).some(n=>n.id==='folder-rename-accepted'&&n.text==='名称已更新，完整规则已回读一致'));
  if(process.argv.includes('--reviewed')){
   const visual=await jsonFile(`${root}/folder-storage-0.112.0-visual-review.json`);assert.equal(visual.version,version);assert.equal(visual.method,'Actual view_image inspection in this conversation');assert.deepEqual(visual.files.map(v=>v.file).sort(),labels.map(v=>`${v}.png`).sort());for(const item of visual.files)assert.equal(sha256(await readFile(`${folder}/${item.file}`)),item.sha256);
   const regression=await jsonFile(`${root}/folder-storage-0.112.0-regression-visual-review.json`);assert.equal(regression.version,version);assert.equal(regression.method,'Actual view_image inspection in this conversation');
   assert.deepEqual(regression.files.map(v=>v.file).sort(),['poll-storage-written','poll-storage-restored','poll-storage-cleared','folder-rename-invalid','folder-rename-review','folder-rename-accepted','folder-rename-members','folder-rename-own-metadata','folder-rename-released'].map(v=>`${v}.png`).sort());
   for(const item of regression.files)assert.equal(sha256(await readFile(`${item.file.startsWith('poll-')?poll:rename}/${item.file}`)),item.sha256);
  }
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
