import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.128.0',root='dist/runtime-tests',names=['folder-fixed-order','folder-fixed-edit','music-privacy','native-tdlib'],counts=[15,18,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final`);
const labels=[['fixed-order-editor','fixed-order-review','fixed-order-abandoned','fixed-order-accepted','fixed-order-full','fixed-order-reopened','fixed-order-members','fixed-order-main'],['fixed-edit-editor','fixed-edit-review','fixed-edit-accepted','fixed-edit-excluded','fixed-edit-parent-empty','fixed-edit-repinned','fixed-edit-removed','fixed-edit-protected-editor','fixed-edit-protected-review','fixed-edit-shared','fixed-edit-main']],black=['fixed-edit-protected-editor.png','fixed-edit-protected-review.png'];
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:129,coreCount:1711,schemaSites:426,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===3?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Existing pinned fixed-folder targets support one-based full-list position staging with up/down boundaries and original-rank dirty reset, independent of local query-hidden pins. Separate review names exact old/new rank; abandon keeps old ordering, one explicit editChatFolder confirmation requires strict complete pinned ordering and preserved nonpinned sets/rules/metadata on readback. Other pins retain relative order, no arbitrary bulk reorder or new target selector. Metadata events immediately publish conservative source zero and clear target title even while an operation is held, unknown results never auto retry. Same-HAP ordinary relocation/exclude/unpin/repin/remove, shared/empty, protected editor/review, actual fresh members and two normal drafts, AVSession and real TDLib local callback/close regressions. Pin-order native flow uses public sources; protected pin-order race/secret/large cases core only. All Telegram business synthetic, no account/server/delivery/ARM/device/6.1/microphone/clipboard. Later sticky type/state UI is source-only future version and excluded from these frozen packages.',
 extra:{promotionDeferred:!process.argv.includes('--reviewed'),fixedFolderEditingImplemented:true,fixedFolderPinReorderingImplemented:true,fixedFolderNewTargetChooserImplemented:false,nativeProtectedPinOrderingTested:false,nativeMetadataRaceTested:false,nativeUnknownFixedEditTested:false,nativeTdlibProbeTested:true,realAuthenticationTested:false,serverSynchronizationTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  for(let i=0;i<labels.length;i++){
   const audit=await jsonFile(`${dirs[i]}/capture-audit.json`);assert.equal(audit.passed,true);assert.deepEqual(audit.checks.map(v=>v.file).sort(),labels[i].map(v=>`${v}.png`).sort());
   for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,black.includes(item.file));assert.ok(item.expectedBlack?item.black===item.samples:item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${dirs[i]}/${item.file}`)),item.sha256);screenshotEvidence.push({directory:dirs[i],...item});}
  }
  const order=dirs[0],has=async(label,id,text)=>(await layoutFile(order,label)).some(v=>v.id===id&&(text===undefined||v.text===text));
  assert.ok(await has('26-two-pins','folder-fixed-count','置顶 2 · 固定包含 1 · 固定排除 0'));
  assert.ok(await has('30-order-editor','folder-fixed-edit-target','服务消息 · 演示'));assert.ok(await has('30-order-editor','folder-fixed-edit-pin-position','第 1 / 2 位'));
  assert.ok(await has('32-staged','folder-fixed-edit-pin-position','第 2 / 2 位'));assert.ok(await has('33-reviewed','folder-fixed-edit-reviewed','固定置顶 · 第1位 → 第2位'));
  assert.ok(await has('37-original','folder-fixed-edit-pin-position','第 1 / 2 位'));assert.ok((await layoutFile(order,'37-original')).some(v=>v.id==='folder-fixed-edit-review'&&v.enabled==='false'));
  assert.ok(await has('41-abandoned','folder-fixed-query','服务'));assert.ok((await layoutFile(order,'41-abandoned')).some(v=>v.text==='固定置顶 · 第1位 · 群组'));
  assert.ok(await has('46-accepted','folder-fixed-edit-accepted','固定名单已更新，完整配置已回读一致'));assert.ok(await has('46-accepted','folder-fixed-edit-reviewed','固定置顶 · 第1位 → 第2位'));assert.equal(await has('46-accepted','folder-fixed-edit-confirm'),false);
  assert.ok(await has('48-filtered-new','folder-fixed-query','服务'));assert.ok((await layoutFile(order,'48-filtered-new')).some(v=>v.text==='固定置顶 · 第2位 · 群组'));
  const all=await layoutFile(order,'50-full-ranked');assert.deepEqual(all.filter(v=>/^folder-fixed-name-pinned-/.test(v.id)).map(v=>v.id),['folder-fixed-name-pinned-3','folder-fixed-name-pinned-8']);assert.ok(all.some(v=>v.id==='folder-fixed-name-included-1'));
  assert.ok(await has('51-saved-rank','folder-fixed-edit-pin-position','第 2 / 2 位'));assert.ok(await has('55-members','folders-query','Telegram'));assert.ok(await has('55-members','folders-filter-count','显示 1 / 已加载 3 个会话'));
  for(const[label,text]of [['61-source','Pin_order_native_source'],['64-other','Pin_order_native_other']])assert.ok((await layoutFile(order,label)).some(v=>v.type==='TextArea'&&v.text===text));assert.equal(await has('66-main','screen-privacy-automatic'),false);
  const edit=dirs[1];for(const label of ['26-excluded-accepted','37-unpinned','41-repinned','45-removed'])assert.ok((await layoutFile(edit,label)).some(v=>v.id==='folder-fixed-edit-accepted'));
  for(const label of ['55-protected-editor','58-protected-review'])assert.ok((await layoutFile(edit,label)).some(v=>v.id==='screen-privacy-automatic'));
  for(const[label,text]of [['82-source','Fixed_edit_native_source'],['85-other','Fixed_edit_native_other']])assert.ok((await layoutFile(edit,label)).some(v=>v.type==='TextArea'&&v.text===text));
  if(process.argv.includes('--reviewed')){
   const review=await jsonFile(`${root}/folder-fixed-order-${version}-visual-review.json`);assert.equal(review.version,version);assert.equal(review.method,'Actual view_image inspection in this conversation');assert.deepEqual(review.files.map(v=>v.file).sort(),labels.flat().map(v=>`${v}.png`).sort());for(const item of review.files){const i=labels.findIndex(group=>group.includes(item.file.replace(/\.png$/,'')));assert.equal(sha256(await readFile(`${dirs[i]}/${item.file}`)),item.sha256);}
  }
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(dirs[3],'19-final-result')).some(v=>v.id==='native-probe-commit'&&v.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
