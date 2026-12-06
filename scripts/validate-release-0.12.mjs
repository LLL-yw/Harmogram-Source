import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
const version = '0.12.0', root = 'dist/runtime-tests';
const directories = { searchRead: `${root}/search-read-0.12.0-20261015-final`, music: `${root}/music-0.12.0-20261015-final-run2` };
const json = async file => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
const hash = value => createHash('sha256').update(value).digest('hex');
const artifacts = [];
for (const target of ['x86_64-demo', 'arm64']) {
  const manifest = await json(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`);
  const bytes = await readFile(`dist/${manifest.artifact}`);
  assert.equal(hash(bytes), manifest.sha256); assert.equal(bytes.length, manifest.bytes);
  assert.equal(manifest.moduleJson.app.versionName, version); assert.equal(manifest.moduleJson.app.versionCode, 13);
  assert.equal(manifest.signed, false); assert.equal(manifest.tdlibIncluded, target === 'arm64');
  assert.ok(manifest.moduleJson.module.abilities[0].backgroundModes.includes('audioPlayback'));
  assert.ok(manifest.moduleJson.module.requestPermissions.some(permission => permission.name === 'ohos.permission.KEEP_BACKGROUND_RUNNING'));
  artifacts.push({ artifact: manifest.artifact, sha256: manifest.sha256, bytes: manifest.bytes, signed: false,
    tdlibIncluded: manifest.tdlibIncluded, runtimeTested: target === 'x86_64-demo' });
}
const counts = {}, reportHashes = {};
for (const [name, directory] of Object.entries(directories)) {
  const report = await json(`${directory}/ui-checks.json`), expected = name === 'music' ? 24 : 19;
  assert.equal(report.version, version); assert.equal(report.passed, true); assert.equal(report.total, expected); assert.equal(report.checks.length, expected);
  const evidenceHashes = {};
  for (const check of report.checks) {
    assert.equal(check.passed, true); assert.equal(path.basename(check.evidence), check.evidence);
    const bytes = await readFile(`${directory}/${check.evidence}`); assert.ok(bytes.length);
    evidenceHashes[check.evidence] = hash(bytes); if (check.sha256) assert.equal(hash(bytes), check.sha256);
    if (check.comparedWith) evidenceHashes[check.comparedWith] = hash(await readFile(`${directory}/${check.comparedWith}`));
  }
  const tested = await json(`${directory}/tested-artifacts.json`);
  for (const artifact of artifacts) {
    const item = tested.find(value => value.artifact === artifact.artifact); assert.ok(item);
    assert.equal(item.sha256, artifact.sha256); assert.equal(item.bytes, artifact.bytes);
  }
  assert.equal((await readFile(`${directory}/app-errors.log`, 'utf8')).trim(), '');
  const output = `${directory}/validation.json`;
  await writeFile(output, JSON.stringify({ ...report, artifacts, evidenceHashes, logScope: 'Harmogram tag E/F only', validatedAtUtc: new Date().toISOString() }, null, 2));
  counts[name] = expected; reportHashes[output] = hash(await readFile(output));
}
function walk(node) { return [node.attributes, ...(node.children || []).flatMap(walk)].filter(Boolean); }
const layout = async (directory, file) => walk(await json(`${directory}/${file}.json`));
const text = async (directory, file, id) => (await layout(directory, file)).find(node => node.id === id)?.text || '';
assert.match(await text(directories.searchRead, '14-jump-ready', 'message-text-3-10485760'), /^深层搜索样例 00/);
assert.equal(await text(directories.searchRead, '33-sent', 'message-receipt-4-1049624576'), '✓ 已发送');
assert.equal(await text(directories.searchRead, '34-read', 'message-receipt-4-1049624576'), '✓✓ 已读');
assert.equal(await text(directories.searchRead, '42-group-read', 'message-receipt-2-314572800'), '✓✓ 有人已读');
const position = async file => Number((await text(directories.music, file, 'music-status')).match(/· ([\d.]+) \//)?.[1]);
assert.ok(await position('10-time-advances') > await position('09-playing'));
assert.ok(await position('51-resumed-playing') > (await position('46-before-home-playing')) + 2);
for (const id of [103, 104]) {
  const expected = (await json('dist/music-fixtures-0.12.0.json'))[`music-${id}.m4a`];
  const actual = await readFile(`${directories.music}/downloaded-${id}.m4a`);
  assert.equal(actual.length, expected.bytes); assert.equal(hash(actual), expected.sha256);
  assert.equal(hash(await readFile(`entry/src/main/resources/rawfile/media-demo/music-${id}.m4a`)), expected.sha256);
}
assert.match(await readFile(`${directories.music}/13-paused-metadata.log`, 'utf8'), /title\s*: Harmogram 音乐测试 A/);
assert.match(await readFile(`${directories.music}/22-system-pause-controller_info.log`, 'utf8'), /state\s*: paused/);
assert.match(await readFile(`${directories.music}/30-track-b-metadata.log`, 'utf8'), /assetid\s*: 104/);
assert.match(await readFile(`${directories.music}/54-stopped-session_info.log`, 'utf8'), /Count\s*: 0/);
const coreFile = `${root}/core-${version}.log`, coreLog = await readFile(coreFile, 'utf8');
assert.match(coreLog, /tests 157/); assert.match(coreLog, /pass 157/); assert.match(coreLog, /fail 0/);
const report = { version, testedAtUtc: new Date().toISOString(), status: 'offline search/read and real local AAC/system AVSession checks passed',
  coreTests: { passed: 157, failed: 0, log: coreFile, sha256: hash(Buffer.from(coreLog)) }, tdlibSchemaSites: 116,
  runtimeChecks: { ...counts, total: 43 }, reportHashes, artifacts,
  device: 'Mate 90 Pro Max / HarmonyOS 7 / API 26 / x86_64 / HDC 127.0.0.1:5557 / 1320x2848',
  actualLocalAacPlaybackTested: true, systemControlCenterTested: ['play', 'pause', 'next', 'previous'], nativeSeekTested: true,
  backgroundPlaybackTested: 'Home and return within the same process; four-second background dwell plus UI operations',
  syntheticOnly: ['Telegram search responses', 'outbox read updates', 'chat/contact/account data'],
  realTelegramAccountTested: false, arm64RuntimeTested: false, harmony61Tested: false, tabletTested: false,
  lockScreenTested: false, physicalHeadsetTested: false, longTermBackgroundTested: false,
  historicalBaseline: `${root}/Harmogram-0.11.0-validation.json`, logScope: 'Harmogram tag E/F only' };
const output = `${root}/Harmogram-${version}-validation.json`;
await writeFile(output, JSON.stringify(report, null, 2));
console.log(`Validated ${output}: 157 core tests, 43 current-package runtime checks, actual AAC and OS AVSession controls. Real Telegram/ARM64 remain untested.`);
