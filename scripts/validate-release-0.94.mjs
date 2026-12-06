import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.94.0',root='dist/runtime-tests',names=['poll-voter-profile','poll-voters','poll-quiz-creation','poll-creation','composer-format-layout','music-privacy','native-tdlib'],counts=[8,12,14,16,7,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final`),[profile,voters,quiz,ordinary,layout,,native]=dirs;
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:95,coreCount:1128,schemaSites:337,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===6?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Explicit public-voter user profile navigation: loaded exact user ID, fresh poll permission/source recheck, existing synthetic verification/scam/fake labels, local vote time display, close/reopen clears voter selection, two drafts. Authority/late/deletion/background and exclusive-operation races model-tested only. Public voter pagination, single-answer immutable quiz creation/actual vote, ordinary creation/vote/owner close, bounded preview and music privacy/local real TDLib regressions. No automatic contacts/chat/message actions in profile test, real Telegram account/server, microphone/clipboard, ARM64 or physical-device runtime.',
 extra:{promotionDeferred:!process.argv.includes('--reviewed'),promotionDeferralReason:process.argv.includes('--reviewed')?'':'Profile identity/warning, quiz and layout screenshots require actual visual review.',pollVoterProfileNativeTested:true,pollVoterProfilePermissionRevocationNativeTested:false,quizCreationNativeTested:true,quizCreationServerAnswerVerified:false,screenReaderTested:false,nativeTdlibProbeTested:true,realAuthenticationTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  for(const[directory,count]of[[profile,3],[voters,3],[quiz,4],[ordinary,3],[layout,4]]){const a=await jsonFile(`${directory}/capture-audit.json`);assert.equal(a.passed,true);assert.equal(a.checks.length,count);for(const item of a.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,false);assert.ok(item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);screenshotEvidence.push({directory,...item});}}
  const loaded=await layoutFile(profile,'11-loaded');assert.equal(loaded.filter(n=>/^poll-voter-date-user:(1001|1002)$/.test(n.id||'')&&/^投票时间：\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(n.text)).length,2);
  const first=await layoutFile(profile,'14-first-identity');assert.ok(first.some(n=>n.text==='@alice_demo'));assert.ok(first.some(n=>n.id==='peer-verified'));
  const second=await layoutFile(profile,'23-second-identity');assert.ok(second.some(n=>n.text==='@bob_demo'));assert.ok(second.some(n=>n.id==='peer-scam'));assert.ok(second.some(n=>n.id==='peer-fake'));
  assert.ok((await layoutFile(profile,'25-source-restored')).some(n=>n.type==='TextArea'&&n.text==='Voter_profile_source'));assert.ok((await layoutFile(profile,'29-other-preserved')).some(n=>n.type==='TextArea'&&n.text==='Voter_profile_other'));
  assert.ok((await layoutFile(quiz,'41-created')).some(n=>n.id==='poll-create-created'&&/正确答案以发送完成后的更新为准/.test(n.text)));
  assert.ok((await layoutFile(quiz,'54-result')).some(n=>n.id==='poll-explanation-8-1049624576'&&n.text==='解析：ArkUI explanation'));
  assert.ok((await layoutFile(ordinary,'57-ended')).some(n=>n.id==='poll-close-accepted'));
  assert.ok((await layoutFile(layout,'17-expanded-source')).some(n=>n.id==='composer-send'&&n.visible==='true'&&n.enabled==='true'));
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
