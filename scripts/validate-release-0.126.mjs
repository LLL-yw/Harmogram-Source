import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.126.0',root='dist/runtime-tests',names=['folder-fixed','folder-return','folder-rules','folder-type','music-privacy','native-tdlib'],counts=[23,16,13,18,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final`);
const labels=[['fixed-work-all','fixed-pinned','fixed-query','fixed-origin-return','fixed-shared','fixed-excluded','fixed-protected-all','fixed-protected-query','fixed-protected-empty','fixed-empty','fixed-main'],['folder-return-entry','folder-return-filter-restored','folder-return-work-restored','folder-return-protected-chat','folder-return-protected-restored','folder-return-released-directory'],['folder-rules-work','folder-rules-interest','folder-rules-empty','folder-rules-protected','folder-rules-released'],['folder-type-editor','folder-type-review','folder-type-accepted','folder-type-work-protected','folder-type-shared','folder-type-empty-editor','folder-type-channel-members','folder-type-own-metadata','folder-type-protected-return','folder-type-contacts','folder-type-noncontacts','folder-type-bots-empty','folder-type-groups','folder-type-main']];
const black=['fixed-protected-all','fixed-protected-query','fixed-protected-empty','folder-return-protected-chat','folder-return-protected-restored','folder-rules-protected','folder-type-work-protected','folder-type-channel-members','folder-type-protected-return'].map(s=>`${s}.png`);
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:127,coreCount:1670,schemaSites:419,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===5?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Read-only fixed folder configuration viewer, separate pinned/included/excluded exact identities and ranks, bounded 500 entries and six concurrent metadata reads, full configuration/catalog/account recheck, single read-only initial-cache retry, lazy keyed rows and category/title-or-ID query intersection. Complete provenance remains protected when private rows are hidden or all rows filtered; unreadable/secret source fails closed, confirmed empty own configuration releases. Shared exclusions remain configuration, never actual membership. Return restores original member folder/query/expanded rules; child reopening resets only its own filters. Same-package folder-return/rules/types, two ordinary drafts, AVSession and real TDLib local version/callback/close regressions. All Telegram business synthetic; native 500-row/unreadable/secret, editing/new target/reorder, real account/server/delivery, ARM/physical/6.1 not validated. Later source-only fixed-edit preparation is excluded from these frozen packages and counts.',
 extra:{promotionDeferred:!process.argv.includes('--reviewed'),fixedFolderViewerImplemented:true,fixedFolderEditingImplemented:false,nativeLargeFixedListTested:false,nativeUnreadableFixedChatTested:false,nativeSecretFixedChatTested:false,nativeTdlibProbeTested:true,realAuthenticationTested:false,serverSynchronizationTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  for(let i=0;i<labels.length;i++){
   const audit=await jsonFile(`${dirs[i]}/capture-audit.json`);assert.equal(audit.passed,true);assert.deepEqual(audit.checks.map(v=>v.file).sort(),labels[i].map(v=>`${v}.png`).sort());
   for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,black.includes(item.file));assert.ok(item.expectedBlack?item.black===item.samples:item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${dirs[i]}/${item.file}`)),item.sha256);screenshotEvidence.push({directory:dirs[i],...item});}
  }
  const fixed=dirs[0],has=async(label,id,text)=>(await layoutFile(fixed,label)).some(v=>v.id===id&&(text===undefined||v.text===text));
  assert.ok(await has('17-work-fixed','folder-fixed-count','置顶 1 · 固定包含 2 · 固定排除 0'));
  assert.ok(await has('18-pinned','folder-fixed-name-pinned-8','服务消息 · 演示'));
  assert.ok(await has('22-child-filter','folder-fixed-name-included-1','收藏夹 · 演示'));
  assert.ok(await has('29-origin','folders-query','Telegram'));assert.ok(await has('29-origin','folder-rules-toggle','收起规则'));
  assert.ok(await has('30-reopened','folder-fixed-query',''));assert.ok(await has('30-reopened','folder-fixed-filter-count','显示 3 / 固定配置 3 项'));
  assert.ok(await has('38-shared','folder-fixed-count','置顶 0 · 固定包含 4 · 固定排除 1'));
  assert.ok(await has('39-excluded','folder-fixed-name-excluded-2','鸿蒙开发交流 · 演示'));
  const members=await layoutFile(fixed,'41-shared-members');assert.ok(members.some(v=>v.id==='folders-filter-count'&&v.text==='显示 4 / 已加载 4 个会话'));assert.equal(members.some(v=>v.id==='folder-chat-2'),false);
  for(const label of ['47-protected-fixed','51-public-only','55-filtered-empty','57-protected-restored'])assert.ok(await has(label,'screen-privacy-automatic'));
  assert.equal(await has('51-public-only','folder-fixed-name-included-5'),false);assert.ok(await has('55-filtered-empty','folder-fixed-filter-count','显示 0 / 固定配置 2 项'));
  assert.ok(await has('63-empty-fixed','folder-fixed-empty','没有配置固定会话'));assert.equal(await has('63-empty-fixed','screen-privacy-automatic'),false);
  for(const[label,text]of [['73-source','Fixed_native_source'],['76-other','Fixed_native_other']])assert.ok((await layoutFile(fixed,label)).some(v=>v.type==='TextArea'&&v.text===text));
  assert.equal(await has('78-main','screen-privacy-automatic'),false);
  if(process.argv.includes('--reviewed')){
   const review=await jsonFile(`${root}/folder-fixed-${version}-visual-review.json`);assert.equal(review.version,version);assert.equal(review.method,'Actual view_image inspection in this conversation');assert.deepEqual(review.files.map(v=>v.file).sort(),labels.flat().map(v=>`${v}.png`).sort());
   for(const item of review.files){const i=labels.findIndex(group=>group.includes(item.file.replace(/\.png$/,'')));assert.equal(sha256(await readFile(`${dirs[i]}/${item.file}`)),item.sha256);}
  }
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(dirs[5],'19-final-result')).some(v=>v.id==='native-probe-commit'&&v.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
