import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
import { pngEvidence } from './png-evidence.mjs';
const version='0.58.0',root='dist/runtime-tests';
const photo=`${root}/chat-photos-${version}-final`,media=`${root}/topic-attachments-${version}-final`,reply=`${root}/topic-replies-${version}-final`,automatic=`${root}/automatic-privacy-${version}-final`,forum=`${root}/forum-reader-${version}-final`,native=`${root}/native-tdlib-${version}-final`;
const packagedTdlib=[],pngCaptureEvidence=[],screenshotEvidence=[],avatarFileEvidence=[];
await validateRelease({version,versionCode:59,coreCount:724,schemaSites:253,targets:['x86_64-demo','x86_64-tdlib','arm64'],
  runtime:[{key:'chatPhotosAndIdentity',directory:photo,count:21,artifactTargets:['x86_64-demo','arm64']},{key:'topicAttachmentsRegression',directory:media,count:16,artifactTargets:['x86_64-demo','arm64']},{key:'topicRepliesRegression',directory:reply,count:14,artifactTargets:['x86_64-demo','arm64']},{key:'automaticPrivacyRegression',directory:automatic,count:10,artifactTargets:['x86_64-demo','arm64']},{key:'readonlyTopicLinksRegression',directory:forum,count:10,artifactTargets:['x86_64-demo','arm64']},{key:'nativeTdlibRegression',directory:native,count:12,artifactTargets:['x86_64-tdlib','arm64']}],
  scope:'Native group/channel photo decode callbacks, separate list/title/profile photos with warning/certification preserved, initials/user isolation and asset-matching sandbox hashes. Synthetic media uploads and text replies, actual JPEG/H264 playback/document picker and window/link regressions. Real local TDLib lifecycle separately tested. No real Telegram photo download/upload, actual certification or physical-device run.',
  extra:{nativeTdlibProbeTested:true,realAuthenticationTested:false,syntheticChatPhotosNativeTested:true,realChatPhotoDownloadTested:false,nativeTopicManagementRegressionThisRelease:false,packagedTdlib,pngCaptureEvidence,screenshotEvidence,avatarFileEvidence},
  verify:async()=>{
    for(const directory of [photo,media,reply,automatic,forum,native])for(const capture of await pngEvidence(directory))pngCaptureEvidence.push({directory,...capture});
    for(const target of ['x86_64-tdlib','arm64']){const manifest=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(manifest.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);packagedTdlib.push({target,...manifest.tdlibAudit});}
    const audit=await jsonFile(`${automatic}/capture-audit.json`);assert.equal(audit.passed,true);assert.equal(audit.checks.length,7);for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${automatic}/${item.file}`)),item.sha256);if(item.expectedBlack)assert.equal(item.black,item.samples);else assert.ok(item.bright/item.samples>=0.90);screenshotEvidence.push(item);}
    const originals={301:'photo-105.jpg',302:'photo-106.jpg'},files=await jsonFile(`${photo}/photo-files.json`);assert.equal(files.length,2);assert.deepEqual(files.map(f=>f.id).sort(),[301,302]);
    for(const entry of files){assert.equal(entry.raw,originals[entry.id]);assert.equal(entry.file,`chat-photo-${entry.id}.jpg`);const bytes=await readFile(`${photo}/${entry.file}`);assert.equal(bytes.length,entry.bytes);assert.equal(sha256(bytes),entry.sha256);assert.equal(entry.sha256,sha256(await readFile(`entry/src/main/resources/rawfile/media-demo/${originals[entry.id]}`)));avatarFileEvidence.push(entry);}
    assert.ok((await layoutFile(photo,'17-warning-profile-photo')).some(n=>n.id==='group-avatar-photo-ready-10'));
    assert.ok((await layoutFile(photo,'27-final-draft')).some(n=>n.type==='TextArea'&&n.text==='Group_avatar_draft'));
    assert.ok((await layoutFile(media,'25-photo-decoded')).some(n=>n.text==='图片已加载'));
    assert.ok((await layoutFile(media,'37-video-paused')).some(n=>n.id==='video-status'&&n.text.startsWith('已暂停')));
    assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});
