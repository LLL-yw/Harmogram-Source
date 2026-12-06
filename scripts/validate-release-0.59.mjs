import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
import { pngEvidence } from './png-evidence.mjs';
const root='dist/runtime-tests',version='0.59.0';
const search=`${root}/search-identities-${version}-final`,manager=`${root}/topic-manager-${version}-final`,media=`${root}/topic-attachments-${version}-final`,automatic=`${root}/automatic-privacy-${version}-final`,forum=`${root}/forum-reader-${version}-final`,native=`${root}/native-tdlib-${version}-final`;
const packagedTdlib=[],pngCaptureEvidence=[],screenshotEvidence=[];
await validateRelease({version,versionCode:60,coreCount:736,schemaSites:261,targets:['x86_64-demo','x86_64-tdlib','arm64'],
  runtime:[{key:'searchSourceIdentities',directory:search,count:13,artifactTargets:['x86_64-demo','arm64']},{key:'topicManagementStateRegression',directory:manager,count:17,artifactTargets:['x86_64-demo','arm64']},{key:'topicAttachmentsRegression',directory:media,count:16,artifactTargets:['x86_64-demo','arm64']},{key:'automaticPrivacyRegression',directory:automatic,count:10,artifactTargets:['x86_64-demo','arm64']},{key:'readonlyTopicLinksRegression',directory:forum,count:10,artifactTargets:['x86_64-demo','arm64']},{key:'nativeTdlibRegression',directory:native,count:12,artifactTargets:['x86_64-tdlib','arm64']}],
  scope:'Synthetic source-chat identities in message and chat discovery, real photo decode, warning/certification/private/basic-group isolation, public preview without joining and draft preservation. Management form labels now match rename/close/reopen readback. Synthetic media and actual JPEG/H264/picker regressions, automatic screen protection and readonly links. Real local TDLib lifecycle separately tested; no real Telegram identity/account/network or physical-device run.',
  extra:{nativeTdlibProbeTested:true,realAuthenticationTested:false,syntheticSearchIdentityNativeTested:true,managerReadbackLabelFixNativeTested:true,realTelegramIdentityVerified:false,packagedTdlib,pngCaptureEvidence,screenshotEvidence},
  verify:async()=>{
    for(const directory of [search,manager,media,automatic,forum,native])for(const capture of await pngEvidence(directory))pngCaptureEvidence.push({directory,...capture});
    for(const target of ['x86_64-tdlib','arm64']){const manifest=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(manifest.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);packagedTdlib.push({target,...manifest.tdlibAudit});}
    const audit=await jsonFile(`${automatic}/capture-audit.json`);assert.equal(audit.passed,true);assert.equal(audit.checks.length,7);for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${automatic}/${item.file}`)),item.sha256);if(item.expectedBlack)assert.equal(item.black,item.samples);else assert.ok(item.bright/item.samples>=0.90);screenshotEvidence.push(item);}
    assert.ok((await layoutFile(search,'13-message-identity')).some(n=>n.id==='search-chat-identity-10'&&n.text==='Telegram 标记：诈骗、假冒'));
    assert.ok((await layoutFile(search,'17-channel-identity')).some(n=>n.id==='search-chat-identity-5'&&n.text==='Telegram 已认证频道'));
    assert.ok((await layoutFile(search,'36-source-draft')).some(n=>n.type==='TextArea'&&n.text==='Search_identity_source'));
    assert.ok((await layoutFile(manager,'27-rename-done')).some(n=>n.id==='topic-manager-original'&&n.text==='Renamed_native_topic'));
    assert.ok((await layoutFile(manager,'35-close-done')).some(n=>n.id==='topic-manager-status'&&n.text==='当前已关闭'));
    assert.ok((await layoutFile(manager,'44-reopen-done')).some(n=>n.id==='topic-manager-status'&&n.text==='当前开放'));
    assert.ok((await layoutFile(media,'37-video-paused')).some(n=>n.id==='video-status'&&n.text.startsWith('已暂停')));
    assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});
