import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
const avatars='dist/runtime-tests/group-avatars-0.46.0-final', group='dist/runtime-tests/group-identity-0.46.0-final', native='dist/runtime-tests/native-tdlib-0.46.0-final';
const packagedTdlib=[];
const materialFile='dist/runtime-tests/glass-material-0.46.0.log', materialBytes=await readFile(materialFile);
assert.match(materialBytes.toString('utf8'), /nativeMaterial=true/);
await validateRelease({version:'0.46.0',versionCode:47,coreCount:574,schemaSites:228,targets:['x86_64-demo','x86_64-tdlib','arm64'],
  runtime:[{key:'groupAvatars',directory:avatars,count:13,artifactTargets:['x86_64-demo','arm64']},
    {key:'groupIdentityRegression',directory:group,count:9,artifactTargets:['x86_64-demo','arm64']},
    {key:'nativeTdlibRegression',directory:native,count:12,artifactTargets:['x86_64-tdlib','arm64']}],
  scope:'Synthetic group/channel avatar badges in main list, conversation title and redesigned group profile cards; warning/user/basic-group isolation and source draft; real local x86_64 TDLib lifecycle regression. No real account or physical-device material verification',
  extra:{device:'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',nativeTdlibProbeTested:true,realAuthenticationTested:false,groupListIdentityImplemented:true,groupPhotoDownloadImplemented:false,groupThirdPartyVerificationImplemented:false,glassMaterialCapability:{supported:true,file:materialFile,sha256:sha256(materialBytes),physicalLightEffectTested:false},packagedTdlib},
  verify:async()=>{
    for(const target of ['x86_64-tdlib','arm64']){
      const manifest=await jsonFile(`dist/Harmogram-0.46.0-${target}-unsigned.manifest.json`);
      assert.equal(manifest.tdlibAudit.exports.length,4);
      assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);
      packagedTdlib.push({target,...manifest.tdlibAudit});
    }
    assert.ok((await layoutFile(avatars,'09-channel-header')).some(n=>n.id==='group-avatar-badge-5'&&n.text==='✓'));
    assert.ok((await layoutFile(avatars,'17-warning-profile')).some(n=>n.id==='group-avatar-badge-10'&&n.text==='!'));
    assert.ok(!(await layoutFile(avatars,'24-user-header')).some(n=>n.id?.startsWith('group-avatar-badge-')));
    assert.ok((await layoutFile(avatars,'27-final-draft')).some(n=>n.type==='TextArea'&&n.text==='Group_avatar_draft'));
    assert.ok((await layoutFile(group,'19-final-draft')).some(n=>n.type==='TextArea'&&n.text==='Group_identity_draft'));
    assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});
