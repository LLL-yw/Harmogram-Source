import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
const native = 'dist/runtime-tests/native-tdlib-0.42.0-final', missing = 'dist/runtime-tests/native-unavailable-0.42.0-final', avatars = 'dist/runtime-tests/avatar-identity-0.42.0-final';
const commit = 'c15d3f5a5de6e3ba5839822c451152e5e18bb700';
const packagedTdlib = [];
const hostLog = 'dist/runtime-tests/native-lifecycle-0.42.log', hostBytes = await readFile(hostLog);
assert.equal((hostBytes.toString('utf8').match(/^PASS /gm) || []).length, 5);
assert.match(hostBytes.toString('utf8'), /All host native lifecycle checks passed/);
await validateRelease({ version: '0.42.0', versionCode: 43, coreCount: 519, schemaSites: 225,
  targets: ['x86_64-demo', 'x86_64-tdlib', 'arm64'],
  runtime: [
    { key: 'nativeTdlib', directory: native, count: 12, artifactTargets: ['x86_64-tdlib', 'arm64'] },
    { key: 'nativeUnavailable', directory: missing, count: 4, artifactTargets: ['x86_64-demo', 'arm64'] },
    { key: 'avatarRegression', directory: avatars, count: 10, artifactTargets: ['x86_64-demo', 'arm64'] }
  ],
  scope: 'Actual OHOS x86_64 TDLib 1.8.68 loaded and returned pinned metadata through the native bridge; three create/close cycles and synthetic demo transitions passed, plus missing-library fallback and avatar/draft regression',
  extra: { device: 'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',
    nativeTdlibProbeTested: true, nativeTdlibCommit: commit, nativeClientCycles: 3, loginParametersSentByProbe: false,
    realTelegramNetworkTested: false, realTelegramMessagingTested: false, packagedTdlib,
    hostNativeChecks: { passed: 5, log: hostLog, sha256: sha256(hostBytes), scope: 'Test-only N-API/TDLib shims on MSVC; separate from 26 native runtime checks' } },
  verify: async () => {
    for (const target of ['x86_64-tdlib', 'arm64']) {
      const manifest = await jsonFile(`dist/Harmogram-0.42.0-${target}-unsigned.manifest.json`), audit = manifest.tdlibAudit;
      assert.equal(audit.soname, 'libtdjson.so');
      assert.deepEqual(audit.exports, ['td_json_client_create', 'td_json_client_send', 'td_json_client_receive', 'td_json_client_destroy']);
      assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)), audit.sha256);
      assert.ok(audit.needed.length); assert.match(await readFile(audit.elfReport, 'utf8'), /\[libtdjson\.so\]/);
      packagedTdlib.push({ target, ...audit });
    }
    assert.equal((await jsonFile('dist/Harmogram-0.42.0-x86_64-demo-unsigned.manifest.json')).tdlibAudit, null);
    const source = await jsonFile('dist/native-provenance/tdlib-x86_64-0.42.0.json');
    assert.equal(source.tdlibCommit, commit); assert.equal(source.abi, 'x86_64'); assert.equal(source.target, 'x86_64-linux-ohos');
    assert.equal(sha256(await readFile('entry/libs/x86_64/libtdjson.so')), source.libraries.find(l => l.name === 'libtdjson.so').sha256.toLowerCase());
    assert.match(await readFile('dist/runtime-tests/native-x86-wrong-abi-refused.log', 'utf8'), /metadata must declare OHOS x86_64/);
    for (const label of ['03-first-result', '19-final-result']) {
      const nodes = await layoutFile(native, label);
      assert.ok(nodes.some(n => n.id === 'native-probe-success' && n.text === 'TDLib 1.8.68 · 本地回调与关闭通过'));
      assert.ok(nodes.some(n => n.id === 'native-probe-commit' && n.text === commit));
      assert.ok(!nodes.some(n => n.id === 'native-probe-error'));
    }
    assert.ok((await layoutFile(missing, '03-unavailable')).some(n => n.id === 'native-probe-error'));
    assert.ok(!(await layoutFile(missing, '03-unavailable')).some(n => n.id === 'native-probe-success'));
    assert.ok((await layoutFile(avatars, '30-final-draft')).some(n => n.type === 'TextArea' && n.text === 'Avatar_draft_stays'));
  }
});
