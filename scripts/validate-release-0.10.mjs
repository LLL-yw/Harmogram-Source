import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const version = '0.10.0';
const paths = {
  proxyImport: 'dist/runtime-tests/proxy-import-0.10.0-20261014-final/validation.json',
  proxyPaste: 'dist/runtime-tests/proxy-paste-0.10.0-20261014-final/validation.json',
  settings: 'dist/runtime-tests/settings-0.10.0-20261014-final/validation.json',
  social: 'dist/runtime-tests/social-0.10.0-20261014-final/validation.json'
};
const json = async file => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const artifacts = [];
for (const target of ['x86_64-demo', 'arm64']) {
  const manifest = await json(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);
  const bytes = await readFile(`dist/${manifest.artifact}`);
  assert.equal(hash(bytes), manifest.sha256); assert.equal(bytes.length, manifest.bytes); assert.equal(manifest.moduleJson.app.versionName, version);
  artifacts.push({ artifact: manifest.artifact, sha256: manifest.sha256, bytes: manifest.bytes, tdlibIncluded: manifest.tdlibIncluded,
    signed: manifest.signed, runtimeTested: target === 'x86_64-demo' });
}
const counts = {}, reportHashes = {};
for (const [name, file] of Object.entries(paths)) {
  const report = await json(file); assert.ok(report.checks.length); assert.ok(report.checks.every(check => check.passed === true));
  for (const expected of artifacts) {
    const actual = report.artifacts.find(artifact => artifact.artifact === expected.artifact);
    assert.ok(actual); assert.equal(actual.sha256, expected.sha256); assert.equal(actual.bytes, expected.bytes); assert.equal(actual.runtimeTested, expected.runtimeTested);
  }
  counts[name] = report.checks.length; reportHashes[file] = hash(await readFile(file));
  assert.equal((await readFile(file.replace('validation.json', 'app-errors.log'), 'utf8')).trim(), '');
}
assert.deepEqual(counts, { proxyImport: 13, proxyPaste: 5, settings: 19, social: 27 });
const coreFile = 'dist/runtime-tests/core-0.10.0.log', coreLog = await readFile(coreFile, 'utf8');
assert.match(coreLog, /tests 123/); assert.match(coreLog, /pass 123/); assert.match(coreLog, /fail 0/);
const output = `dist/runtime-tests/Harmogram-${version}-validation.json`;
await writeFile(output, JSON.stringify({ version, testedAtUtc: new Date().toISOString(), status: 'offline implemented-flow checks passed; scanner album pending',
  coreTests: { passed: 123, failed: 0, log: coreFile, sha256: hash(Buffer.from(coreLog)) }, tdlibSchemaSites: 111,
  runtimeChecks: { ...counts, total: 64 }, runtimePendingChecks: 1,
  pendingReason: 'System scanner album UI did not open through automated taps on the restored emulator; excluded from passed checks',
  reportPaths: Object.values(paths), reportHashes, artifacts,
  device: 'Mate 90 Pro Max / HarmonyOS 7 / API 26 / x86_64 / HDC 127.0.0.1:5557 / 1320x2848',
  realTelegramAccountTested: false, realProxyNetworkTested: false, arm64RuntimeTested: false, physicalQrRecognitionTested: false,
  harmony61Tested: false, tabletTested: false, logScope: 'Harmogram tag E/F only',
  historicalBaseline: 'dist/runtime-tests/Harmogram-0.9.0-validation.json' }, null, 2));
console.log(`Validated ${output}: 64 current-package runtime checks, 1 pending scanner album check, 123 core tests. Real traffic, physical QR recognition and ARM64 remain untested.`);
