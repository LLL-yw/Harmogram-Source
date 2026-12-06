import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
const login = 'dist/runtime-tests/login-codes-0.44.0-final', web = 'dist/runtime-tests/web-previews-0.44.0-final', native = 'dist/runtime-tests/native-tdlib-0.44.0-final';
const packagedTdlib = [];
await validateRelease({ version: '0.44.0', versionCode: 45, coreCount: 563, schemaSites: 228, targets: ['x86_64-demo', 'x86_64-tdlib', 'arm64'],
  runtime: [{ key: 'loginCodeDemo', directory: login, count: 16, artifactTargets: ['x86_64-demo', 'arm64'] },
    { key: 'webPreviewRegression', directory: web, count: 15, artifactTargets: ['x86_64-demo', 'arm64'] },
    { key: 'nativeTdlibRegression', directory: native, count: 12, artifactTargets: ['x86_64-tdlib', 'arm64'] }],
  scope: 'Explicit synthetic login code delivery/countdown/validation/refresh/resend/authorization and cancellation passed; web card regression and real local x86_64 TDLib lifecycle passed; no real account authentication attempted',
  extra: { device: 'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',
    nativeTdlibProbeTested: true, realAuthenticationTested: false, realSmsOrCallSent: false, firebaseVerificationImplemented: false, emailCodeResendImplemented: false, packagedTdlib },
  verify: async () => {
    for (const target of ['x86_64-tdlib', 'arm64']) {
      const manifest = await jsonFile(`dist/Harmogram-0.44.0-${target}-unsigned.manifest.json`); assert.equal(manifest.tdlibAudit.exports.length, 4);
      assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)), manifest.tdlibAudit.sha256); packagedTdlib.push({ target, ...manifest.tdlibAudit });
    }
    assert.ok((await layoutFile(login, '06-code-info')).some(n => n.id === 'auth-code-phone' && n.text === '号码：••••0123'));
    assert.ok((await layoutFile(login, '09-local-validation')).some(n => n.id === 'app-error-message' && n.text === '请输入 5 位数字验证码'));
    assert.ok((await layoutFile(login, '15-sms-method')).some(n => n.id === 'auth-code-delivery' && n.text === '当前方式：短信验证码'));
    assert.ok((await layoutFile(login, '23-call-method')).some(n => n.id === 'auth-code-next' && n.text === '暂无其他验证码方式'));
    assert.ok((await layoutFile(login, '31-empty-phone')).some(n => n.id === 'auth-input' && n.text === ''));
    assert.ok((await layoutFile(web, '34-original-draft')).some(n => n.type === 'TextArea' && n.text === 'Preview_draft_stays'));
    assert.ok((await layoutFile(native, '19-final-result')).some(n => n.id === 'native-probe-commit' && n.text === 'c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});
