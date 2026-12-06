import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.114.0',root='dist/runtime-tests',names=['folder-state','folder-creation','folder-rename','folder-return','music-privacy','native-tdlib'],counts=[19,28,20,16,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final`),[state,creation,rename,returned,,native]=dirs;
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
const stateLabels=['folder-state-editor','folder-state-review','folder-state-accepted','folder-state-fixed-members','folder-state-shared','folder-state-protected','folder-state-own-metadata','folder-state-protected-return','folder-state-filtered','folder-state-main'];
const creationLabels=['folder-create-invalid','folder-create-review','folder-create-accepted','folder-create-protected-members','folder-create-unconfirmed','folder-create-restored','folder-create-recovery-review','folder-create-recovered','folder-create-main'];
const renameLabels=['folder-rename-invalid','folder-rename-review','folder-rename-accepted','folder-rename-members','folder-rename-own-metadata','folder-rename-released'];
const returnLabels=['folder-return-entry','folder-return-filter-restored','folder-return-work-restored','folder-return-protected-chat','folder-return-protected-restored','folder-return-released-directory'];
await validateRelease({version,versionCode:115,coreCount:1448,schemaSites:378,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===5?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Synthetic state-only folder rule editing: fresh account/mode, bound catalog plus event revision, full preserved config and chosen-list limits, 60-second review, single fixed-ID edit, typed receipt and full readback. Only exclude-muted/read/archived change, preserving exact custom-emoji/title, fixed lists/types/icon/color/share. Shared/empty/Main-equivalent/unknown fields refused, conservative combined fixed-list cap without secret classification. Independent metadata privacy handoff, protected members remain black on both visits. Explicit local fixture membership refresh filters type-only groups nine to one unread while fixed included chats remain. Equal-width folder action row and manage/browse wording. Same-package create/recovery, rename, source-return, AVSession and real TDLib local probes. No automatic retry, list/type/share edit, server/cross-device/real-account/physical/ARM runtime proof, microphone or clipboard.',
 extra:{promotionDeferred:!process.argv.includes('--reviewed'),promotionDeferralReason:process.argv.includes('--reviewed')?'':'Actual state and changed member action-bar captures require inspection.',folderStateRulesImplemented:true,fixedFolderListsEditable:false,folderTypeRulesEditable:false,serverSynchronizationTested:false,nativeTdlibProbeTested:true,realAuthenticationTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  for(const[directory,count]of[[state,10],[creation,9],[rename,6],[returned,6]]){const audit=await jsonFile(`${directory}/capture-audit.json`);assert.equal(audit.passed,true);assert.equal(audit.checks.length,count);for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,['folder-state-protected.png','folder-state-protected-return.png','folder-create-protected-members.png','folder-return-protected-chat.png','folder-return-protected-restored.png'].includes(item.file));assert.ok(item.expectedBlack?item.black===item.samples:item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);screenshotEvidence.push({directory,...item});}}
  assert.ok((await layoutFile(state,'31-accepted')).some(n=>n.id==='folder-state-accepted'&&n.text==='状态规则已更新，完整配置已回读一致'));
  assert.ok((await layoutFile(state,'36-new-rules')).some(n=>n.id==='folder-rules-exclude'&&n.text==='按状态排除：静音会话、已读会话、归档会话'));
  assert.ok((await layoutFile(state,'77-filtered')).some(n=>n.id==='folders-filter-count'&&n.text==='显示 1 / 已加载 1 个会话'));
  assert.ok((await layoutFile(state,'79-filtered-rules')).some(n=>n.id==='folder-rules-counts'&&n.text==='固定置顶 0 · 总是包含 0 · 总是排除 0'));
  assert.equal((await layoutFile(state,'51-own-editor')).some(n=>n.id==='screen-privacy-automatic'),false);
  for(const label of ['50-protected','54-protected-return'])assert.ok((await layoutFile(state,label)).some(n=>n.id==='screen-privacy-automatic'));
  for(const label of ['42-shared-refused','47-empty-refused'])assert.equal((await layoutFile(state,label)).some(n=>n.id==='folder-state-confirm'||n.id==='folder-state-review'),false);
  const proof=await jsonFile(`${creation}/process-restarts.json`);assert.equal(proof.pids.length,3);assert.equal(new Set(proof.pids).size,3);assert.equal(proof.normalProcessRestartOnly,true);assert.equal(proof.reinstalledBetweenRestarts,false);assert.equal(proof.productionFolderPurpose,'submission');assert.equal(proof.autoReplay,false);
  for(const[index,label]of ['54-before','59-restored','73-cleared'].entries())assert.equal(Number((await readFile(`${creation}/${label}-pid.log`,'utf8')).replace(/^\uFEFF/,'').trim()),proof.pids[index]);
  assert.ok((await layoutFile(creation,'72-clear-restored')).some(n=>n.id==='folder-create-input'&&!n.text));
  assert.ok((await layoutFile(rename,'32-accepted')).some(n=>n.id==='folder-rename-accepted'));
  assert.equal((await layoutFile(returned,'55-released-directory')).some(n=>n.id==='screen-privacy-automatic'),false);
  if(process.argv.includes('--reviewed')){
   const visual=await jsonFile(`${root}/folder-state-0.114.0-visual-review.json`);assert.equal(visual.version,version);assert.equal(visual.method,'Actual view_image inspection in this conversation');assert.deepEqual(visual.files.map(v=>v.file).sort(),stateLabels.map(v=>`${v}.png`).sort());for(const item of visual.files)assert.equal(sha256(await readFile(`${state}/${item.file}`)),item.sha256);
   const regression=await jsonFile(`${root}/folder-state-0.114.0-regression-visual-review.json`);assert.equal(regression.version,version);assert.equal(regression.method,'Actual view_image inspection in this conversation');assert.deepEqual(regression.files.map(v=>v.file).sort(),creationLabels.concat(renameLabels,returnLabels).map(v=>`${v}.png`).sort());
   for(const item of regression.files)assert.equal(sha256(await readFile(`${item.file.startsWith('folder-create-')?creation:item.file.startsWith('folder-rename-')?rename:returned}/${item.file}`)),item.sha256);
  }
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
