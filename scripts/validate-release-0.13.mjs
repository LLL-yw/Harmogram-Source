import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
const version = '0.13.0', root = 'dist/runtime-tests';
const directories = { discovery: `${root}/search-discovery-0.13.0-final-run5`, searchRead: `${root}/search-read-0.13.0-final-run2` };
const json = async file => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const artifacts = [];
for (const target of ['x86_64-demo', 'arm64']) {
  const manifest = await json(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);
  const bytes = await readFile(`dist/${manifest.artifact}`);
  assert.equal(hash(bytes), manifest.sha256); assert.equal(bytes.length, manifest.bytes);
  assert.equal(manifest.moduleJson.app.versionName, version); assert.equal(manifest.moduleJson.app.versionCode, 14);
  assert.equal(manifest.signed, false); assert.equal(manifest.tdlibIncluded, target === 'arm64');
  assert.match(await readFile(`${manifest.logs}/hvigor.log`, 'utf8'), /BUILD SUCCESSFUL/);
  artifacts.push({ artifact: manifest.artifact, sha256: manifest.sha256, bytes: manifest.bytes,
    signed: false, tdlibIncluded: manifest.tdlibIncluded, runtimeTested: target === 'x86_64-demo', buildLogs: manifest.logs });
}
const counts = {}, reportHashes = {};
for (const [name, directory] of Object.entries(directories)) {
  const report = await json(`${directory}/ui-checks.json`);
  assert.equal(report.version, version); assert.equal(report.passed, true); assert.equal(report.total, 19); assert.equal(report.checks.length, 19);
  const evidenceHashes = {};
  for (const check of report.checks) {
    assert.equal(check.passed, true); assert.equal(path.basename(check.evidence), check.evidence);
    const bytes = await readFile(`${directory}/${check.evidence}`); assert.ok(bytes.length);
    evidenceHashes[check.evidence] = hash(bytes);
  }
  const tested = await json(`${directory}/tested-artifacts.json`);
  for (const artifact of artifacts) {
    const item = tested.find(value => value.artifact === artifact.artifact); assert.ok(item);
    assert.equal(item.sha256, artifact.sha256); assert.equal(item.bytes, artifact.bytes);
  }
  assert.equal((await readFile(`${directory}/app-errors.log`, 'utf8')).trim(), '');
  const output = `${directory}/validation.json`;
  await writeFile(output, JSON.stringify({ ...report, artifacts, evidenceHashes, logScope: 'Harmogram tag E/F only', validatedAtUtc: new Date().toISOString() }, null, 2));
  counts[name] = report.total; reportHashes[output] = hash(await readFile(output));
}
function walk(node) { return [node.attributes, ...(node.children || []).flatMap(walk)].filter(Boolean); }
const layout = async (directory, file) => walk(await json(`${directory}/${file}.json`));
const text = async (directory, file, id) => (await layout(directory, file)).find(node => node.id === id)?.text || '';
assert.match(await text(directories.discovery, '06-audio-results', 'message-search-count'), /^2 条已加载.*2 条/);
assert.match(await text(directories.discovery, '24-date-error', 'message-search-error'), /日期.*不存在/);
assert.match(await text(directories.discovery, '29-date-empty', 'message-search-count'), /^0 条已加载.*0 条/);
const discovery = await layout(directories.discovery, '33-discovered');
assert.deepEqual(discovery.filter(node => /^discovery-result-/.test(node.id)).map(node => node.id), ['discovery-result-1', 'discovery-result-6', 'discovery-result-7']);
assert.equal(await text(directories.discovery, '35-group-preview-ready', 'social-confirm-join'), '确认加入群');
assert.equal(await text(directories.discovery, '39-channel-preview-ready', 'social-confirm-join'), '确认订阅频道');
assert.equal(await text(directories.discovery, '46-user-profile', 'social-add-contact'), '确认添加联系人');
const joined = await layout(directories.discovery, '59-joined');
assert.ok(joined.some(node => node.text === '已加入'));
assert.ok(joined.some(node => node.type === 'TextArea' && node.enabled === 'false' && node.hint === '群权限限制了文本发送'));
assert.match(await text(directories.searchRead, '14-jump-ready', 'message-text-3-10485760'), /^深层搜索样例 00/);
assert.equal(await text(directories.searchRead, '33-sent', 'message-receipt-4-1049624576'), '✓ 已发送');
assert.equal(await text(directories.searchRead, '34-read', 'message-receipt-4-1049624576'), '✓✓ 已读');
assert.equal(await text(directories.searchRead, '42-group-read', 'message-receipt-2-314572800'), '✓✓ 有人已读');
const coreFile = `${root}/core-${version}.log`, coreBytes = await readFile(coreFile), coreLog = coreBytes.toString('utf8');
assert.match(coreLog, /tests 173/); assert.match(coreLog, /pass 173/); assert.match(coreLog, /fail 0/);
const screenshots = {};
for (const name of ['photo-search', 'date-filters', 'discovery-results', 'public-user-profile']) {
  const file = `${directories.discovery}/${name}.png`, bytes = await readFile(file);
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a'); screenshots[file] = hash(bytes);
}
for (const name of ['old-message-focused', 'private-read-receipts']) {
  const file = `${directories.searchRead}/${name}.png`, bytes = await readFile(file);
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a'); screenshots[file] = hash(bytes);
}
const displayFile = `${directories.searchRead}/display-info.log`, displayBytes = await readFile(displayFile);
assert.match(displayBytes.toString('utf8'), /VirtualPixelRatio:\s+1\.5/);
const report = { version, testedAtUtc: new Date().toISOString(), status: 'offline native search filters, chat discovery, previews/confirmation and search/read regressions passed',
  coreTests: { passed: 173, failed: 0, log: coreFile, sha256: hash(coreBytes) }, tdlibSchemaSites: 128,
  runtimeChecks: { ...counts, total: 38 }, reportHashes, screenshots, artifacts,
  displayEvidence: { file: displayFile, sha256: hash(displayBytes) },
  device: 'Mate 90 Pro Max / HarmonyOS 7 / API 26 / x86_64 / HDC 127.0.0.1:5557 / 1320x2848',
  layouts: { discovery: 'phone layout', searchRead: 'wide layout after unlock; density 1.5, virtual width 880; no density change issued' },
  syntheticOnly: ['Telegram search/discovery results', 'chat/contact/account data', 'outbox read updates'],
  realTelegramAccountTested: false, arm64RuntimeTested: false, harmony61Tested: false, tabletTested: false,
  physicalQrTested: false, albumQrTested: false, musicRuntimeRetestedThisRelease: false,
  historicalMusicValidation: `${root}/Harmogram-0.12.0-validation.json`, logScope: 'Harmogram tag E/F only' };
const output = `${root}/Harmogram-${version}-validation.json`;
await writeFile(output, JSON.stringify(report, null, 2));
console.log(`Validated ${output}: 173 core tests, 38 current-package native checks. Telegram results are synthetic; ARM64 runtime untested.`);
