import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.85.0',root='dist/runtime-tests',names=['poll-closing','poll-voting','topic-search','music-privacy','native-tdlib'],counts=[12,16,9,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final`),[closing,voting,,,native]=dirs;
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:86,coreCount:1006,schemaSites:309,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===4?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Synthetic owned ordinary poll ending with fresh message-action permission, independent irreversible review, cancel/Home leave open, exact closed readback and duplicate lock, refresh and main-card read-only state, no incoming/ended close entry, two drafts. Quiz closing, permission loss/expiry/deletion/request-in-flight/background/error/late-readback fences core-tested only. Ordinary single/multi voting, topic search, music privacy and real local TDLib regressions. No poll creation/quiz answers/voter list, real account/server, microphone/clipboard, ARM64 or physical-device run.',
 extra:{pollClosingNativeTested:true,pollQuizClosingNativeTested:false,pollVotingNativeTested:true,pollCreationImplemented:false,nativeTdlibProbeTested:true,realAuthenticationTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  for(const[directory,count]of[[closing,2],[voting,3]]){const a=await jsonFile(`${directory}/capture-audit.json`);assert.equal(a.passed,true);assert.equal(a.checks.length,count);for(const item of a.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,false);assert.ok(item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);screenshotEvidence.push({directory,...item});}}
  assert.ok((await layoutFile(closing,'24-accepted')).some(n=>n.id==='poll-close-accepted'&&n.text==='投票已结束，关闭状态已回读确认'));
  assert.equal((await layoutFile(closing,'32-closed-menu')).some(n=>n.id==='message-poll-close-open'),false);
  assert.ok((await layoutFile(closing,'38-other-draft')).some(n=>n.type==='TextArea'&&n.text==='Close_poll_other'));
  assert.ok((await layoutFile(voting,'40-multi-result')).some(n=>n.id==='poll-total-12-209715200'&&n.text==='6 人参与'));
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
