import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.95.0',root='dist/runtime-tests',names=['poll-multiple-quiz','poll-quiz-creation','poll-creation','poll-voter-profile','composer-format-layout','poll-quiz','music-privacy','native-tdlib'],counts=[16,14,16,8,7,12,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final`),[multi,single,ordinary,profile,layout,,,native]=dirs;
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:96,coreCount:1144,schemaSites:337,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===7?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Synthetic immutable multiple-correct quiz creation/voting: independent correct markers0/2, downgrade-to-single clears plural answers for explicit reselection, authored private review/edit/cancel/reopen, generated-message status differs from server-answer proof, hidden actual message, two local choices can be cancelled, actual confirmed choices reveal two correct markers/100percent each for one distinct participant. No client grading claim. Single quiz/ordinary creation/vote/owner-close, voter profiles/warnings, bounded preview, existing quiz/music privacy/local real TDLib regressions. Invalid vectors, deletion/remapping, stale/live/partial readback/uncertain races model-tested only. No real Telegram account/server, microphone/clipboard, ARM64 or physical-device runtime.',
 extra:{promotionDeferred:!process.argv.includes('--reviewed'),promotionDeferralReason:process.argv.includes('--reviewed')?'':'Multiple quiz creation/hidden/results screenshots require actual visual review.',multipleQuizCreationNativeTested:true,multipleQuizVotingNativeTested:true,quizCreationServerAnswerVerified:false,quizGradingImplemented:false,pollVoterProfileNativeTested:true,screenReaderTested:false,nativeTdlibProbeTested:true,realAuthenticationTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  if(process.argv.includes('--reviewed')){
    const proof=await jsonFile(`${root}/multiple-quiz-0.95.0-visual-review.json`);
    assert.equal(proof.version,version);assert.equal(proof.method,'Actual view_image inspection in this conversation');
    const expected=['multiple-quiz-review.png','multiple-quiz-generated.png','multiple-quiz-hidden.png','multiple-quiz-results.png'];
    assert.deepEqual(proof.files.map(item=>item.file).sort(),expected.sort());
    for(const item of proof.files)assert.equal(sha256(await readFile(`${multi}/${item.file}`)),item.sha256,'The inspected image changed; repeat actual visual review before recording');
  }
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  for(const[directory,count]of[[multi,4],[single,4],[ordinary,3],[profile,3],[layout,4],[dirs[5],3]]){const a=await jsonFile(`${directory}/capture-audit.json`);assert.equal(a.passed,true);assert.equal(a.checks.length,count);for(const item of a.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,false);assert.ok(item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);screenshotEvidence.push({directory,...item});}}
  const review=await layoutFile(multi,'30-review');assert.ok(review.some(n=>n.id==='poll-create-review-answer'&&n.text==='设置的正确答案：ArkUI、ArkTS'));assert.ok(review.some(n=>n.id==='poll-create-review-settings'&&n.text==='匿名 · 多选测验 · 提交后不可改票'));
  const hidden=await layoutFile(multi,'48-hidden');assert.ok(hidden.some(n=>n.id==='poll-results-hidden-8-1049624576'));assert.equal(hidden.some(n=>n.text==='正确'||n.id==='poll-explanation-8-1049624576'),false);
  const accepted=await layoutFile(multi,'65-accepted');assert.ok(accepted.some(n=>n.id==='poll-vote-selection'&&n.text==='已确认：ArkUI、ArkTS'));assert.equal(accepted.some(n=>n.id==='poll-vote-retract'),false);
  const result=await layoutFile(multi,'68-results');assert.equal(result.filter(n=>n.text==='正确').length,2);assert.ok(result.some(n=>n.id==='poll-total-8-1049624576'&&n.text==='1 人参与'));assert.equal(result.filter(n=>['poll-percent-8-1049624576-0','poll-percent-8-1049624576-2'].includes(n.id)&&n.text==='100%').length,2);
  assert.ok((await layoutFile(multi,'69-source-draft')).some(n=>n.type==='TextArea'&&n.text==='Multi_quiz_group'));assert.ok((await layoutFile(multi,'73-other-preserved')).some(n=>n.type==='TextArea'&&n.text==='Multi_quiz_other'));
  assert.ok((await layoutFile(single,'54-result')).some(n=>n.id==='poll-explanation-8-1049624576'&&n.text==='解析：ArkUI explanation'));
  assert.ok((await layoutFile(ordinary,'57-ended')).some(n=>n.id==='poll-close-accepted'));
  assert.ok((await layoutFile(profile,'23-second-identity')).some(n=>n.id==='peer-scam'));
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
