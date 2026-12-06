import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, jsonFile, layoutFile, sha256 } from './release-validation.mjs';
import { pngEvidence } from './png-evidence.mjs';
const version = '0.133.0', root = 'dist/runtime-tests';
const groups = [
  ['login-parameters', 12, ['parameters-rejected', 'parameters-recovered-phone', 'parameters-final-welcome']],
  ['login-codes', 16, ['code-info-countdown', 'code-resend-sms', 'code-resend-call']],
  ['account-logout', 14, ['account-confirmation', 'account-logout-complete', 'authorization-state-refresh']],
  ['native-tdlib', 12, ['native-tdlib-first-probe', 'native-tdlib-after-demo']]
];
const directory = name => `${root}/${name}-${version}-final`;
const sourceFile = `${root}/source-${version}-build.json`, source = await jsonFile(sourceFile);
const sourceCommit = '9d52d87abaa1af8f039380f255781b7f26fc91a8', ci = await jsonFile(`${root}/source-${version}-ci.json`);
const screenshotEvidence = [], artifactSources = [];
await validateRelease({
  version, versionCode: 134, coreCount: 1776, schemaSites: 427, targets: ['x86_64-demo', 'x86_64-tdlib', 'arm64'],
  runtime: groups.map(([name, count]) => ({ key: name, directory: directory(name), count,
    artifactTargets: name === 'native-tdlib' ? ['x86_64-tdlib', 'arm64'] : ['x86_64-demo', 'arm64'] })),
  scope: 'Initialization recovery: preserve redacted rejection across same-state refresh, explicit fresh-state retry with a single flight, advance only on actual authorization updates, and cancellation/new-connection isolation. Timeout and ambiguous acknowledgement replay gates and precise races are core-only. Same-package synthetic code-login/account logout/disconnect and real unconfigured TDLib metadata/callback/close regressions. Three unsigned source-bound SDK/HAP/ELF builds. No configured native client, real account/network, physical/ARM runtime, microphone or clipboard result. Prior-version checks are not added to the 54 scoped checks of this version.',
  extra: { promotionDeferred: !process.argv.includes('--reviewed'), sourceCommit, sourceTree: source.tree,
    sourceWorktreeSha256: source.worktreeSha256, sourceSnapshotSha256: sha256(await readFile(sourceFile)),
    sourceCi: { headSha: ci.headSha, conclusion: ci.conclusion, url: ci.url }, artifactSources, screenshotEvidence,
    loginParametersRecoveryImplemented: true, replayAfterAmbiguousResultAllowed: false, preciseInitializationRacesNativeTested: false,
    nativeTdlibProbeTested: true, realAuthenticationTested: false, serverSynchronizationTested: false,
    nativeTabletLayoutTested: false, nativeFontScalingTested: false, voiceCaptureNativeTested: false, clipboardAccessed: false },
  verify: async () => {
    assert.equal(source.version, version); assert.equal(source.revision, sourceCommit); assert.equal(source.files.length, 873);
    assert.equal(source.worktreeSha256, sha256(Buffer.from(JSON.stringify(source.files))));
    assert.equal(ci.headSha, sourceCommit); assert.equal(ci.status, 'completed'); assert.equal(ci.conclusion, 'success');
    for (const item of source.files.filter(v => /^(AppScope\/|entry\/)/.test(v.file) ||
      ['build-profile.json5', 'hvigorfile.ts', 'oh-package.json5', 'oh-package-lock.json5', 'scripts/build-hap.ps1', 'scripts/native-sources.json'].includes(v.file))) {
      assert.equal(sha256(await readFile(item.file)), item.sha256, `Frozen build input changed: ${item.file}`);
    }
    for (const target of ['x86_64-demo', 'x86_64-tdlib', 'arm64']) {
      const file = `dist/Harmogram-${version}-${target}-unsigned.manifest.json`, manifest = await jsonFile(file);
      assert.equal(manifest.sourceCommit, sourceCommit); assert.equal(manifest.sourceTree, source.tree);
      assert.equal(manifest.sourceWorktreeSha256, source.worktreeSha256); assert.equal(manifest.sourceSnapshot, sourceFile);
      artifactSources.push({ target, sourceCommit, manifestSha256: sha256(await readFile(file)), artifactSha256: manifest.sha256 });
      if (target !== 'x86_64-demo') assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)), manifest.tdlibAudit.sha256);
    }
    assert.match(await readFile(`${root}/types-${version}.log`, 'utf8'), /tsc --project/);
    assert.match(await readFile(`${root}/project-${version}.log`, 'utf8'), /项目配置与入口、资源、native 类型包路径检查通过/);
    assert.match(await readFile(`${root}/schema-${version}.log`, 'utf8'), /427 production/);
    assert.match(await readFile(`${root}/login-parameters-0.132-before.log`, 'utf8'), /fail 2/);
    for (const [name, , labels] of groups) {
      const dir = directory(name), audit = await jsonFile(`${dir}/capture-audit.json`), pngs = await pngEvidence(dir);
      assert.equal(audit.passed, true); assert.deepEqual(audit.checks.map(v => v.file).sort(), labels.map(v => `${v}.png`).sort());
      assert.equal(pngs.length, labels.length);
      for (const item of audit.checks) {
        assert.equal(item.expectedBlack, false); assert.equal(item.passed, true); assert.ok(item.bright / item.samples >= 0.9);
        assert.equal(sha256(await readFile(`${dir}/${item.file}`)), item.sha256); screenshotEvidence.push({ directory: dir, ...item });
      }
    }
    assert.equal(screenshotEvidence.length, 11);
    const get = async (group, label, id) => (await layoutFile(directory(group), label)).find(v => v.id === id);
    for (const label of ['03-rejected', '05-error-preserved']) {
      assert.equal((await get('login-parameters', label, 'auth-parameters-error')).text, '初始化参数被拒绝。请检查设置后重试，或返回修改 API 凭据。');
      assert.equal((await get('login-parameters', label, 'auth-parameters-retry')).enabled, 'true');
    }
    for (const id of ['auth-parameters-retry', 'auth-refresh']) assert.equal((await get('login-parameters', '06-explicit-retry', id)).enabled, 'false');
    assert.equal((await get('login-parameters', '07-phone-ready', 'auth-input')).text, '');
    assert.equal(await get('login-parameters', '07-phone-ready', 'auth-parameters-error'), undefined);
    assert.equal((await get('native-tdlib', '19-final-result', 'native-probe-commit')).text, 'c15d3f5a5de6e3ba5839822c451152e5e18bb700');
    if (process.argv.includes('--reviewed')) {
      const review = await jsonFile(`${root}/same-version-${version}-visual-review.json`);
      assert.equal(review.version, version); assert.equal(review.method, 'Actual view_image inspection in this conversation');
      assert.deepEqual(review.files.map(v => `${v.directory}/${v.file}`).sort(), screenshotEvidence.map(v => `${v.directory}/${v.file}`).sort());
      for (const item of review.files) assert.equal(sha256(await readFile(`${item.directory}/${item.file}`)), item.sha256);
    }
  }
});
