import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.93.0',root='dist/runtime-tests',names=['poll-quiz-creation','poll-creation','poll-voters','composer-format-layout','poll-quiz','music-privacy','native-tdlib'],counts=[14,16,12,7,12,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final`),[quiz,ordinary,voters,layout,,,native]=dirs;
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:94,coreCount:1118,schemaSites:337,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===6?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Basic-group synthetic single-answer immutable quiz creation: correct answer required/uniquely marked, optional literal explanation, review/return-to-edit, cancel/reopen, generated-message status explicitly distinguishes server-answer proof. Actual new message hides answer before an explicit quiz vote; real synthetic readback reveals correct metadata/explanation, preserving two drafts. Unicode/line limits/option deletion/pending hidden metadata/contradictory returns/authority races model-tested only. Ordinary creation/vote/owner-close, public voters, bounded composer preview, existing quiz/music privacy/local real TDLib regressions. No real Telegram account/server, microphone/clipboard, ARM64 or physical-device runtime.',
 extra:{promotionDeferred:!process.argv.includes('--reviewed'),promotionDeferralReason:process.argv.includes('--reviewed')?'':'Quiz authoring/hidden/results and layout screenshots require actual visual review.',quizCreationNativeTested:true,quizCreationPublicNativeTested:false,quizCreationServerAnswerVerified:false,pollVotersNativeTested:true,composerFormatLayoutNativeTested:true,screenReaderTested:false,nativeTdlibProbeTested:true,realAuthenticationTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  for(const[directory,count]of[[quiz,4],[ordinary,3],[voters,3],[layout,4],[dirs[4],3]]){const a=await jsonFile(`${directory}/capture-audit.json`);assert.equal(a.passed,true);assert.equal(a.checks.length,count);for(const item of a.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,false);assert.ok(item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);screenshotEvidence.push({directory,...item});}}
  assert.ok((await layoutFile(quiz,'25-review')).some(n=>n.id==='poll-create-review-answer'&&n.text==='设置的正确答案：ArkUI'));
  assert.ok((await layoutFile(quiz,'41-created')).some(n=>n.id==='poll-create-created'&&/正确答案以发送完成后的更新为准/.test(n.text)));
  const hidden=await layoutFile(quiz,'44-hidden');assert.ok(hidden.some(n=>n.id==='poll-results-hidden-8-1049624576'));assert.equal(hidden.some(n=>n.id==='poll-explanation-8-1049624576'||n.text==='正确'),false);
  const result=await layoutFile(quiz,'54-result');assert.ok(result.some(n=>n.id==='poll-explanation-8-1049624576'&&n.text==='解析：ArkUI explanation'));assert.equal(result.filter(n=>n.text==='正确').length,1);
  assert.ok((await layoutFile(quiz,'55-source-draft')).some(n=>n.type==='TextArea'&&n.text==='Quiz_create_group'));assert.ok((await layoutFile(quiz,'59-other-preserved')).some(n=>n.type==='TextArea'&&n.text==='Quiz_create_other'));
  assert.ok((await layoutFile(ordinary,'57-ended')).some(n=>n.id==='poll-close-accepted'));
  assert.ok((await layoutFile(voters,'17-computer-chat')).some(n=>n.id==='poll-voter-name-chat:2'&&n.text));
  assert.ok((await layoutFile(layout,'17-expanded-source')).some(n=>n.id==='composer-send'&&n.visible==='true'&&n.enabled==='true'));
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
