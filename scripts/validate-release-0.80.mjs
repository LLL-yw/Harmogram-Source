import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.80.0',root='dist/runtime-tests',names=['inline-code','text-styles','forward-options','music-privacy','native-tdlib'],counts=[8,12,15,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final${n==='text-styles'?'-run2':''}`),[code,text,forward,,native]=dirs;
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:81,coreCount:914,schemaSites:287,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===4?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Inline Code replaces whole-input visual styles, rejects nesting, clears/toggles and survives cloud draft, synthetic send and edit readback. Partial UTF16 ranges/semantic overlap and exact payloads core-tested only. Existing four-style native render/send/edit/draft and glyph comparison, text/video/bulk forward options, music privacy and real local TDLib regressions. No microphone/clipboard capture, real Telegram account/network formatting, ARM64/physical-device run or block-code editor.',
 extra:{inlineCodeNativeTested:true,selectedSubrangeNativeTested:false,blockCodeEditingImplemented:false,microphoneRecordingSaveNativePassed:false,voiceCaptureNativeTested:false,clipboardAccessed:false,nativeTdlibProbeTested:true,realAuthenticationTested:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  const codeGlyphs=await jsonFile(`${code}/inline-glyph-comparison.json`);assert.equal(codeGlyphs.identicalText,true);assert.equal(codeGlyphs.differentGlyphMasks,true);assert.ok(codeGlyphs.changedPixelRatio>0.005);for(const[file,hash]of Object.entries(codeGlyphs.sourceHashes))assert.equal(sha256(await readFile(`${code}/${file}`)),hash);
  for(const[directory,count]of[[code,2],[forward,3]]){const audit=await jsonFile(`${directory}/capture-audit.json`);assert.equal(audit.passed,true);assert.equal(audit.checks.length,count);for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,false);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);assert.ok(item.bright/item.samples>=0.9);screenshotEvidence.push({directory,...item});}}
  const comparison=await jsonFile(`${text}/comparison.json`);assert.equal(comparison.identicalText,true);assert.equal(comparison.differentGlyphMasks,true);assert.ok(comparison.changedPixelRatio>0.005);for(const[file,hash]of Object.entries(comparison.screenshotHashes))assert.equal(sha256(await readFile(`${text}/${file}`)),hash);
  for(const[label,value]of[['09-code','已保留 1 项文字格式'],['24-restored-toggle','可选择部分文字或应用到全部输入'],['33-sent-code-restored','可选择部分文字或应用到全部输入']])assert.ok((await layoutFile(code,label)).some(n=>n.id==='composer-format-summary'&&n.text===value));
  assert.ok((await layoutFile(code,'39-other-preserved')).some(n=>n.type==='TextArea'&&n.text==='Inline_other_draft'));
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
