import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';

const version='0.131.0',root='dist/runtime-tests';
const groups=[
 ['folder-sticky',14,['sticky-type-initial','sticky-type-scrolled','sticky-type-review','sticky-state-initial','sticky-state-review','sticky-state-protected-return','sticky-type-error','sticky-state-error','sticky-main']],
 ['folder-type',18,['folder-type-editor','folder-type-review','folder-type-accepted','folder-type-work-protected','folder-type-shared','folder-type-empty-editor','folder-type-channel-members','folder-type-own-metadata','folder-type-protected-return','folder-type-contacts','folder-type-noncontacts','folder-type-bots-empty','folder-type-groups','folder-type-main']],
 ['folder-state',19,['folder-state-editor','folder-state-review','folder-state-accepted','folder-state-fixed-members','folder-state-shared','folder-state-protected','folder-state-own-metadata','folder-state-protected-return','folder-state-filtered','folder-state-main']],
 ['folder-fixed-order',15,['fixed-order-editor','fixed-order-review','fixed-order-abandoned','fixed-order-accepted','fixed-order-full','fixed-order-reopened','fixed-order-members','fixed-order-main']],
 ['topic-manager',17,['managed-topic-closed','managed-topic-reopened']],
 ['topic-sending',15,['topic-text-submitted','topic-closed-read-only']],
 ['video-controls',13,['video-controls-double-paused']],
 ['music-privacy',14,['music-public-metadata','music-restored-metadata']],
 ['native-tdlib',12,['native-tdlib-first-probe','native-tdlib-after-demo']]
];
const black=['sticky-state-protected-return','folder-type-work-protected','folder-type-channel-members','folder-type-protected-return','folder-state-protected','folder-state-protected-return'].map(s=>`${s}.png`);
const directory=name=>`${root}/${name}-${version}-final`;
const sourceFile=`${root}/source-${version}-build.json`,source=await jsonFile(sourceFile),sourceCi=await jsonFile(`${root}/source-${version}-ci.json`);
const sourceCommit='3253b2a2c7d49b2cbcf708138d5f29161647eb22';
const screenshotEvidence=[],pngCaptureEvidence=[],packagedTdlib=[],artifactSources=[];
await validateRelease({version,versionCode:132,coreCount:1730,schemaSites:426,targets:['x86_64-demo','x86_64-tdlib','arm64'],
 runtime:groups.map(([name,count])=>({key:name,directory:directory(name),count,artifactTargets:name==='native-tdlib'?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Same-version offline acceptance of sticky type/state folder actions, exact saved configurations and loaded membership, pin order and isolated drafts; forum create/rename/close/reopen, per-topic sends/history and closed read-only fallback; actual local H264 rate/seek playback, AAC/AVSession metadata privacy, and real local TDLib callbacks/close. Three SDK/HAP/ELF builds bind to the same clean source commit and tracked-file snapshot. Concurrent-update injection is core-only; all Telegram business is synthetic. Unsigned; no real account/server/ARM runtime/physical device/6.1/tablet/microphone/clipboard proof.',
 extra:{promotionDeferred:!process.argv.includes('--reviewed'),sourceCommit,sourceTree:source.tree,sourceWorktreeSha256:source.worktreeSha256,sourceSnapshotSha256:sha256(await readFile(sourceFile)),sourceCi:{headSha:sourceCi.headSha,conclusion:sourceCi.conclusion,url:sourceCi.url},artifactSources,sourceExportContractChecks:3,
  stickyFolderTypeActionsImplemented:true,stickyFolderStateActionsImplemented:true,topicComposerUpdateScopeFixed:true,fixedFolderNewTargetChooserImplemented:false,nativeTdlibProbeTested:true,realAuthenticationTested:false,serverSynchronizationTested:false,nativeTabletLayoutTested:false,nativeFontScalingTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,screenshotEvidence,pngCaptureEvidence,packagedTdlib},
 verify:async()=>{
  assert.equal(source.version,version);assert.equal(source.revision,sourceCommit);assert.equal(source.files.length,859);assert.equal(new Set(source.files.map(v=>v.file)).size,859);
  assert.equal(source.worktreeSha256,sha256(Buffer.from(JSON.stringify(source.files))));
  assert.equal(sourceCi.headSha,sourceCommit);assert.equal(sourceCi.conclusion,'success');assert.equal(sourceCi.status,'completed');
  const exports=await jsonFile(`${root}/github-export-0.131-checks.json`);assert.equal(exports.passed,true);assert.equal(exports.total,3);assert.equal(exports.syntheticFixture,true);assert.equal(exports.realHapValidation,false);assert.ok(exports.checks.every(item=>item.passed));
  for(const target of ['x86_64-demo','x86_64-tdlib','arm64']){
   const file=`dist/Harmogram-${version}-${target}-unsigned.manifest.json`,manifest=await jsonFile(file);
   assert.equal(manifest.sourceCommit,sourceCommit);assert.equal(manifest.sourceTree,source.tree);assert.equal(manifest.sourceWorktreeSha256,source.worktreeSha256);assert.equal(manifest.sourceSnapshot,sourceFile);
   artifactSources.push({target,sourceCommit,sourceTree:source.tree,sourceWorktreeSha256:source.worktreeSha256,manifestSha256:sha256(await readFile(file)),artifactSha256:manifest.sha256});
   if(target!=='x86_64-demo'){assert.equal(manifest.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);packagedTdlib.push({target,...manifest.tdlibAudit});}
  }
  for(const[name,,labels]of groups){
   const dir=directory(name),audit=await jsonFile(`${dir}/capture-audit.json`),files=labels.map(v=>`${v}.png`);
   assert.equal(audit.passed,true);assert.deepEqual(audit.checks.map(v=>v.file).sort(),files.slice().sort());
   for(const item of await pngEvidence(dir))if(files.includes(item.file))pngCaptureEvidence.push({directory:dir,...item});
   for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,black.includes(item.file));if(item.role==='video-test-pattern'){assert.equal(name,'video-controls');assert.equal(item.controlsFullyVisible,true);assert.equal(item.colorBars.length,6);assert.ok(item.colorBars.every(bar=>bar.matching>=1));}else assert.ok(item.expectedBlack?item.black===item.samples:item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${dir}/${item.file}`)),item.sha256);screenshotEvidence.push({directory:dir,...item});}
  }
  assert.equal(screenshotEvidence.length,50);assert.equal(pngCaptureEvidence.length,50);assert.equal(screenshotEvidence.filter(v=>v.expectedBlack).length,6);
  const read=async(group,label,id)=>(await layoutFile(directory(group),label)).find(v=>v.id===id);
  for(const[label,id,enabled]of [['07-type-initial','folder-type-review','false'],['09-type-bottom','folder-type-review','false'],['11-type-dirty','folder-type-review','true'],['13-type-reviewed','folder-type-confirm','true'],['25-state-initial','folder-state-review','false'],['28-state-reviewed','folder-state-confirm','true']]){const node=await read('folder-sticky',label,id);assert.ok(node);assert.equal(node.visible,'true');assert.equal(node.bounds,node.origBounds);assert.equal(node.enabled,enabled);}
  assert.equal((await read('folder-sticky','07-type-initial','folder-type-review')).bounds,(await read('folder-sticky','09-type-bottom','folder-type-review')).bounds);
  const summary=await read('folder-sticky','13-type-reviewed','folder-type-reviewed');assert.equal(summary.text,'新类型范围：群组、频道');assert.equal(summary.visible,'true');assert.equal(summary.bounds,summary.origBounds);
  for(const[label,prefix]of [['38-type-error','type'],['44-state-error','state']]){const error=await read('folder-sticky',label,`folder-${prefix}-error`);assert.ok(error.text.includes('共享文件夹'));assert.equal(error.bounds,error.origBounds);for(const suffix of ['review','confirm'])assert.equal(await read('folder-sticky',label,`folder-${prefix}-${suffix}`),undefined);}
  assert.equal((await read('topic-sending','30-first-draft-cleared','forum-send-notice')).text,'发送请求已提交');assert.equal((await read('topic-sending','30-first-draft-cleared','forum-send-input')).text,'');
  assert.equal((await read('topic-manager','51-managed-message','forum-count')).text,'已显示 1 条话题消息');
  assert.equal((await read('native-tdlib','19-final-result','native-probe-commit')).text,'c15d3f5a5de6e3ba5839822c451152e5e18bb700');
  if(process.argv.includes('--reviewed')){
   const review=await jsonFile(`${root}/same-version-${version}-visual-review.json`);assert.equal(review.version,version);assert.equal(review.method,'Actual view_image inspection in this conversation');
   assert.deepEqual(review.files.map(v=>`${v.directory}/${v.file}`).sort(),screenshotEvidence.map(v=>`${v.directory}/${v.file}`).sort());
   for(const item of review.files)assert.equal(sha256(await readFile(`${item.directory}/${item.file}`)),item.sha256);
  }
 }
});
