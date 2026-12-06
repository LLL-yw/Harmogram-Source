import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.81.0',root='dist/runtime-tests',names=['message-read-date','inline-code','forward-options','music-privacy','native-tdlib'],counts=[8,8,15,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final`),[date,code,forward,,native]=dirs;
const priorPath=`${root}/Harmogram-0.80.0-validation.json`,prior=await jsonFile(priorPath);assert.equal(prior.coreTests.passed,914);assert.equal(prior.runtimeChecks.total,61);
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:82,coreCount:931,schemaSites:289,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===4?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Private outgoing synthetic read-date detail/refresh/exact-message return/reopen, explicitly demo time and two preserved drafts; incoming and Saved Messages hide capability. Unread/too-old/both privacy outcomes, invalid timestamps, fresh exact chat/message/capability recheck, delete/close/background-and-resume races core-tested only. Inline code conflict stays in its local panel and clears on successful change; forward options, music privacy and real local TDLib regressions. No real account/server receipt or privacy change, microphone/clipboard, ARM64 or physical-device run.',
 extra:{messageReadDateNativeTested:true,realServerReadDateTested:false,readDatePrivacyVariantsNativeTested:false,readDateBackgroundRaceNativeTested:false,voiceCaptureNativeTested:false,microphoneRecordingSaveNativePassed:false,clipboardAccessed:false,nativeTdlibProbeTested:true,realAuthenticationTested:false,priorFormatBaseline:{path:priorPath,sha256:sha256(await readFile(priorPath)),nativeChecks:61,scope:'Separate prior package checks, not counted in this release.'},pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  const glyphs=await jsonFile(`${code}/inline-glyph-comparison.json`);assert.equal(glyphs.identicalText,true);assert.equal(glyphs.differentGlyphMasks,true);assert.ok(glyphs.changedPixelRatio>0.005);for(const[file,hash]of Object.entries(glyphs.sourceHashes))assert.equal(sha256(await readFile(`${code}/${file}`)),hash);
  for(const[directory,count]of[[date,1],[code,2],[forward,3]]){const audit=await jsonFile(`${directory}/capture-audit.json`);assert.equal(audit.passed,true);assert.equal(audit.checks.length,count);for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,false);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);assert.ok(item.bright/item.samples>=0.9);screenshotEvidence.push({directory,...item});}}
  for(const label of ['05-read-result','07-refreshed','24-second-query'])assert.ok((await layoutFile(date,label)).some(n=>n.id==='message-read-date-result'&&/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} · 本地时间$/.test(n.text)));
  assert.ok((await layoutFile(date,'05-read-result')).some(n=>n.id==='message-read-date-scope'&&n.text==='离线演示 · 已读时间为合成数据'));
  for(const label of ['13-incoming-menu','19-self-menu'])assert.equal((await layoutFile(date,label)).some(n=>n.id==='message-read-date-open'),false);
  assert.ok((await layoutFile(date,'28-saved-preserved')).some(n=>n.type==='TextArea'&&n.text==='Read_date_saved_draft'));
  assert.ok((await layoutFile(code,'11-code-protected')).some(n=>n.id==='composer-format-error'&&/代码文字不能叠加/.test(n.text)));
  assert.equal((await layoutFile(code,'13-clear')).some(n=>n.id==='composer-format-error'),false);
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
