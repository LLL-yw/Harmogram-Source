import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, jsonFile, layoutFile, sha256 } from './release-validation.mjs';
import { pngEvidence } from './png-evidence.mjs';
const version='0.136.0',root='dist/runtime-tests';
const groups=[
 ['folder-invites',21,['folder-invites-list','folder-invites-filter-empty','folder-invites-detail-protected','folder-invites-return-protected','folder-invites-refresh-protected','folder-invites-reopened','folder-invites-unnamed-protected','folder-invites-main-final']],
 ['folder-fixed-add',21,['fixed-add-main-protected','fixed-add-query-protected','fixed-add-archive-candidates','fixed-add-editing','fixed-add-review','fixed-add-accepted','fixed-add-configured','fixed-add-members','fixed-add-empty-archive','fixed-add-main-final']],
 ['native-tdlib',12,['native-tdlib-first-probe','native-tdlib-after-demo']]
];
const black=new Set(['folder-invites-detail-protected.png','folder-invites-return-protected.png','folder-invites-refresh-protected.png','folder-invites-unnamed-protected.png','fixed-add-main-protected.png','fixed-add-query-protected.png']);
const directory=name=>`${root}/${name}-${version}-final`;
const sourceFile=`${root}/source-${version}-build.json`,source=await jsonFile(sourceFile),ci=await jsonFile(`${root}/source-${version}-ci.json`);
const sourceCommit='34eb3ba0b28ade14a213638c204550d4035dceba',screenshotEvidence=[],artifactSources=[];
await validateRelease({version,versionCode:137,coreCount:1823,schemaSites:442,targets:['x86_64-demo','x86_64-tdlib','arm64'],
 runtime:groups.map(([name,count])=>({key:name,directory:directory(name),count,artifactTargets:name==='native-tdlib'?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Top-aligned fixed-folder target editing/review cards and visually secondary edit/reselect controls with sticky confirmation, plus invitation rows bound to their original read scope; stale render callbacks are core-only. Same-package loaded fixed-target addition, complete config/member reread, two drafts/archive preservation, shared invite read-only catalog/token latch and unconfigured local TDLib metadata/callback/close. Three source-bound unsigned SDK/HAP/ELF builds. No real account/server/configured native database/ARM/physical/tablet/font-scale/microphone/clipboard result.',
 extra:{promotionDeferred:!process.argv.includes('--reviewed'),sourceCommit,sourceTree:source.tree,sourceWorktreeSha256:source.worktreeSha256,
  sourceSnapshotSha256:sha256(await readFile(sourceFile)),sourceCi:{headSha:ci.headSha,conclusion:ci.conclusion,url:ci.url},artifactSources,screenshotEvidence,
  fixedFolderNewTargetChooserImplemented:true,sharedFolderManagementImplemented:false,sharedFolderInviteLinkReaderImplemented:true,sharedFolderInviteMutationImplemented:false,tokenProtectionLatchedUntilSurfaceClose:true,preciseAdditionRacesNativeTested:false,
  nativeTdlibProbeTested:true,realAuthenticationTested:false,serverSynchronizationTested:false,nativeTabletLayoutTested:false,nativeFontScalingTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,
  failedAttempts:[],placementBaseline:'dist/runtime-tests/fixed-add-review-0.136-before.json',fixedFolderReviewTopAligned:true,inviteRowsScopeBound:true,staleInviteRenderEventNativeTested:false},
 verify:async()=>{
  assert.equal(source.version,version);assert.equal(source.revision,sourceCommit);assert.equal(source.files.length,887);
  assert.equal(source.worktreeSha256,sha256(Buffer.from(JSON.stringify(source.files))));assert.equal(ci.headSha,sourceCommit);assert.equal(ci.status,'completed');assert.equal(ci.conclusion,'success');
  for(const item of source.files.filter(v=>/^(AppScope\/|entry\/)/.test(v.file)||['build-profile.json5','hvigorfile.ts','oh-package.json5','oh-package-lock.json5','scripts/build-hap.ps1','scripts/native-sources.json'].includes(v.file)))assert.equal(sha256(await readFile(item.file)),item.sha256,`Frozen build input changed: ${item.file}`);
  for(const target of ['x86_64-demo','x86_64-tdlib','arm64']){
   const file=`dist/Harmogram-${version}-${target}-unsigned.manifest.json`,manifest=await jsonFile(file);
   assert.equal(manifest.sourceCommit,sourceCommit);assert.equal(manifest.sourceTree,source.tree);assert.equal(manifest.sourceWorktreeSha256,source.worktreeSha256);assert.equal(manifest.sourceSnapshot,sourceFile);
   artifactSources.push({target,sourceCommit,manifestSha256:sha256(await readFile(file)),artifactSha256:manifest.sha256});
   if(target!=='x86_64-demo')assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);
  }
  assert.match(await readFile(`${root}/types-${version}.log`,'utf8'),/tsc --project/);assert.match(await readFile(`${root}/project-${version}.log`,'utf8'),/项目配置与入口、资源、native 类型包路径检查通过/);assert.match(await readFile(`${root}/schema-${version}.log`,'utf8'),/442 production/);
  for(const[name,,labels]of groups){const dir=directory(name),audit=await jsonFile(`${dir}/capture-audit.json`),pngs=await pngEvidence(dir);assert.equal(audit.passed,true);assert.deepEqual(audit.checks.map(v=>v.file).sort(),labels.map(v=>`${v}.png`).sort());assert.equal(pngs.length,labels.length);
   for(const item of audit.checks){assert.equal(item.expectedBlack,black.has(item.file));assert.equal(item.passed,true);assert.ok(item.expectedBlack?item.black===item.samples:item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${dir}/${item.file}`)),item.sha256);screenshotEvidence.push({directory:dir,...item});}
  }
  assert.equal(screenshotEvidence.length,20);assert.equal(screenshotEvidence.filter(v=>v.expectedBlack).length,6);
  const get=async(group,label,id)=>(await layoutFile(directory(group),label)).find(v=>v.id===id);
  const first=await get('folder-invites','23-list','folder-invites-detail-1'),counter=await get('folder-invites','23-list','folder-invites-count');const gap=Number(first.bounds.match(/\d+/g)[1])-Number(counter.bounds.match(/\d+/g)[3]);assert.ok(gap>=0&&gap<=160);assert.equal(first.bounds,first.origBounds);
  assert.equal(await get('folder-invites','14-work-rules','folder-invites-open'),undefined);
  assert.equal(await get('folder-invites','23-list','folder-invites-url'),undefined);
  assert.equal(await get('folder-invites','23-list','screen-privacy-automatic'),undefined);
  assert.equal((await get('folder-invites','29-detail','folder-invites-url')).text,'https://t.me/addlist/HarmogramSyntheticA');
  assert.ok(await get('folder-invites','29-detail','screen-privacy-automatic'));
  assert.equal(await get('folder-invites','31-list-returned','folder-invites-url'),undefined);
  assert.ok(await get('folder-invites','31-list-returned','screen-privacy-automatic'));
  assert.ok(await get('folder-invites','33-refreshed','screen-privacy-automatic'));
  assert.equal(await get('folder-invites','35-members','screen-privacy-automatic'),undefined);
  assert.equal(await get('folder-invites','37-reopened','screen-privacy-automatic'),undefined);
  assert.equal((await get('folder-invites','39-unnamed-detail','folder-invites-url')).text,'https://t.me/addlist/HarmogramSyntheticB');
  assert.equal(await get('folder-invites','47-main','screen-privacy-automatic'),undefined);
  assert.ok(await get('folder-fixed-add','21-filter-empty','screen-privacy-automatic'));assert.equal(await get('folder-fixed-add','23-archive-candidates','screen-privacy-automatic'),undefined);
  const confirm=await get('folder-fixed-add','24-pin-review','folder-fixed-add-confirm');assert.equal(confirm.visible,'true');assert.equal(confirm.bounds,confirm.origBounds);
  const target=await get('folder-fixed-add','24-pin-review','folder-fixed-add-target'),folder=await get('folder-fixed-add','24-pin-review','folder-fixed-add-folder');const reviewGap=Number(target.bounds.match(/\d+/g)[1])-Number(folder.bounds.match(/\d+/g)[3]);assert.ok(reviewGap>=0&&reviewGap<=200);assert.equal(target.bounds,target.origBounds);
  assert.equal((await get('folder-fixed-add','35-accepted','folder-fixed-add-accepted')).text,'固定会话已新增，完整配置已回读一致');
  assert.equal((await get('folder-fixed-add','37-configured','folder-fixed-count')).text,'置顶 1 · 固定包含 3 · 固定排除 0');
  assert.equal(await get('folder-fixed-add','44-shared-fixed','folder-fixed-add-open'),undefined);assert.equal(await get('folder-fixed-add','57-invalid','folder-fixed-add-confirm'),undefined);
  assert.equal((await get('native-tdlib','19-final-result','native-probe-commit')).text,'c15d3f5a5de6e3ba5839822c451152e5e18bb700');
  if(process.argv.includes('--reviewed')){const review=await jsonFile(`${root}/same-version-${version}-visual-review.json`);assert.equal(review.version,version);assert.equal(review.method,'Actual view_image inspection in this conversation');assert.deepEqual(review.files.map(v=>`${v.directory}/${v.file}`).sort(),screenshotEvidence.map(v=>`${v.directory}/${v.file}`).sort());for(const item of review.files)assert.equal(sha256(await readFile(`${item.directory}/${item.file}`)),item.sha256);}
 }
});
