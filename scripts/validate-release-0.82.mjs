import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.82.0',root='dist/runtime-tests',names=['block-code','inline-code','text-styles','message-read-date','music-privacy','native-tdlib'],counts=[11,8,12,8,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final${['block-code','inline-code'].includes(n)?'-run2':''}`),[block,inline,text,date,,native]=dirs;
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:83,coreCount:946,schemaSites:292,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===5?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Whole-input single-line Pre/PreCode code block with explicit language, local style conflict/clear, native labelled monospace card, synthetic send/edit and independent cloud draft. Partial/multiline UTF16 selection, language update and multi-block partition core-tested only. Existing inline/four styles, read-date, music privacy and real local TDLib regressions. No real server formatting, microphone/clipboard, ARM64 or physical-device run.',
 extra:{blockCodeNativeTested:true,multilineBlockNativeTested:false,selectedSubrangeNativeTested:false,syntaxHighlightingImplemented:false,nativeTdlibProbeTested:true,realAuthenticationTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  for(const directory of [block,inline]){const a=await jsonFile(`${directory}/capture-audit.json`);assert.equal(a.passed,true);assert.equal(a.checks.length,2);for(const item of a.checks){assert.equal(item.expectedBlack,false);assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);assert.ok(item.bright/item.samples>=0.9);screenshotEvidence.push({directory,...item});}}
  for(const[directory,file,key]of[[inline,'inline-glyph-comparison.json','sourceHashes'],[text,'comparison.json','screenshotHashes']]){const c=await jsonFile(`${directory}/${file}`);assert.equal(c.identicalText,true);assert.equal(c.differentGlyphMasks,true);assert.ok(c.changedPixelRatio>0.005);for(const[f,h]of Object.entries(c[key]))assert.equal(sha256(await readFile(`${directory}/${f}`)),h);}
  for(const[label,id,value]of[['09-block-preview','composer-format-preview-code-language-0','ts'],['16-sent-block','message-text-1-1049624576-code-language-0','ts'],['20-edit-format','composer-format-language','ts'],['37-restored-block','composer-format-preview-code-language-0','代码块'],['43-other-preserved','','Block_unrelated_draft']])assert.ok((await layoutFile(block,label)).some(n=>(!id||n.id===id)&&n.text===value));
  assert.equal((await layoutFile(block,'39-cleared-draft')).some(n=>n.id==='composer-format-preview-code-body-0'),false);
  assert.ok((await layoutFile(date,'05-read-result')).some(n=>n.id==='message-read-date-result'&&/本地时间$/.test(n.text)));
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
