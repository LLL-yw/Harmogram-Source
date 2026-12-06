import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.88.0',root='dist/runtime-tests',names=['block-quote','block-code','inline-code','poll-creation','poll-quiz','poll-closing','music-privacy','native-tdlib'],counts=[12,11,8,16,12,12,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final`),[quote,block,inline,creation,quiz,closing,,native]=dirs;
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:89,coreCount:1062,schemaSites:324,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===7?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Whole-input ordinary quote card with nested visual styles, same-range toggle/full clear, synthetic send/edit and independent normal/edit/cloud drafts, inline code inside and local block-code conflict recovery; partial/multiline/Unicode/links/mentions/invalid/nested incoming pre and secret/unknown guards core-tested only. Synthetic forwarded/copied poll ownership is core-tested; ordinary basic-group poll creation/vote/owned-close lifecycle, owned-closing permissions, block code, inline code with glyph comparison, immutable single quiz, music privacy and real local TDLib regressions. No expandable quote authoring/collapse, spoilers, real Telegram server, microphone/clipboard, physical device or ARM64 run.',
 extra:{blockQuoteNativeTested:true,pollCreationNativeTested:true,pollClosingNativeTested:true,forwardedPollOwnershipNativeTested:false,partialQuoteNativeTested:false,multilineQuoteNativeTested:false,expandableQuoteImplemented:false,pollQuizAnswerNativeTested:true,nativeTdlibProbeTested:true,realAuthenticationTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  for(const[directory,count]of[[quote,4],[block,2],[inline,2],[creation,3],[quiz,3],[closing,2]]){const a=await jsonFile(`${directory}/capture-audit.json`);assert.equal(a.passed,true);assert.equal(a.checks.length,count);for(const item of a.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,false);assert.ok(item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);screenshotEvidence.push({directory,...item});}}
  for(const[directory,file]of[[quote,'quote-glyph-comparison.json'],[inline,'inline-glyph-comparison.json']]){const glyph=await jsonFile(`${directory}/${file}`);assert.equal(glyph.identicalText,true);assert.equal(glyph.differentGlyphMasks,true);assert.ok(glyph.changedPixelRatio>0.005);for(const[f,h]of Object.entries(glyph.sourceHashes))assert.equal(sha256(await readFile(`${directory}/${f}`)),h);}
  for(const[label,id,text]of[['07-preview','composer-format-preview-quote-body-0','Quote_native_01'],['17-sent-quote','message-text-1-1049624576-quote-body-0','Quote_native_01'],['35-restored-quote','composer-format-preview-quote-body-0','Quote_pending_draft'],['45-other-preserved','','Quote_other_draft']])assert.ok((await layoutFile(quote,label)).some(n=>(!id||n.id===id)&&n.text===text));
  assert.equal((await layoutFile(quote,'25-edited')).some(n=>n.id==='message-text-1-1049624576-quote-label-0'),false);
  assert.equal((await layoutFile(quote,'41-error-cleared')).some(n=>n.id==='composer-format-error'||n.id==='composer-format-preview-quote-body-0'),false);
  assert.ok((await layoutFile(creation,'57-ended')).some(n=>n.id==='poll-close-accepted'));
  assert.ok((await layoutFile(creation,'41-main-poll')).some(n=>n.id==='poll-total-8-1049624576'&&n.text==='0 人参与'));
  assert.ok((await layoutFile(closing,'24-accepted')).some(n=>n.id==='poll-close-accepted'));
  assert.ok((await layoutFile(block,'16-sent-block')).some(n=>n.id==='message-text-1-1049624576-code-language-0'&&n.text==='ts'));
  assert.ok((await layoutFile(quiz,'30-already-answered')).some(n=>n.id==='poll-vote-selection'&&n.text==='当前选择：Swing'));
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
