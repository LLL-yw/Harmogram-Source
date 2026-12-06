import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
const group='dist/runtime-tests/group-identity-0.45.0-final', native='dist/runtime-tests/native-tdlib-0.45.0-final';
const packagedTdlib=[];
await validateRelease({version:'0.45.0',versionCode:46,coreCount:571,schemaSites:228,targets:['x86_64-demo','x86_64-tdlib','arm64'],
  runtime:[{key:'groupIdentity',directory:group,count:9,artifactTargets:['x86_64-demo','arm64']},
    {key:'nativeTdlibRegression',directory:native,count:12,artifactTargets:['x86_64-tdlib','arm64']}],
  scope:'Synthetic group/channel profile verification and scam/fake warnings with precedence and draft isolation; real local x86_64 TDLib lifecycle regression; no real account or group identity verified',
  extra:{device:'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',nativeTdlibProbeTested:true,realAuthenticationTested:false,groupListIdentityImplemented:false,packagedTdlib},
  verify:async()=>{
    for(const target of ['x86_64-tdlib','arm64']){
      const manifest=await jsonFile(`dist/Harmogram-0.45.0-${target}-unsigned.manifest.json`);
      assert.equal(manifest.tdlibAudit.exports.length,4);
      assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);
      packagedTdlib.push({target,...manifest.tdlibAudit});
    }
    assert.ok((await layoutFile(group,'08-channel')).some(n=>n.id==='group-verified'&&n.text==='✓ Telegram 已认证频道'));
    assert.ok((await layoutFile(group,'12-warning')).some(n=>n.id==='group-fake'&&n.text==='Telegram 标记：假冒'));
    assert.ok(!(await layoutFile(group,'16-basic')).some(n=>['group-verified','group-scam','group-fake'].includes(n.id)));
    assert.ok((await layoutFile(group,'19-final-draft')).some(n=>n.type==='TextArea'&&n.text==='Group_identity_draft'));
    assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});
