import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.127.0',root='dist/runtime-tests',names=['folder-fixed-edit','folder-fixed','folder-type','music-privacy','native-tdlib'],counts=[18,23,18,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final`);
const labels=[['fixed-edit-editor','fixed-edit-review','fixed-edit-accepted','fixed-edit-excluded','fixed-edit-parent-empty','fixed-edit-repinned','fixed-edit-removed','fixed-edit-protected-editor','fixed-edit-protected-review','fixed-edit-shared','fixed-edit-main'],['fixed-work-all','fixed-pinned','fixed-query','fixed-origin-return','fixed-shared','fixed-excluded','fixed-protected-all','fixed-protected-query','fixed-protected-empty','fixed-empty','fixed-main'],['folder-type-editor','folder-type-review','folder-type-accepted','folder-type-work-protected','folder-type-shared','folder-type-empty-editor','folder-type-channel-members','folder-type-own-metadata','folder-type-protected-return','folder-type-contacts','folder-type-noncontacts','folder-type-bots-empty','folder-type-groups','folder-type-main']];
const black=['fixed-edit-protected-editor','fixed-edit-protected-review','fixed-protected-all','fixed-protected-query','fixed-protected-empty','folder-type-work-protected','folder-type-channel-members','folder-type-protected-return'].map(s=>`${s}.png`);
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:128,coreCount:1702,schemaSites:426,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===4?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Single existing configured target fixed-folder editing for nonshared, readable nonsecret sources. Explicit pinned/included/excluded/removal transition, no implicit unpin or drop, deep preservation of complete metadata/rules, typed conservative chosen limits and empty/Main-equivalent/lossy-exclusion rejection. Fresh account/catalog/full config/metadata and 60-second review before one editChatFolder, typed receipt plus complete readback; only nonpinned set ordering normalized, pinned order exact. Unknown outcome never automatically retries. Independent protected-source child editor with sticky actions, abandon preserves old config, return refreshes fixed list and retains category/query, then fresh actual member return retains parent query/rules. Synthetic explicit existing membership fixtures, ordinary history/two drafts preserved. Build entry rejects source version drift/frozen releases before SDK, tested against isolated package sentinels. Same-HAP fixed-view/type/AVSession and real local TDLib callback/close regression. Native unknown/races/large/secret cases not tested; no new-target selector or pin reordering. No real account/server/delivery/ARM/device/6.1/microphone/clipboard proof.',
 extra:{promotionDeferred:!process.argv.includes('--reviewed'),fixedFolderViewerImplemented:true,fixedFolderEditingImplemented:true,fixedFolderNewTargetChooserImplemented:false,fixedFolderPinReorderingImplemented:false,nativeUnknownFixedEditTested:false,nativeLargeFixedListTested:false,nativeSecretFixedChatTested:false,nativeTdlibProbeTested:true,realAuthenticationTested:false,serverSynchronizationTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  for(let i=0;i<labels.length;i++){
   const audit=await jsonFile(`${dirs[i]}/capture-audit.json`);assert.equal(audit.passed,true);assert.deepEqual(audit.checks.map(v=>v.file).sort(),labels[i].map(v=>`${v}.png`).sort());
   for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,black.includes(item.file));assert.ok(item.expectedBlack?item.black===item.samples:item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${dirs[i]}/${item.file}`)),item.sha256);screenshotEvidence.push({directory:dirs[i],...item});}
  }
  const edit=dirs[0],has=async(label,id,text)=>(await layoutFile(edit,label)).some(v=>v.id===id&&(text===undefined||v.text===text));
  assert.ok(await has('19-editor','folder-fixed-edit-target','Telegram X 研究 · 演示'));assert.ok(await has('19-editor','folder-fixed-edit-original','原位置：固定包含'));
  assert.ok(await has('22-reviewed','folder-fixed-edit-reviewed','固定包含 → 固定置顶'));
  assert.ok(await has('24-abandoned','folder-fixed-count','置顶 1 · 固定包含 2 · 固定排除 0'));assert.ok(await has('24-abandoned','folder-fixed-query','Telegram'));
  for(const label of ['26-excluded-accepted','37-unpinned','41-repinned','45-removed']){assert.ok(await has(label,'folder-fixed-edit-accepted','固定名单已更新，完整配置已回读一致'));assert.equal(await has(label,'folder-fixed-edit-confirm'),false);}
  assert.ok(await has('28-included-empty','folder-fixed-filter-count','显示 0 / 固定配置 3 项'));assert.ok(await has('30-excluded-config','folder-fixed-name-excluded-3','Telegram X 研究 · 演示'));
  assert.ok(await has('32-parent-empty','folders-query','Telegram'));assert.ok(await has('32-parent-empty','folders-filter-count','显示 0 / 已加载 2 个会话'));
  assert.ok(await has('39-unpinned-config','folder-fixed-name-included-8'));assert.equal(await has('39-unpinned-config','folder-fixed-name-pinned-8'),false);
  assert.ok(await has('43-repinned-config','folder-fixed-name-pinned-3'));assert.equal(await has('43-repinned-config','folder-fixed-name-excluded-3'),false);
  assert.ok(await has('47-removed-config','folder-fixed-count','置顶 1 · 固定包含 1 · 固定排除 0'));assert.equal((await layoutFile(edit,'47-removed-config')).some(v=>/^folder-fixed-name-.*-1$/.test(v.id)),false);
  assert.ok(await has('49-members','folders-filter-count','显示 2 / 已加载 2 个会话'));assert.equal(await has('49-members','folder-chat-1'),false);
  for(const label of ['55-protected-editor','58-protected-review'])assert.ok(await has(label,'screen-privacy-automatic'));
  assert.ok(await has('60-protected-kept','folder-fixed-count','置顶 0 · 固定包含 2 · 固定排除 0'));
  assert.ok(await has('67-shared-fixed','folder-fixed-shared'));assert.equal((await layoutFile(edit,'67-shared-fixed')).some(v=>/^folder-fixed-adjust-/.test(v.id)),false);assert.ok(await has('74-empty-fixed','folder-fixed-empty'));
  for(const[label,text]of [['82-source','Fixed_edit_native_source'],['85-other','Fixed_edit_native_other']])assert.ok((await layoutFile(edit,label)).some(v=>v.type==='TextArea'&&v.text===text));assert.equal(await has('87-main','screen-privacy-automatic'),false);
  for(const label of ['47-protected-fixed','51-public-only','55-filtered-empty'])assert.ok((await layoutFile(dirs[1],label)).some(v=>v.id==='screen-privacy-automatic'));
  assert.ok((await layoutFile(dirs[2],'31-accepted')).some(v=>v.id==='folder-type-accepted'));
  if(process.argv.includes('--reviewed')){
   const review=await jsonFile(`${root}/folder-fixed-edit-${version}-visual-review.json`);assert.equal(review.version,version);assert.equal(review.method,'Actual view_image inspection in this conversation');assert.deepEqual(review.files.map(v=>v.file).sort(),labels.flat().map(v=>`${v}.png`).sort());
   for(const item of review.files){const i=labels.findIndex(group=>group.includes(item.file.replace(/\.png$/,'')));assert.equal(sha256(await readFile(`${dirs[i]}/${item.file}`)),item.sha256);}
  }
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(dirs[4],'19-final-result')).some(v=>v.id==='native-probe-commit'&&v.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
