import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.86.0',root='dist/runtime-tests',names=['poll-creation','poll-closing','poll-voting','music-privacy','native-tdlib'],counts=[16,12,16,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final`),[creation,closing,voting,,native]=dirs;
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:87,coreCount:1028,schemaSites:321,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===4?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Synthetic ordinary basic-group poll creation: separate form/empty question/add-remove/public multiple-choice preview/back-to-edit/cancel/Home, exact generated message without delivery claim, new zero-participant card then synthetic vote and owned-close readbacks, two drafts. Supergroup creation/permission/fee/limit/expiry/request/error/uncertain-marker races core-tested only. Owned close, ordinary voting, music privacy and real local TDLib regressions. No quiz creation/answer, private/channel/forum polls, real Telegram account, microphone/clipboard, physical device or ARM64 run.',
 extra:{pollCreationNativeTested:true,pollSupergroupCreationNativeTested:false,pollClosingNativeTested:true,pollVotingNativeTested:true,uncertainCreationPersistedAcrossProcess:false,nativeTdlibProbeTested:true,realAuthenticationTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  for(const[directory,count]of[[creation,3],[closing,2],[voting,3]]){const a=await jsonFile(`${directory}/capture-audit.json`);assert.equal(a.passed,true);assert.equal(a.checks.length,count);for(const item of a.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,false);assert.ok(item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);screenshotEvidence.push({directory,...item});}}
  for(const[label,id,text]of[['20-review-public','poll-create-review-settings','公开 · 多选 · 允许改票与撤票'],['38-created','poll-create-created','投票消息已生成。请返回聊天查看发送状态。'],['41-main-poll','poll-total-2-1049624576','0 人参与'],['49-voted','poll-vote-selection','已确认：Phone、Computer'],['62-other-draft','','Poll_creation_other']])assert.ok((await layoutFile(creation,label)).some(n=>(!id||n.id===id)&&n.text===text));
  assert.ok((await layoutFile(creation,'57-ended')).some(n=>n.id==='poll-close-accepted'));
  assert.ok((await layoutFile(closing,'24-accepted')).some(n=>n.id==='poll-close-accepted'));
  assert.ok((await layoutFile(voting,'40-multi-result')).some(n=>n.id==='poll-total-12-209715200'&&n.text==='6 人参与'));
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
