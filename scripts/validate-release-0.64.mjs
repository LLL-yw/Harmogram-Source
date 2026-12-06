import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
import { pngEvidence } from './png-evidence.mjs';
const version='0.64.0',root='dist/runtime-tests';
const topic=`${root}/topic-search-${version}-final`,senders=`${root}/search-senders-${version}-final`,media=`${root}/topic-attachments-${version}-final`,automatic=`${root}/automatic-privacy-${version}-final`,forum=`${root}/forum-reader-${version}-final`,native=`${root}/native-tdlib-${version}-final`;
const packagedTdlib=[],pngCaptureEvidence=[],screenshotEvidence=[];
await validateRelease({version,versionCode:65,coreCount:776,schemaSites:269,targets:['x86_64-demo','x86_64-tdlib','arm64'],
  runtime:[{key:'fixedTopicSearch',directory:topic,count:9,artifactTargets:['x86_64-demo','arm64']},{key:'senderSearchRegression',directory:senders,count:15,artifactTargets:['x86_64-demo','arm64']},{key:'topicAttachmentsRegression',directory:media,count:16,artifactTargets:['x86_64-demo','arm64']},{key:'automaticPrivacyRegression',directory:automatic,count:10,artifactTargets:['x86_64-demo','arm64']},{key:'readonlyTopicLinksRegression',directory:forum,count:10,artifactTargets:['x86_64-demo','arm64']},{key:'nativeTdlibRegression',directory:native,count:12,artifactTargets:['x86_64-tdlib','arm64']}],
  scope:'Synthetic fixed-topic message search with strict topic/page isolation, fresh same-topic history focus, cancellation, second-topic exclusion and main/topic/unrelated draft preservation. Sender, topic media/JPEG/H264/picker, automatic window and readonly link regressions. Real local TDLib lifecycle independently tested; no real Telegram account/network, complete historical index, secret chat or physical-device/ARM64 run.',
  extra:{nativeTdlibProbeTested:true,realAuthenticationTested:false,fixedTopicSearchNativeTested:true,packagedTdlib,pngCaptureEvidence,screenshotEvidence},
  verify:async()=>{
    for(const directory of [topic,senders,media,automatic,forum,native])for(const capture of await pngEvidence(directory))pngCaptureEvidence.push({directory,...capture});
    for(const target of ['x86_64-tdlib','arm64']){const manifest=await jsonFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);assert.equal(manifest.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);packagedTdlib.push({target,...manifest.tdlibAudit});}
    const audit=await jsonFile(`${automatic}/capture-audit.json`);assert.equal(audit.passed,true);assert.equal(audit.checks.length,7);for(const item of audit.checks){assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${automatic}/${item.file}`)),item.sha256);if(item.expectedBlack)assert.equal(item.black,item.samples);else assert.ok(item.bright/item.samples>=0.90);screenshotEvidence.push(item);}
    const scope=await layoutFile(topic,'16-scope');assert.ok(scope.some(n=>n.id==='search-scope'&&n.text==='当前话题：界面设计'));assert.ok(!scope.some(n=>n.id==='search-toggle-scope'||n.id==='search-mode-chats'));
    assert.ok((await layoutFile(topic,'23-first-page')).some(n=>n.id==='message-search-count'&&/^2 条已加载.*45 条/.test(n.text)));
    assert.ok((await layoutFile(topic,'30-focused')).some(n=>n.id==='forum-focused'&&n.visible==='true'));
    assert.ok((await layoutFile(topic,'39-other-result')).some(n=>n.id==='search-result-11-83886080'));
    for(const [label,text] of [['28-draft','Topic_search_topic'],['45-main-draft','Topic_search_main'],['49-source-draft','Topic_search_source']])assert.ok((await layoutFile(topic,label)).some(n=>n.type==='TextArea'&&n.text===text));
    assert.ok((await layoutFile(senders,'28-anonymous-result')).some(n=>n.id==='search-result-2-104857600'));
    assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});
