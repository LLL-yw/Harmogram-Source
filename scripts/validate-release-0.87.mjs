import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.87.0',root='dist/runtime-tests',names=['poll-creation','poll-quiz','poll-voting','music-privacy','native-tdlib'],counts=[16,12,16,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final${n==='poll-creation'?'-run2':''}`),[creation,quiz,voting,,native]=dirs;
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:88,coreCount:1040,schemaSites:322,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===4?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Synthetic ordinary basic-group poll creation with reactive option inputs, independent form and preview/cancel/Home, exact generated message without delivery claim, then actual synthetic vote and owner-close lifecycle; immutable single quiz hidden answer/local irreversible choice/cancel/Home/exact wrong-answer readback/refreshed current selection/separate returned correct option and explanation/read-only; two drafts. Correct answer/supergroup creation/permissions/fee/limit/expiry/request/error/late-readback races core-tested only. Ordinary single/multi votes, music privacy and real local TDLib regressions. No quiz creation/multiple-answer or revotable quiz/media polls, private/channel/forum creation, real Telegram account, microphone/clipboard, physical device or ARM64 run.',
 extra:{promotionDeferred:true,promotionDeferralReason:'Synthetic forwarded/copied poll ownership must be corrected and revalidated in 0.88; not a full delivery.',pollCreationNativeTested:true,pollSupergroupCreationNativeTested:false,pollClosingNativeTested:true,pollVotingNativeTested:true,pollQuizAnswerNativeTested:true,pollQuizCorrectAnswerNativeTested:false,uncertainCreationPersistedAcrossProcess:false,nativeTdlibProbeTested:true,realAuthenticationTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  for(const directory of [creation,quiz,voting]){const a=await jsonFile(`${directory}/capture-audit.json`);assert.equal(a.passed,true);assert.equal(a.checks.length,3);for(const item of a.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,false);assert.ok(item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);screenshotEvidence.push({directory,...item});}}
  for(const[label,id,text]of[['20-review-public','poll-create-review-settings','公开 · 多选 · 允许改票与撤票'],['38-created','poll-create-created','投票消息已生成。请返回聊天查看发送状态。'],['41-main-poll','poll-total-8-1049624576','0 人参与'],['49-voted','poll-vote-selection','已确认：Phone、Computer'],['62-other-draft','','Poll_creation_other']])assert.ok((await layoutFile(creation,label)).some(n=>(!id||n.id===id)&&n.text===text));
  assert.ok((await layoutFile(creation,'57-ended')).some(n=>n.id==='poll-close-accepted'));
  assert.equal((await layoutFile(quiz,'10-hidden')).some(n=>n.id==='poll-explanation-12-419430400'||n.id?.startsWith('poll-percent-12-419430400-')),false);
  assert.ok((await layoutFile(quiz,'27-accepted')).some(n=>n.id==='poll-vote-selection'&&n.text==='已确认：Swing'));
  assert.ok((await layoutFile(quiz,'30-already-answered')).some(n=>n.id==='poll-vote-selection'&&n.text==='当前选择：Swing'));
  assert.ok((await layoutFile(quiz,'33-results')).some(n=>n.id==='poll-total-12-419430400'&&n.text==='11 人参与'));
  assert.ok((await layoutFile(voting,'40-multi-result')).some(n=>n.id==='poll-total-12-209715200'&&n.text==='6 人参与'));
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
