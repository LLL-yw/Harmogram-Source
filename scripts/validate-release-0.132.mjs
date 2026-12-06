import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, jsonFile, layoutFile, sha256 } from './release-validation.mjs';
import { pngEvidence } from './png-evidence.mjs';

const version = '0.132.0', root = 'dist/runtime-tests';
const groups = [
  ['login-preparation-demo', 12, ['login-preparation-overflow', 'login-preparation-valid-format']],
  ['login-preparation-tdlib', 11, ['login-preparation-overflow', 'login-preparation-valid-format']],
  ['login-codes', 16, ['code-info-countdown', 'code-resend-sms', 'code-resend-call']],
  ['native-tdlib', 12, ['native-tdlib-first-probe', 'native-tdlib-after-demo']]
];
const directory = name => `${root}/${name}-${version}-final`;
const sourceFile = `${root}/source-${version}-build.json`, source = await jsonFile(sourceFile);
const sourceCommit = 'b3a106b1e67665ef9d1054bd43d9d5951cca5bfc', ci = await jsonFile(`${root}/source-${version}-ci.json`);
const screenshots = [], artifactsSources = [];
await validateRelease({
  version, versionCode: 133, coreCount: 1749, schemaSites: 426, targets: ['x86_64-demo', 'x86_64-tdlib', 'arm64'],
  runtime: groups.map(([name, count]) => ({ key: name, directory: directory(name), count,
    artifactTargets: ['login-preparation-tdlib', 'native-tdlib'].includes(name) ? ['x86_64-tdlib', 'arm64'] : ['x86_64-demo', 'arm64'] })),
  scope: 'Local login preparation: exact decimal int32 API ID and complete hexadecimal API Hash validation before database key/client creation, independent local library availability, invalidation on input changes and blank cold launch. Synthetic offline messaging and full synthetic code-login regression; real unconfigured TDLib metadata/callback/close regression. All business and entered credentials synthetic. This version has 51 scoped native checks, not the prior version\'s 137 checks. Three unsigned source-bound SDK/HAP/ELF builds; no real authentication, Telegram network, account messaging, signing or physical/ARM runtime result.',
  extra: {
    promotionDeferred: !process.argv.includes('--reviewed'), sourceCommit, sourceTree: source.tree,
    sourceWorktreeSha256: source.worktreeSha256, sourceSnapshotSha256: sha256(await readFile(sourceFile)),
    sourceCi: { headSha: ci.headSha, conclusion: ci.conclusion, url: ci.url }, artifactSources: artifactsSources,
    loginPreparationImplemented: true, credentialsPersisted: false, realAuthenticationTested: false,
    serverSynchronizationTested: false, nativeTdlibProbeTested: true, screenshotEvidence: screenshots,
    nativeTabletLayoutTested: false, nativeFontScalingTested: false, voiceCaptureNativeTested: false, clipboardAccessed: false,
    failedTestHarnessAttempts: ['login-preparation-demo-0.132.0-failed-input-back', 'login-preparation-demo-0.132.0-failed-keyboard-covered']
  },
  verify: async () => {
    assert.equal(source.version, version); assert.equal(source.revision, sourceCommit); assert.equal(source.files.length, 867);
    assert.equal(source.worktreeSha256, sha256(Buffer.from(JSON.stringify(source.files))));
    assert.equal(ci.headSha, sourceCommit); assert.equal(ci.status, 'completed'); assert.equal(ci.conclusion, 'success');
    // Later acceptance-tool/documentation changes must not alter the frozen HAP inputs.
    const buildInputs = source.files.filter(v => /^(AppScope\/|entry\/)/.test(v.file) ||
      ['build-profile.json5', 'hvigorfile.ts', 'oh-package.json5', 'oh-package-lock.json5', 'scripts/build-hap.ps1', 'scripts/native-sources.json'].includes(v.file));
    assert.ok(buildInputs.length > 250);
    for (const item of buildInputs) assert.equal(sha256(await readFile(item.file)), item.sha256, `Build input changed: ${item.file}`);
    for (const target of ['x86_64-demo', 'x86_64-tdlib', 'arm64']) {
      const file = `dist/Harmogram-${version}-${target}-unsigned.manifest.json`, manifest = await jsonFile(file);
      assert.equal(manifest.sourceCommit, sourceCommit); assert.equal(manifest.sourceTree, source.tree);
      assert.equal(manifest.sourceWorktreeSha256, source.worktreeSha256); assert.equal(manifest.sourceSnapshot, sourceFile);
      artifactsSources.push({ target, sourceCommit, manifestSha256: sha256(await readFile(file)), artifactSha256: manifest.sha256 });
      if (target !== 'x86_64-demo') assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)), manifest.tdlibAudit.sha256);
    }
    assert.match(await readFile(`${root}/types-${version}.log`, 'utf8'), /tsc --project/);
    assert.match(await readFile(`${root}/project-${version}.log`, 'utf8'), /项目配置与入口、资源、native 类型包路径检查通过/);
    assert.match(await readFile(`${root}/schema-${version}.log`, 'utf8'), /426 production/);
    for (const [name, , labels] of groups) {
      const dir = directory(name), audit = await jsonFile(`${dir}/capture-audit.json`), pngs = await pngEvidence(dir);
      assert.equal(audit.passed, true); assert.deepEqual(audit.checks.map(v => v.file).sort(), labels.map(v => `${v}.png`).sort());
      assert.equal(pngs.length, labels.length);
      for (const item of audit.checks) {
        assert.equal(item.expectedBlack, false); assert.equal(item.passed, true); assert.ok(item.bright / item.samples >= 0.9);
        assert.equal(sha256(await readFile(`${dir}/${item.file}`)), item.sha256); screenshots.push({ directory: dir, ...item });
      }
    }
    assert.equal(screenshots.length, 9);
    for (const name of ['login-preparation-demo', 'login-preparation-tdlib']) {
      const get = async (label, id) => (await layoutFile(directory(name), label)).find(v => v.id === id);
      assert.equal((await get('05-overflow', 'login-preflight-api-id')).text, 'API ID 应为 1 至 2147483647 的十进制整数');
      assert.equal((await get('10-valid-format', 'login-preflight-api-id')).text, 'API ID 格式正确');
      assert.equal((await get('10-valid-format', 'login-preflight-api-hash')).text, 'API Hash 格式正确');
      assert.equal((await get('10-valid-format', 'login-preflight-scope')).text, '只检查本地格式与库是否存在，不保存凭据或发起登录。凭据有效性、网络与账号仍待验证。');
      assert.equal(await get('10-valid-format', 'native-probe-success'), undefined);
      assert.equal((await get('13-restarted', 'login-api-id')).text, ''); assert.equal((await get('13-restarted', 'login-api-hash')).text, '');
      assert.equal((await get('13-restarted', 'login-connect')).enabled, 'false');
    }
    const native = await layoutFile(directory('native-tdlib'), '19-final-result');
    assert.equal(native.find(v => v.id === 'native-probe-commit').text, 'c15d3f5a5de6e3ba5839822c451152e5e18bb700');
    if (process.argv.includes('--reviewed')) {
      const review = await jsonFile(`${root}/same-version-${version}-visual-review.json`);
      assert.equal(review.version, version); assert.equal(review.method, 'Actual view_image inspection in this conversation');
      assert.deepEqual(review.files.map(v => `${v.directory}/${v.file}`).sort(), screenshots.map(v => `${v.directory}/${v.file}`).sort());
      for (const item of review.files) assert.equal(sha256(await readFile(`${item.directory}/${item.file}`)), item.sha256);
    }
  }
});
