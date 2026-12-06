import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.84.0',root='dist/runtime-tests',names=['poll-voting','block-code','topic-search','music-privacy','native-tdlib'],counts=[16,11,9,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final${n==='poll-voting'?'-run3':''}`),[poll,block,,,native]=dirs;
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:85,coreCount:989,schemaSites:305,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===4?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Synthetic ordinary single/multi poll selection stays local until explicit confirmation, first vote/change/withdraw, public warning, exact readback and live main-card participant updates; closed quiz read-only, Home cancels a local choice, two drafts retained. Authority/TTL/duplicates/deletion/background-during-request/errors/late reads core-tested only. Block code, topic search, music privacy and real local TDLib regressions. No quiz answer/create/close/voter list, real account/server, microphone/clipboard, ARM64 or physical-device runtime.',
 extra:{pollVotingNativeTested:true,pollLiveUpdateNativeTested:true,pollForumNativeTested:false,pollCreationImplemented:false,pollClosingImplemented:false,nativeTdlibProbeTested:true,realAuthenticationTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  for(const[directory,count]of[[poll,3],[block,2]]){const a=await jsonFile(`${directory}/capture-audit.json`);assert.equal(a.passed,true);assert.equal(a.checks.length,count);for(const item of a.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,false);assert.ok(item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);screenshotEvidence.push({directory,...item});}}
  for(const[label,id,text]of[['17-first-accepted','poll-vote-selection','已确认：投票'],['20-live-result','poll-total-12-104857600','11 人参与'],['40-multi-result','poll-total-12-209715200','6 人参与'],['47-multi-withdraw-result','poll-total-12-209715200','5 人参与'],['63-unrelated-draft','','Poll_vote_unrelated']])assert.ok((await layoutFile(poll,label)).some(n=>(!id||n.id===id)&&n.text===text));
  assert.equal((await layoutFile(poll,'56-background-cancelled')).some(n=>n.id==='poll-vote-question'),false);
  assert.ok((await layoutFile(block,'16-sent-block')).some(n=>n.id==='message-text-1-1049624576-code-language-0'&&n.text==='ts'));
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
