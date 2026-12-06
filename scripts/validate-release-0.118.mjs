import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.118.0',root='dist/runtime-tests';
const names=['scheduled-reschedule','scheduled-queue','scheduled-cancel','scheduled-filter','scheduled-isolation','music-privacy','native-tdlib'],counts=[19,16,16,18,9,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final`),[reschedule,queue,cancel,filter,isolation,,native]=dirs;
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[],identityEvidence=[];
const black=['reschedule-mixed-queue','reschedule-migrated-queue','reschedule-protected-editor','reschedule-protected-review','reschedule-after-cancel','scheduled-queue-protected','scheduled-cancel-protected','scheduled-filter-protected'].map(s=>`${s}.png`);
const labels=[['reschedule-mixed-queue','reschedule-editor','reschedule-chosen','reschedule-review','reschedule-accepted','reschedule-migrated-queue','reschedule-reopened','reschedule-protected-editor','reschedule-protected-review','reschedule-after-cancel','reschedule-legacy-queue','reschedule-source-chat','reschedule-main'],['scheduled-queue-known','scheduled-queue-unknown','scheduled-queue-empty','scheduled-queue-protected','scheduled-queue-released'],['scheduled-cancel-review','scheduled-cancel-removed','scheduled-cancel-remaining','scheduled-cancel-protected','scheduled-cancel-released'],['scheduled-filter-unknown','scheduled-filter-empty','scheduled-filter-after-cancel','scheduled-filter-restored','scheduled-filter-protected','scheduled-filter-released'],['scheduled-isolation-history','scheduled-isolation-repeat','scheduled-isolation-preview']];
await validateRelease({version,versionCode:119,coreCount:1544,schemaSites:397,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===6?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Existing synthetic scheduled own text rescheduling with fresh TDLib-estimated clock and three relative shortcuts, separate review/edit/abandon/confirm and sixty-second gate. Strict scheduled-server ID, source/type/permission, no album/forwarded/topic/special or same-date batch scope, whole exact queue snapshot and no new-date collision. Single fixed old-ID non-null SendAtDate preserving repeat, typed Ok then exact scheduled ID migration by server identity and full queue readback. Unknown clears private content and does not retry. Independent source scopes protect mixed queue and protected target, while public target and ordinary return release hidden-parent protection. Same-package read/empty/known-unknown queue, cancel-by-new-ID, local filter, scheduled stream isolation, two drafts, AVSession and real TDLib local probes. No creation, immediate send, real delivery/account/server/cross-device/ARM or physical runtime proof; no microphone or clipboard.',
 extra:{promotionDeferred:!process.argv.includes('--reviewed'),promotionDeferralReason:process.argv.includes('--reviewed')?'':'Same-package captures require actual inspection and SHA review proofs.',scheduledTextReschedulingImplemented:true,customSchedulingDateImplemented:false,scheduledMessageCreationImplemented:false,scheduledSendNowImplemented:false,serverSynchronizationTested:false,nativeTdlibProbeTested:true,realAuthenticationTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib,identityEvidence},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  for(let i=0;i<labels.length;i++){
   const directory=dirs[i],audit=await jsonFile(`${directory}/capture-audit.json`);assert.equal(audit.passed,true);assert.deepEqual(audit.checks.map(v=>v.file).sort(),labels[i].map(v=>`${v}.png`).sort());
   for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,black.includes(item.file));assert.ok(item.expectedBlack?item.black===item.samples:item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);screenshotEvidence.push({directory,...item});}
  }
  const migration=await jsonFile(`${reschedule}/id-migration.json`),old=(1800000000-1073741824)*2097152+900*8+4,other=(1800003600-1073741824)*2097152+899*8+4;
  assert.equal(migration.version,version);assert.equal(migration.oldId,old);assert.equal(migration.unchangedOtherId,other);assert.equal(migration.serverId,900);assert.equal(Math.floor(migration.newId/8)%262144,900);assert.equal(migration.newId%8,4);assert.notEqual(migration.newId,old);assert.equal(Math.floor(migration.newId/2097152)+1073741824,migration.newDateFromId);
  const before=await layoutFile(reschedule,migration.before.replace(/\.json$/,'')),after=await layoutFile(reschedule,migration.after.replace(/\.json$/,''));
  for(const id of [old,other])assert.ok(before.some(n=>n.id===`scheduled-text-${id}`));
  assert.equal(after.some(n=>n.id===`scheduled-text-${old}`),false);assert.ok(after.some(n=>n.id===`scheduled-text-${migration.newId}`&&n.text==='合成公开摘要 · 筛选来源保护样例'));assert.ok(after.some(n=>n.id===`scheduled-text-${other}`&&n.text==='合成受保护摘要 · 仅演示'));
  assert.ok(after.some(n=>n.id==='scheduled-count'&&n.text==='本次读取 2 条'));assert.ok(after.some(n=>n.id===`scheduled-state-${migration.newId}`&&n.text.includes(migration.chosenLocalTime)));
  assert.ok((await layoutFile(reschedule,'28-reopened')).some(n=>n.id==='reschedule-original-date'&&n.text===`原时间：${migration.chosenLocalTime}`));
  const remaining=await layoutFile(reschedule,'40-after-cancel');assert.equal(remaining.some(n=>n.id===`scheduled-text-${old}`||n.id===`scheduled-text-${migration.newId}`),false);assert.ok(remaining.some(n=>n.id===`scheduled-text-${other}`));
  for(const label of ['10-mixed','27-migrated','30-protected','33-protected-review','40-after-cancel'])assert.ok((await layoutFile(reschedule,label)).some(n=>n.id==='screen-privacy-automatic'));
  for(const label of ['11-editor','26-accepted','42-source','54-main'])assert.equal((await layoutFile(reschedule,label)).some(n=>n.id==='screen-privacy-automatic'),false);
  assert.ok((await layoutFile(reschedule,'42-source')).some(n=>n.type==='TextArea'&&n.text==='Reschedule_native_source'));assert.ok((await layoutFile(reschedule,'46-other')).some(n=>n.type==='TextArea'&&n.text==='Reschedule_native_other'));
  assert.equal((await layoutFile(reschedule,'51-legacy')).some(n=>/^scheduled-reschedule-open-/.test(n.id)),false);
  const filtered=await layoutFile(filter,'46-public-visible');assert.ok(filtered.some(n=>n.id===`scheduled-text-${old}`));assert.equal(filtered.some(n=>n.id===`scheduled-text-${other}`),false);assert.ok(filtered.some(n=>n.id==='screen-privacy-automatic'));
  for(const id of ['scheduled-count','scheduled-demo'])assert.ok((await layoutFile(queue,'11-queue')).some(n=>n.id===id));
  assert.ok((await layoutFile(cancel,'20-three')).some(n=>n.id==='scheduled-count'&&n.text==='本次读取 3 条'));
  assert.equal((await layoutFile(isolation,'16-after-repeat')).some(n=>/Schedule_hidden_(at_date|unknown)/.test(n.text||'')),false);
  identityEvidence.push({file:`${reschedule}/id-migration.json`,sha256:sha256(await readFile(`${reschedule}/id-migration.json`)),...migration});
  if(process.argv.includes('--reviewed'))for(const [proof,indexes]of [['scheduled-reschedule-0.118.0-visual-review.json',[0]],['scheduled-reschedule-0.118.0-regression-visual-review.json',[1,2,3,4]]]){
   const visual=await jsonFile(`${root}/${proof}`);assert.equal(visual.version,version);assert.equal(visual.method,'Actual view_image inspection in this conversation');assert.deepEqual(visual.files.map(v=>v.file).sort(),indexes.flatMap(i=>labels[i].map(v=>`${v}.png`)).sort());
   for(const item of visual.files){const index=indexes.find(i=>labels[i].includes(item.file.replace(/\.png$/,'')));assert.equal(sha256(await readFile(`${dirs[index]}/${item.file}`)),item.sha256);}
  }
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
