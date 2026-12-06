import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.92.0',root='dist/runtime-tests',names=['composer-format-layout','expandable-authoring','block-quote','block-code','inline-code','music-privacy','native-tdlib'],counts=[7,14,12,11,8,14,12],dirs=names.map(n=>`${root}/${n}-${version}-final`),[layout,author,quote,block,inline,,native]=dirs;
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:93,coreCount:1100,schemaSites:334,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:dirs.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===6?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Composer format controls use soft inactive fills and explicit active styling. A 390-character wrapped plain/bold/expandable preview retains all source; its viewport is intrinsically measured at at most160vp relative to the46vp send action, and expanding the long quote keeps send visible. Closing preserves input and unrelated draft. Whole-input expandable authoring/send/edit, ordinary quote/block-code/inline and two glyph comparisons, music privacy and real local TDLib metadata/callback/close regressions. Partial-selection active styling, screen reader, small/landscape/tablet displays and real Telegram server/device untested.',
 extra:{promotionDeferred:!process.argv.includes('--reviewed'),promotionDeferralReason:process.argv.includes('--reviewed')?'':'Long preview layout, active styling and glyph screenshots require visual review.',composerFormatLayoutNativeTested:true,partialSelectionNativeTested:false,screenReaderTested:false,expandableQuoteAuthoringImplemented:true,nativeTdlibProbeTested:true,realAuthenticationTested:false,voiceCaptureNativeTested:false,clipboardAccessed:false,pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of dirs)for(const item of await pngEvidence(directory))pngCaptureEvidence.push({directory,...item});
  for(const[directory,count]of[[layout,4],[author,3],[quote,4],[block,2],[inline,2]]){const a=await jsonFile(`${directory}/capture-audit.json`);assert.equal(a.passed,true);assert.equal(a.checks.length,count);for(const item of a.checks){assert.equal(item.passed,true);assert.equal(item.expectedBlack,false);assert.ok(item.bright/item.samples>=0.9);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);screenshotEvidence.push({directory,...item});}}
  for(const[directory,file]of[[quote,'quote-glyph-comparison.json'],[inline,'inline-glyph-comparison.json']]){const glyph=await jsonFile(`${directory}/${file}`);assert.equal(glyph.identicalText,true);assert.equal(glyph.differentGlyphMasks,true);assert.ok(glyph.changedPixelRatio>0.005);for(const[f,h]of Object.entries(glyph.sourceHashes))assert.equal(sha256(await readFile(`${directory}/${f}`)),h);}
  const expanded=await layoutFile(layout,'17-expanded-source'),body=expanded.find(n=>n.id==='composer-format-preview-quote-body-0'),scroll=expanded.find(n=>n.id==='composer-format-preview-scroll'),send=expanded.find(n=>n.id==='composer-send');
  const height=node=>{const bounds=(node.origBounds||node.bounds).match(/-?\d+/g).map(Number);return bounds[3]-bounds[1];};
  assert.equal(body.text,'Long_preview_'.repeat(30));assert.ok(height(body)>height(scroll));assert.ok(height(scroll)<=height(send)*160/46+16);assert.equal(send.visible,'true');assert.equal(send.enabled,'true');
  assert.ok((await layoutFile(layout,'11-bold-active')).some(n=>n.id==='composer-format-bold'&&/4B7EE4$/i.test(n.backgroundColor)));
  assert.ok((await layoutFile(layout,'13-bold-inactive')).some(n=>n.id==='composer-format-bold'&&/EDF4FD$/i.test(n.backgroundColor)));
  assert.ok((await layoutFile(author,'23-sent')).some(n=>n.id==='message-text-1-1049624576-quote-toggle-0'&&n.text==='展开引用'));
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
