import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
const directory = path.resolve(process.argv[2] || 'dist/runtime-tests/settings-0.9.0-20261014-final-run3');
const json = async name => JSON.parse((await readFile(path.join(directory, name), 'utf8')).replace(/^\uFEFF/, ''));
const report = await json('ui-checks.json');
assert.equal(report.passed, true); assert.equal(report.total, report.checks.length);
assert.equal(report.total, 19); assert.equal(report.realProxyTested, false); assert.equal(report.arm64RuntimeTested, false);
const evidenceHashes = {};
for (const check of report.checks) {
  assert.equal(check.passed, true, check.name);
  for (const name of [].concat(check.evidence)) {
    const bytes = await readFile(path.join(directory, name));
    assert.ok(bytes.length > 0, `Empty evidence: ${name}`);
    evidenceHashes[name] = createHash('sha256').update(bytes).digest('hex');
  }
}
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
assert.equal(hash(await readFile(path.join(directory, 'protected-before.txt'))), hash(await readFile(path.join(directory, 'protected-after.txt'))));
assert.equal((await readFile(path.join(directory, 'protected-after.txt'))).length, 129);
const baseline = await json('38-baseline-files.json'), held = await json('46-held-files.json'), after = await json('52-after-cleanup-files.json');
assert.ok(baseline.every(name => after.includes(name))); assert.equal(held.filter(name => !baseline.includes(name)).length, 1);
assert.ok(held.filter(name => !baseline.includes(name)).every(name => !after.includes(name)));
assert.equal((await readFile(path.join(directory, 'app-errors.log'), 'utf8')).trim(), '', 'Harmogram tag E/F log should be empty');
const artifacts = await json('tested-artifacts.json');
for (const artifact of artifacts) {
  const bytes = await readFile(path.resolve('dist', artifact.artifact));
  assert.equal(hash(bytes), artifact.sha256, 'Evidence must bind current package'); assert.equal(bytes.length, artifact.bytes);
  artifact.runtimeTested = artifact.artifact.includes('x86_64');
}
await writeFile(path.join(directory, 'validation.json'), JSON.stringify({ ...report, artifacts, evidenceHashes,
  logScope: 'Harmogram tag E/F only; this does not claim all system logs are empty', validatedAtUtc: new Date().toISOString() }, null, 2));
console.log(`Passed ${report.total} settings UI/file checks. Proxy traffic is synthetic; ARM64 and real networks are untested.`);
