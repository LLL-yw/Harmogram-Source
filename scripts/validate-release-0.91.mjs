import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.91.0',root='dist/runtime-tests',names=['poll-voters','expandable-authoring','poll-voting','poll-quiz','poll-creation','music-privacy','native-tdlib'],counts=[12,14,16,12,16,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final`),[voters,author,,,,,native]=dirs;
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:92,coreCount:1100,schemaSites:334,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===6?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Read-only public synthetic poll voters with explicit option choice, original zero-based indices in server order, approximate totals, short-page continuation until empty, named user/chat identities, option switching, refresh/background clearing and two preserved drafts. Permission/live/deletion/auth races, duplicates, malformed pages, 200 identity/1000 returned row bounds core-tested only. Expandable authoring, regular/quiz vote and ordinary group creation/owner closing, music privacy and real local TDLib metadata/callback/close regressions. No real Telegram account/server, microphone/clipboard, ARM64 or physical-device runtime.',
 extra:{promotionDeferred:!process.argv.includes('--reviewed'),promotionDeferralReason:process.argv.includes('--reviewed')?'':'Voter identities and authoring screenshots require actual visual review.',pollVotersNativeTested:true,pollVotersPermissionRevocationNativeTested:false,expandableQuoteAuthoringImplemented:true,pollCreationNativeTested:true,nativeTdlibProbeTested:true,realAuthenticationTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  for(const directory of dirs.slice(0,5)){const a=await jsonFile(`${directory}/capture-audit.json`);assert.equal(a.passed,true);assert.equal(a.checks.length,3);for(const item of a.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,false);assert.ok(item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);screenshotEvidence.push({directory,...item});}}
  const initial=await layoutFile(voters,'13-options');assert.equal(initial.some(n=>(n.id||'').startsWith('poll-voter-name-')),false);assert.ok(initial.some(n=>n.id==='poll-voters-option-2'&&n.text==='电脑'));
  assert.ok((await layoutFile(voters,'17-computer-chat')).some(n=>n.id==='poll-voter-name-chat:2'&&n.text));
  assert.ok((await layoutFile(voters,'19-computer-end')).some(n=>n.id==='poll-voters-end'));
  assert.ok((await layoutFile(voters,'29-resume')).some(n=>n.type==='TextArea'&&n.text==='Voters_source_draft'));
  assert.ok((await layoutFile(voters,'37-other-preserved')).some(n=>n.type==='TextArea'&&n.text==='Voters_other_draft'));
  assert.ok((await layoutFile(author,'23-sent')).some(n=>n.id==='message-text-1-1049624576-quote-toggle-0'&&n.text==='展开引用'));
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
