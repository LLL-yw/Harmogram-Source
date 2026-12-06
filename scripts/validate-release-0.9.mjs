import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const version = '0.9.0';
const paths = {
  settings: 'dist/runtime-tests/settings-0.9.0-20261014-final-run3/validation.json',
  attachments: 'dist/runtime-tests/attachments-0.9.0-20261014-final/validation.json',
  composer: 'dist/runtime-tests/composer-0.9.0-20261014-final/validation.json'
};
const json = async file => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
const manifests = await Promise.all(['x86_64-demo', 'arm64'].map(abi => json(`dist/Harmogram-${version}-${abi}-unsigned.manifest.json`)));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const artifacts = [];
for (const manifest of manifests) {
  const bytes = await readFile(`dist/${manifest.artifact}`);
  assert.equal(hash(bytes), manifest.sha256); assert.equal(bytes.length, manifest.bytes); assert.equal(manifest.signed, false);
  assert.equal(manifest.moduleJson.app.versionName, version);
  artifacts.push({ artifact: manifest.artifact, sha256: manifest.sha256, bytes: manifest.bytes,
    tdlibIncluded: manifest.tdlibIncluded, runtimeTested: manifest.abi === 'x86_64' });
}
const counts = {}, reportHashes = {};
for (const [name, file] of Object.entries(paths)) {
  const report = await json(file);
  assert.ok(report.checks.length > 0); assert.ok(report.checks.every(check => check.passed === true));
  for (const expected of artifacts) {
    const actual = report.artifacts.find(artifact => artifact.artifact === expected.artifact);
    assert.ok(actual); assert.equal(actual.sha256, expected.sha256); assert.equal(actual.bytes, expected.bytes);
    assert.equal(actual.runtimeTested, expected.runtimeTested);
  }
  counts[name] = report.checks.length; reportHashes[file] = hash(await readFile(file));
  const logPath = file.replace('validation.json', 'app-errors.log');
  assert.equal((await readFile(logPath, 'utf8')).trim(), '');
}
assert.deepEqual(counts, { settings: 19, attachments: 39, composer: 16 });
const coreLog = await readFile('dist/runtime-tests/core-0.9.0.log', 'utf8');
assert.match(coreLog, /tests 109/); assert.match(coreLog, /pass 109/); assert.match(coreLog, /fail 0/);
const output = `dist/runtime-tests/Harmogram-${version}-validation.json`;
await writeFile(output, JSON.stringify({ version, testedAtUtc: new Date().toISOString(), status: 'offline emulator validation passed',
  coreTests: { passed: 109, failed: 0, log: 'dist/runtime-tests/core-0.9.0.log', sha256: hash(Buffer.from(coreLog)) },
  tdlibSchemaSites: 110, runtimeChecks: { ...counts, total: Object.values(counts).reduce((total, value) => total + value, 0) },
  reportPaths: Object.values(paths), reportHashes, artifacts, realTelegramAccountTested: false, realProxyNetworkTested: false,
  arm64RuntimeTested: false, harmony61Tested: false, tabletTested: false,
  logScope: 'Harmogram tag E/F only', limits: 'Unsigned packages; synthetic Telegram messages/uploads and proxy latency; real native files and system pickers; protected/unknown outgoing sources are retained.' }, null, 2));
console.log(`Validated ${output}: 74 current-package runtime checks, 109 core tests. Real Telegram/proxy and ARM64 remain untested.`);
