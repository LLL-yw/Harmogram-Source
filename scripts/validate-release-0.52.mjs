import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
const topics='dist/runtime-tests/forum-topics-0.52.0-final', automatic='dist/runtime-tests/automatic-privacy-0.52.0-final', forum='dist/runtime-tests/forum-reader-0.52.0-final', native='dist/runtime-tests/native-tdlib-0.52.0-final';
const packagedTdlib=[], screenshotEvidence=[];
await validateRelease({version:'0.52.0',versionCode:53,coreCount:639,schemaSites:239,targets:['x86_64-demo','x86_64-tdlib','arm64'],
  runtime:[{key:'forumTopics',directory:topics,count:13,artifactTargets:['x86_64-demo','arm64']},
    {key:'automaticPrivacyRegression',directory:automatic,count:10,artifactTargets:['x86_64-demo','arm64']},
    {key:'forumReaderRegression',directory:forum,count:10,artifactTargets:['x86_64-demo','arm64']},
    {key:'nativeTdlibRegression',directory:native,count:12,artifactTargets:['x86_64-tdlib','arm64']}],
  scope:'Synthetic forum directory from group header, exact topic identity, cursor pagination, name query/clear and empty/closed topic reading; directory/query/two drafts retained. Automatic privacy, older topic links and real local TDLib lifecycle regressions. No topic sending/management, real server, protected forum or physical-device validation',
  extra:{nativeTdlibProbeTested:true,realAuthenticationTested:false,forumTopicsDirectoryImplemented:true,forumTopicSendingImplemented:false,protectedForumRuntimeTested:false,packagedTdlib,screenshotEvidence},
  verify:async()=>{
    for(const target of ['x86_64-tdlib','arm64']){const manifest=await jsonFile(`dist/Harmogram-0.52.0-${target}-unsigned.manifest.json`);assert.equal(manifest.tdlibAudit.exports.length,4);assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);packagedTdlib.push({target,...manifest.tdlibAudit});}
    const captures=await jsonFile(`${automatic}/capture-audit.json`);assert.equal(captures.passed,true);assert.equal(captures.checks.length,7);for(const item of captures.checks){assert.equal(item.passed,true);assert.equal(sha256(await readFile(`${automatic}/${item.file}`)),item.sha256);if(item.expectedBlack)assert.equal(item.black,item.samples);else assert.ok(item.bright/item.samples>=0.90);screenshotEvidence.push(item);}
    assert.ok((await layoutFile(topics,'16-all-topics')).some(n=>n.id==='topics-count'&&n.text==='已显示 35 个话题'));
    assert.ok((await layoutFile(topics,'25-search-result')).some(n=>n.id==='topics-name-102'&&n.text==='Topic_demo_03'));
    assert.ok((await layoutFile(topics,'38-closed-status')).some(n=>n.id==='forum-status'&&n.text==='该话题已关闭'));
    assert.ok((await layoutFile(topics,'41-main-draft')).some(n=>n.type==='TextArea'&&n.text==='Forum_main_draft'));
    assert.ok((await layoutFile(topics,'45-source-draft')).some(n=>n.type==='TextArea'&&n.text==='Topic_directory_source'));
    assert.ok((await layoutFile(automatic,'42-draft')).some(n=>n.type==='TextArea'&&n.text==='Automatic_privacy_draft'));
    assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});
