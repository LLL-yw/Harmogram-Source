import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
const account='dist/runtime-tests/account-logout-0.47.0-final', login='dist/runtime-tests/login-codes-0.47.0-final', native='dist/runtime-tests/native-tdlib-0.47.0-final';
const packagedTdlib=[];
await validateRelease({version:'0.47.0',versionCode:48,coreCount:590,schemaSites:232,targets:['x86_64-demo','x86_64-tdlib','arm64'],
  runtime:[{key:'accountLogoutDemo',directory:account,count:14,artifactTargets:['x86_64-demo','arm64']},
    {key:'loginCodeRegression',directory:login,count:16,artifactTargets:['x86_64-demo','arm64']},
    {key:'nativeTdlibRegression',directory:native,count:12,artifactTargets:['x86_64-tdlib','arm64']}],
  scope:'Synthetic account confirmation/cancel, logOut completion and cleanup, reconnect isolation and manual authorization refresh; login code regression and real local x86_64 TDLib lifecycle. No real account logout or cold-start account recovery tested',
  extra:{device:'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',nativeTdlibProbeTested:true,realAuthenticationTested:false,realAccountLogoutTested:false,coldStartAccountRecoveryTested:false,apiCredentialsPersisted:false,packagedTdlib},
  verify:async()=>{
    for(const target of ['x86_64-tdlib','arm64']){
      const manifest=await jsonFile(`dist/Harmogram-0.47.0-${target}-unsigned.manifest.json`);
      assert.equal(manifest.tdlibAudit.exports.length,4);
      assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)),manifest.tdlibAudit.sha256);
      packagedTdlib.push({target,...manifest.tdlibAudit});
    }
    assert.ok((await layoutFile(account,'10-confirmation')).some(n=>n.id==='account-confirm-name'&&n.text==='退出 我？'));
    assert.ok((await layoutFile(account,'17-kept-draft')).some(n=>n.type==='TextArea'&&n.text==='Logout_cancel_draft'));
    assert.ok((await layoutFile(account,'23-logged-out')).some(n=>n.id==='account-notice'&&n.text==='账号已退出，可返回登录页'));
    assert.ok((await layoutFile(account,'38-kept-phone')).some(n=>n.id==='auth-input'&&n.text==='+12025550123'));
    assert.ok((await layoutFile(login,'31-empty-phone')).some(n=>n.id==='auth-input'&&n.text===''));
    assert.ok((await layoutFile(native,'19-final-result')).some(n=>n.id==='native-probe-commit'&&n.text==='c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});
