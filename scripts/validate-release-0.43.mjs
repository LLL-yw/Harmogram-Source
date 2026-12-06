import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
const web = 'dist/runtime-tests/web-previews-0.43.0-final', links = 'dist/runtime-tests/message-links-0.43.0-final', native = 'dist/runtime-tests/native-tdlib-0.43.0-final';
const packagedTdlib = [];
await validateRelease({ version: '0.43.0', versionCode: 44, coreCount: 535, schemaSites: 225, targets: ['x86_64-demo', 'x86_64-tdlib', 'arm64'],
  runtime: [{ key: 'webPreviews', directory: web, count: 15, artifactTargets: ['x86_64-demo', 'arm64'] },
    { key: 'messageLinks', directory: links, count: 10, artifactTargets: ['x86_64-demo', 'arm64'] },
    { key: 'nativeTdlibRegression', directory: native, count: 12, artifactTargets: ['x86_64-tdlib', 'arm64'] }],
  scope: 'Synthetic received text-only web cards preserve placement and true destination, explicit fresh confirmation, invalid-preview fallback and multi-select/draft semantics; ordinary link routes and real local x86_64 TDLib lifecycle passed',
  extra: { device: 'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',
    nativeTdlibProbeTested: true, externalBrowserLaunchTested: false, realWebPreviewTested: false, webThumbnailImplemented: false, embeddedPlayersImplemented: false, packagedTdlib },
  verify: async () => {
    for (const target of ['x86_64-tdlib', 'arm64']) {
      const manifest = await jsonFile(`dist/Harmogram-0.43.0-${target}-unsigned.manifest.json`);
      assert.equal(manifest.tdlibAudit.soname, 'libtdjson.so'); assert.equal(manifest.tdlibAudit.exports.length, 4);
      assert.equal(sha256(await readFile(`${manifest.logs}/packaged-libtdjson.so`)), manifest.tdlibAudit.sha256); packagedTdlib.push({ target, ...manifest.tdlibAudit });
    }
    assert.ok((await layoutFile(web, '12-first-card')).some(n => n.id === 'web-preview-host-9-104857600' && n.text === 'example.org'));
    assert.ok((await layoutFile(web, '14-first-confirm')).some(n => n.id === 'message-link-target' && n.text === 'https://example.org/article?ref=harmogram'));
    assert.ok((await layoutFile(web, '23-card-off')).some(n => n.id === 'selection-count' && n.text === '已选择 0 / 100 条'));
    assert.ok((await layoutFile(web, '23-card-on')).some(n => n.id === 'selection-count' && n.text === '已选择 1 / 100 条'));
    assert.ok((await layoutFile(web, '28-second-confirm')).some(n => n.id === 'message-link-target' && n.text === 'https://example.net/above'));
    assert.ok((await layoutFile(web, '34-original-draft')).some(n => n.type === 'TextArea' && n.text === 'Preview_draft_stays'));
    assert.ok((await layoutFile(links, '49-original-draft')).some(n => n.type === 'TextArea' && n.text === 'Links_draft_stays'));
    assert.ok((await layoutFile(native, '19-final-result')).some(n => n.id === 'native-probe-commit' && n.text === 'c15d3f5a5de6e3ba5839822c451152e5e18bb700'));
  }
});
