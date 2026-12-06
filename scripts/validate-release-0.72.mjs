import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,jsonFile,layoutFile,sha256} from './release-validation.mjs';
import {pngEvidence} from './png-evidence.mjs';
const version='0.72.0',root='dist/runtime-tests',names=['media-progress-links','audio-timestamps','voice-timestamps','music-privacy','native-tdlib'],counts=[12,15,16,14,12],directories=names.map(n=>`${root}/${n}-${version}-final${n==='media-progress-links'?'-run2':''}`);
const [links,,voice,,native]=directories,priorPath=`${root}/Harmogram-0.71.0-validation.json`,prior=await jsonFile(priorPath);
assert.equal(prior.coreTests.passed,847);assert.equal(prior.runtimeChecks.total,112);
const pngCaptureEvidence=[],screenshotEvidence=[],packagedTdlib=[];
await validateRelease({version,versionCode:73,coreCount:858,schemaSites:280,targets:['x86_64-demo','x86_64-tdlib','arm64'],runtime:directories.map((directory,i)=>({key:names[i],directory,count:counts[i],artifactTargets:i===4?['x86_64-tdlib','arm64']:['x86_64-demo','arm64']})),
 scope:'Synthetic native audio/voice progress-link generation and preview at twelve, TDLib single timestamp link roundtrip, public/time/demo labels, collapse/voice unheard/protected refusal/source draft. Real AVPlayer and AVSession audio/voice/privacy regressions and real local TDLib lifecycle. Copy control checked but deliberately never clicked; actual clipboard write unverified. No real server/account link generation or private-chat access, microphone capture, browser dispatch, physical device or ARM64 execution.',
 extra:{nativeTdlibProbeTested:true,realAuthenticationTested:false,mediaProgressPreviewNativeTested:true,mediaProgressClipboardWriteNativeTested:false,privateProgressLinkNativeTested:false,voiceCaptureNativeTested:false,microphonePermissionNativeTested:false,realVoiceUploadTested:false,priorBaseline:{version:'0.71.0',path:priorPath,sha256:sha256(await readFile(priorPath)),nativeChecks:112,scope:'Historical baseline bound separately, not counted again.'},pngCaptureEvidence,screenshotEvidence,packagedTdlib},
 verify:async()=>{
  for(const directory of directories)for(const capture of await pngEvidence(directory))pngCaptureEvidence.push({directory,...capture});
  for(const [directory,count]of [[links,3],[voice,4]]){const audit=await jsonFile(`${directory}/capture-audit.json`);assert.equal(audit.passed,true);assert.equal(audit.checks.length,count);for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${directory}/${item.file}`)),item.sha256);if(item.expectedBlack)assert.equal(item.black,item.samples);else assert.ok(item.bright/item.samples>=0.90);screenshotEvidence.push({directory,...item});}}
  for(const target of ['x86_64-tdlib','arm64']){const m=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(m.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${m.logs}/packaged-libtdjson.so`)),m.tdlibAudit.sha256);packagedTdlib.push({target,...m.tdlibAudit});}
  for(const [label,url]of [['10-generated','https://t.me/media_demo/703?single&t=12'],['25-voice-preview','https://t.me/media_demo/801?single&t=12']])assert.ok((await layoutFile(links,label)).some(n=>n.id==='media-link-value'&&n.text===url));
  assert.ok(!(await layoutFile(links,'34-restricted')).some(n=>['media-link-create','media-link-value','media-link-copy'].includes(n.id)));
  assert.ok((await layoutFile(links,'27-voice-unheard')).some(n=>n.id==='voice-listened-201'&&n.text==='未收听'));
  assert.ok((await layoutFile(links,'37-draft')).some(n=>n.type==='TextArea'&&n.text==='Progress_link_source'));
  assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
 }
});
