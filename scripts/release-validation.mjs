import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
export const jsonFile = async file => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export function walkLayout(node) { return [node.attributes, ...(node.children || []).flatMap(walkLayout)].filter(Boolean); }
export const layoutFile = async (directory, file) => walkLayout(await jsonFile(`${directory}/${file}.json`));
export const nodeText = async (directory, file, id) => (await layoutFile(directory, file)).find(node => node.id === id)?.text || '';
export async function validateRelease(config) {
  const artifacts = [], reportHashes = {}, counts = {};
  const targets = config.targets || ['x86_64-demo', 'arm64'];
  assert.ok(targets.length && new Set(targets).size === targets.length);
  for (const target of targets) {
    assert.ok(['x86_64-demo', 'x86_64-tdlib', 'arm64'].includes(target));
    const manifest = await jsonFile(`dist/Harmogram-${config.version}-${target}-unsigned.manifest.json`);
    const bytes = await readFile(`dist/${manifest.artifact}`);
    assert.equal(sha256(bytes), manifest.sha256); assert.equal(bytes.length, manifest.bytes);
    assert.equal(manifest.moduleJson.app.versionName, config.version); assert.equal(manifest.moduleJson.app.versionCode, config.versionCode);
    assert.equal(manifest.signed, false); assert.equal(manifest.tdlibIncluded, target !== 'x86_64-demo');
    assert.equal(manifest.abi, target === 'arm64' ? 'arm64-v8a' : 'x86_64');
    assert.match(await readFile(`${manifest.logs}/hvigor.log`, 'utf8'), /BUILD SUCCESSFUL/);
    artifacts.push({ target, artifact: manifest.artifact, sha256: manifest.sha256, bytes: manifest.bytes, signed: false,
      tdlibIncluded: manifest.tdlibIncluded, runtimeTested: target !== 'arm64', buildLogs: manifest.logs });
  }
  const coreFile = config.coreLog || `dist/runtime-tests/core-${config.version}.log`, coreBytes = await readFile(coreFile);
  assert.match(coreBytes.toString('utf8'), new RegExp(`tests ${config.coreCount}\\b`));
  assert.match(coreBytes.toString('utf8'), new RegExp(`pass ${config.coreCount}\\b`));
  assert.match(coreBytes.toString('utf8'), /fail 0\b/);
  const prepared = [];
  for (const item of config.runtime) {
    const report = await jsonFile(`${item.directory}/ui-checks.json`);
    assert.equal(report.version, config.version); assert.equal(report.passed, true);
    assert.equal(report.total, item.count); assert.equal(report.checks.length, item.count);
    assert.equal(new Set(report.checks.map(check => check.name)).size, item.count);
    const evidenceHashes = {};
    for (const check of report.checks) {
      assert.equal(check.passed, true); assert.equal(path.basename(check.evidence), check.evidence);
      const bytes = await readFile(`${item.directory}/${check.evidence}`); assert.ok(bytes.length);
      evidenceHashes[check.evidence] = sha256(bytes); if (check.sha256) assert.equal(check.sha256, sha256(bytes));
      if (check.comparedWith) {
        assert.equal(path.basename(check.comparedWith), check.comparedWith);
        evidenceHashes[check.comparedWith] = sha256(await readFile(`${item.directory}/${check.comparedWith}`));
      }
    }
    const reportTargets = item.artifactTargets || targets;
    assert.ok(reportTargets.length && reportTargets.every(target => targets.includes(target)));
    for (const artifact of artifacts.filter(value => reportTargets.includes(value.target))) {
      const tested = (await jsonFile(`${item.directory}/tested-artifacts.json`)).find(value => value.artifact === artifact.artifact);
      assert.ok(tested); assert.equal(tested.sha256, artifact.sha256); assert.equal(tested.bytes, artifact.bytes);
    }
    assert.equal((await readFile(`${item.directory}/app-errors.log`, 'utf8')).trim(), '');
    counts[item.key] = report.total; prepared.push({ item, report, evidenceHashes });
  }
  if (config.verify) await config.verify();
  for (const { item, report, evidenceHashes } of prepared) {
    const file = `${item.directory}/validation.json`;
    await writeFile(file, JSON.stringify({ ...report, artifacts, evidenceHashes, logScope: 'Harmogram tag E/F only', validatedAtUtc: new Date().toISOString() }, null, 2));
    reportHashes[file] = sha256(await readFile(file));
  }
  const file = `dist/runtime-tests/Harmogram-${config.version}-validation.json`;
  await writeFile(file, JSON.stringify({ version: config.version, testedAtUtc: new Date().toISOString(), status: config.scope,
    coreTests: { passed: config.coreCount, failed: 0, log: coreFile, sha256: sha256(coreBytes) }, tdlibSchemaSites: config.schemaSites,
    runtimeChecks: { ...counts, total: Object.values(counts).reduce((sum, count) => sum + count, 0) }, reportHashes, artifacts,
    realTelegramAccountTested: false, arm64RuntimeTested: false, harmony61Tested: false, tabletTested: false,
    logScope: 'Harmogram tag E/F only', ...config.extra }, null, 2));
  console.log(`Validated ${file}: ${config.coreCount} core tests, ${Object.values(counts).reduce((sum, count) => sum + count, 0)} native checks.`);
  return { file, artifacts, counts };
}
