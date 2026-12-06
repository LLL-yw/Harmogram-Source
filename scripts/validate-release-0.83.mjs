import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.83.0',root='dist/runtime-tests',names=['poll-readonly','topic-search','forward-options','music-privacy','native-tdlib'],counts=[11,9,15,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final`),[poll,,, ,native]=dirs;
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:84,coreCount:966,schemaSites:302,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===4?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Synthetic read-only anonymous hidden poll, visible public multiple-choice poll with server option order/exact non-normalized percentages and independent participant total, closed quiz with returned correct answer/explanation; inert option tap, question search/page/focus and two drafts. Live updatePoll overlays, int64, malformed data, forwarded copies, history/search/forum races core-tested only. Topic search, forward options, music privacy and real local TDLib regressions. No vote/retract/create/close API, real account/server results, microphone/clipboard, ARM64 or physical-device run.',
 extra:{pollReadOnlyNativeTested:true,pollVotingImplemented:false,pollLiveUpdateNativeTested:false,pollForumNativeTested:false,nativeTdlibProbeTested:true,realAuthenticationTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  const audit=await jsonFile(`${poll}/capture-audit.json`);assert.equal(audit.passed,true);assert.equal(audit.checks.length,3);for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,false);assert.ok(item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${poll}/${item.file}`)),item.sha256);screenshotEvidence.push({directory:poll,...item});}
  assert.ok((await layoutFile(poll,'09-multiple')).some(n=>n.id==='poll-percent-12-209715200-0'&&n.text==='67%'));
  assert.equal((await layoutFile(poll,'10-hidden')).some(n=>n.id?.startsWith('poll-percent-12-104857600-')),false);
  assert.ok((await layoutFile(poll,'08-quiz')).some(n=>n.id==='poll-explanation-12-314572800'&&/所有票数为合成/.test(n.text)));
  assert.ok((await layoutFile(poll,'26-source-preserved')).some(n=>n.type==='TextArea'&&n.text==='Poll_readonly_source'));
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
