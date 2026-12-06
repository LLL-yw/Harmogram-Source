import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
const directory = path.resolve(process.argv[2] || 'dist/runtime-tests/proxy-import-0.10.0-20261014-final');
const json = async name => JSON.parse((await readFile(path.join(directory, name), 'utf8')).replace(/^\uFEFF/, ''));
const report = await json('ui-checks.json');
const expected = process.argv[3] === 'paste' ? 5 : 13;
assert.equal(report.passed, true); assert.equal(report.total, expected); assert.equal(report.checks.length, expected);
assert.equal(report.realProxyTested, false); assert.equal(report.physicalQrRecognitionTested, false);
const evidenceHashes = {}, hash = bytes => createHash('sha256').update(bytes).digest('hex');
for (const check of report.checks) {
  assert.equal(check.passed, true); const bytes = await readFile(path.join(directory, check.evidence));
  assert.ok(bytes.length); evidenceHashes[check.evidence] = hash(bytes);
}
const artifacts = await json('tested-artifacts.json');
for (const artifact of artifacts) {
  const bytes = await readFile(path.resolve('dist', artifact.artifact)); assert.equal(hash(bytes), artifact.sha256); assert.equal(bytes.length, artifact.bytes);
  artifact.runtimeTested = artifact.artifact.includes('x86_64');
}
assert.equal((await readFile(path.join(directory, 'app-errors.log'), 'utf8')).trim(), '');
await writeFile(path.join(directory, 'validation.json'), JSON.stringify({ ...report, artifacts, evidenceHashes,
  logScope: 'Harmogram tag E/F only', validatedAtUtc: new Date().toISOString() }, null, 2));
console.log(`Passed ${expected} proxy ${expected === 5 ? 'paste' : 'import'} UI checks bound to final 0.10.0 packages. Real traffic and physical QR recognition remain untested.`);
