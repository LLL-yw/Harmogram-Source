import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
const version = '0.11.0';
const root = 'dist/runtime-tests';
const directories = {
  links: `${root}/links-0.11.0-20261015-final`,
  draft: `${root}/links-draft-0.11.0-20261015-final-run3`,
  matching: `${root}/links-matching-0.11.0-20261015-final`
};
const json = async file => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const artifacts = [];
for (const target of ['x86_64-demo', 'arm64']) {
  const manifest = await json(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);
  const bytes = await readFile(`dist/${manifest.artifact}`);
  assert.equal(hash(bytes), manifest.sha256); assert.equal(bytes.length, manifest.bytes);
  assert.equal(manifest.moduleJson.app.versionName, version); assert.equal(manifest.signed, false);
  assert.equal(manifest.tdlibIncluded, target === 'arm64');
  const ability = manifest.moduleJson.module.abilities.find(item => item.name === 'EntryAbility');
  assert.equal(ability.launchType, 'singleton');
  const uris = ability.skills.filter(skill => skill.actions.includes('ohos.want.action.viewData')).flatMap(skill => skill.uris);
  assert.ok(uris.some(uri => uri.scheme === 'tg'));
  for (const host of ['t.me', 'telegram.me', 'telegram.dog']) assert.ok(uris.some(uri => uri.scheme === 'https' && uri.host === host));
  artifacts.push({ artifact: manifest.artifact, sha256: manifest.sha256, bytes: manifest.bytes, signed: false,
    tdlibIncluded: manifest.tdlibIncluded, runtimeTested: target === 'x86_64-demo' });
}
const counts = {}, reportHashes = {};
for (const name of ['links', 'draft']) {
  const directory = directories[name], report = await json(`${directory}/ui-checks.json`);
  const expectedCount = name === 'links' ? 23 : 6;
  assert.equal(report.version, version); assert.equal(report.passed, true);
  assert.equal(report.total, expectedCount); assert.equal(report.checks.length, expectedCount);
  const evidenceHashes = {};
  for (const check of report.checks) {
    assert.equal(check.passed, true);
    assert.equal(path.basename(check.evidence), check.evidence);
    const bytes = await readFile(`${directory}/${check.evidence}`); assert.ok(bytes.length);
    evidenceHashes[check.evidence] = hash(bytes);
    if (check.comparedWith) {
      const other = await readFile(`${directory}/${check.comparedWith}`);
      assert.equal(bytes.toString().trim(), other.toString().trim());
      evidenceHashes[check.comparedWith] = hash(other);
    }
  }
  const tested = await json(`${directory}/tested-artifacts.json`);
  for (const artifact of artifacts) {
    const actual = tested.find(item => item.artifact === artifact.artifact);
    assert.ok(actual); assert.equal(actual.sha256, artifact.sha256); assert.equal(actual.bytes, artifact.bytes);
  }
  assert.equal((await readFile(`${directory}/app-errors.log`, 'utf8')).trim(), '');
  const output = `${directory}/validation.json`;
  await writeFile(output, JSON.stringify({ ...report, artifacts, evidenceHashes, logScope: 'Harmogram tag E/F only',
    validatedAtUtc: new Date().toISOString() }, null, 2));
  counts[name] = expectedCount; reportHashes[output] = hash(await readFile(output));
}
const matchingChecks = [], matchingEvidenceHashes = {};
for (const file of ['forged-host.log', 'unknown-scheme.log']) {
  const bytes = await readFile(`${directories.matching}/${file}`), output = bytes.toString();
  assert.match(output, /10103101/); assert.match(output, /Failed to find a matching application/);
  assert.doesNotMatch(output, /start ability successfully/);
  matchingChecks.push({ name: file === 'forged-host.log' ? 'Constrained implicit forged host fails system matching' :
    'Constrained implicit undeclared scheme fails system matching', passed: true, evidence: file });
  matchingEvidenceHashes[file] = hash(bytes);
}
const matchingFile = `${directories.matching}/validation.json`;
await writeFile(matchingFile, JSON.stringify({ version, checks: matchingChecks, total: 2, artifacts,
  evidenceHashes: matchingEvidenceHashes, validatedAtUtc: new Date().toISOString(),
  scope: 'aa start with bundle filter and no explicit ability; mismatched URI must not match Harmogram' }, null, 2));
counts.matching = 2; reportHashes[matchingFile] = hash(await readFile(matchingFile));
const coreFile = `${root}/core-${version}.log`, coreLog = await readFile(coreFile, 'utf8');
assert.match(coreLog, /tests 134/); assert.match(coreLog, /pass 134/); assert.match(coreLog, /fail 0/);
const result = { version, testedAtUtc: new Date().toISOString(), status: 'offline incoming-link checks passed',
  coreTests: { passed: 134, failed: 0, log: coreFile, sha256: hash(Buffer.from(coreLog)) }, tdlibSchemaSites: 111,
  runtimeChecks: { ...counts, total: 31 }, reportHashes, artifacts,
  device: 'Mate 90 Pro Max / HarmonyOS 7 / API 26 / x86_64 / HDC 127.0.0.1:5557 / 1320x2848',
  httpsDefaultHandlerTested: false, verifiedAppLinksConfigured: false, accountWaitRuntimeTested: false,
  realTelegramAccountTested: false, realProxyNetworkTested: false, arm64RuntimeTested: false,
  harmony61Tested: false, tabletTested: false, logScope: 'Harmogram tag E/F only',
  carriedPending: [{ name: 'System scanner album opening and physical QR recognition',
    status: 'not fixed or re-tested in 0.11.0', baseline: `${root}/social-0.10.0-20261014-final/validation.json` }],
  historicalBaseline: `${root}/Harmogram-0.10.0-validation.json` };
const output = `${root}/Harmogram-${version}-validation.json`;
await writeFile(output, JSON.stringify(result, null, 2));
console.log(`Validated ${output}: 134 core tests and 31 current-package runtime checks. Real account/network and ARM64 runtime remain untested.`);
