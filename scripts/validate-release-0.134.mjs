import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, jsonFile, layoutFile, sha256 } from './release-validation.mjs';
import { pngEvidence } from './png-evidence.mjs';
const version='0.134.0',root='dist/runtime-tests';
const groups=[
 ['folder-fixed-add',20,['fixed-add-main-protected','fixed-add-query-protected','fixed-add-archive-candidates','fixed-add-review','fixed-add-accepted','fixed-add-configured','fixed-add-members','fixed-add-empty-archive','fixed-add-main-final']],
 ['folder-fixed-edit',18,['fixed-edit-editor','fixed-edit-review','fixed-edit-accepted','fixed-edit-excluded','fixed-edit-parent-empty','fixed-edit-repinned','fixed-edit-removed','fixed-edit-protected-editor','fixed-edit-protected-review','fixed-edit-shared','fixed-edit-main']],
 ['folder-fixed-order',15,['fixed-order-editor','fixed-order-review','fixed-order-abandoned','fixed-order-accepted','fixed-order-full','fixed-order-reopened','fixed-order-members','fixed-order-main']],
 ['native-tdlib',12,['native-tdlib-first-probe','native-tdlib-after-demo']]
];
const black=new Set(['fixed-add-main-protected.png','fixed-add-query-protected.png','fixed-edit-protected-editor.png','fixed-edit-protected-review.png']);
const directory=name=>`${root}/${name}-${version}-final`;
const sourceFile=`${root}/source-${version}-build.json`,source=await jsonFile(sourceFile),ci=await jsonFile(`${root}/source-${version}-ci.json`);
const sourceCommit='204c7941926b777c07bc91bf4168e0492863f720',screenshotEvidence=[],artifactSources=[];
await validateRelease({version,versionCode:135,coreCount:1802,schemaSites:435,targets:['x86_64-demo','x86_64-tdlib','arm64'],
 runtime:groups.map(([name,count])=>({key:name,directory:directory(name),count,artifactTargets:name==='native-tdlib'?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'New fixed-folder target chooser from at most 200 already loaded Main/archive chats; full candidate/configuration privacy independent of query, fresh identity/list/owner/configuration/typed-limit gates, independent staged position review and one explicit addition with complete configuration readback. Actual members reread separately; two drafts/history and archive placement retained. Same-package existing-target editing/pin-order and real unconfigured TDLib metadata/close regressions. Exact races, large/unknown/secret candidates and uncertain outcomes core-only. Three unsigned source-bound SDK/HAP/ELF builds; no real account/server/configured native database/ARM runtime/physical/microphone/clipboard result.',
 extra:{promotionDeferred:!process.argv.includes('--reviewed'),sourceCommit,sourceTree:source.tree,sourceWorktreeSha256:source.worktreeSha256,
  sourceSnapshotSha256:sha256(await readFile(sourceFile)),sourceCi:{headSha:ci.headSha,conclusion:ci.conclusion,url:ci.url},artifactSources,screenshotEvidence,
  fixedFolderNewTargetChooserImplemented:true,sharedFolderManagementImplemented:false,preciseAdditionRacesNativeTested:false,
  nativeTdlibProbeTested:true,realAuthenticationTested:false,serverSynchronizationTested:false,nativeTabletLayoutTested:false,nativeFontScalingTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,
  failedAttempts:['sdk-0.134.0-emulator-failed-name-conflict.log','folder-fixed-add-0.134.0-failed-member-viewport']},
 verify:async()=>{
  assert.equal(source.version,version);assert.equal(source.revision,sourceCommit);assert.equal(source.files.length,879);
  assert.equal(source.worktreeSha256,sha256(Buffer.from(JSON.stringify(source.files))));assert.equal(ci.headSha,sourceCommit);assert.equal(ci.status,'completed');assert.equal(ci.conclusion,'success');
  for(const item of source.files.filter(v=>/^(AppScope\/|entry\/)/.test(v.file)||['build-profile.json5','hvigorfile.ts','oh-package.json5','oh-package-lock.json5','scripts/build-hap.ps1','scripts/native-sources.json'].includes(v.file)))assert.equal(sha256(await readFile(item.file)),item.sha256,`Frozen build input changed: ${item.file}`);
  for(const target of ['x86_64-demo','x86_64-tdlib','arm64']){
   const file=`dist/Harmogram-${version}-${target}-unsigned.manifest.json`,manifest=await jsonFile(file);
   assert.equal(manifest.sourceCommit,sourceCommit);assert.equal(manifest.sourceTree,source.tree);assert.equal(manifest.sourceWorktreeSha256,source.worktreeSha256);assert.equal(manifest.sourceSnapshot,sourceFile);
   artifactSources.push({target,sourceCommit,manifestSha256:sha256(await readFile(file)),artifactSha256:manifest.sha256});
   if(target!=='x86_64-demo')assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);
  }
  assert.match(await readFile(`${root}/types-${version}.log`,'utf8'),/tsc --project/);assert.match(await readFile(`${root}/project-${version}.log`,'utf8'),/项目配置与入口、资源、native 类型包路径检查通过/);assert.match(await readFile(`${root}/schema-${version}.log`,'utf8'),/435 production/);
  for(const[name,,labels]of groups){const dir=directory(name),audit=await jsonFile(`${dir}/capture-audit.json`),pngs=await pngEvidence(dir);assert.equal(audit.passed,true);assert.deepEqual(audit.checks.map(v=>v.file).sort(),labels.map(v=>`${v}.png`).sort());assert.equal(pngs.length,labels.length);
   for(const item of audit.checks){assert.equal(item.expectedBlack,black.has(item.file));assert.equal(item.passed,true);assert.ok(item.expectedBlack?item.black===item.samples:item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${dir}/${item.file}`)),item.sha256);screenshotEvidence.push({directory:dir,...item});}
  }
  assert.equal(screenshotEvidence.length,30);assert.equal(screenshotEvidence.filter(v=>v.expectedBlack).length,4);
  const get=async(group,label,id)=>(await layoutFile(directory(group),label)).find(v=>v.id===id);
  assert.ok(await get('folder-fixed-add','21-filter-empty','screen-privacy-automatic'));assert.equal(await get('folder-fixed-add','23-archive-candidates','screen-privacy-automatic'),undefined);
  const confirm=await get('folder-fixed-add','24-pin-review','folder-fixed-add-confirm');assert.equal(confirm.visible,'true');assert.equal(confirm.bounds,confirm.origBounds);
  assert.equal((await get('folder-fixed-add','35-accepted','folder-fixed-add-accepted')).text,'固定会话已新增，完整配置已回读一致');
  assert.equal((await get('folder-fixed-add','37-configured','folder-fixed-count')).text,'置顶 1 · 固定包含 3 · 固定排除 0');
  assert.equal(await get('folder-fixed-add','44-shared-fixed','folder-fixed-add-open'),undefined);assert.equal(await get('folder-fixed-add','57-invalid','folder-fixed-add-confirm'),undefined);
  assert.equal((await get('native-tdlib','19-final-result','native-probe-commit')).text,'c15d3f5a5de6e3ba5839822c451152e5e18bb700');
  if(process.argv.includes('--reviewed')){const review=await jsonFile(`${root}/same-version-${version}-visual-review.json`);assert.equal(review.version,version);assert.equal(review.method,'Actual view_image inspection in this conversation');assert.deepEqual(review.files.map(v=>`${v.directory}/${v.file}`).sort(),screenshotEvidence.map(v=>`${v.directory}/${v.file}`).sort());for(const item of review.files)assert.equal(sha256(await readFile(`${item.directory}/${item.file}`)),item.sha256);}
 }
});
