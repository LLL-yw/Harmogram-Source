import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, nodeText, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
const cache = 'dist/runtime-tests/cache-0.17.0-final-run2', library = 'dist/runtime-tests/shared-media-0.17.0-final';
await validateRelease({ version: '0.17.0', versionCode: 18, coreCount: 225, schemaSites: 135,
  runtime: [{ key: 'cache', directory: cache, count: 22 }, { key: 'sharedMediaRegression', directory: library, count: 19 }],
  scope: 'Actual cache rescan/type-specific and all deletion, music release, re-download, source/unknown protection and media-library regression passed',
  extra: { device: 'HarmonyOS 7 / API 26 / x86_64 / HDC 127.0.0.1:5557 / 1320x2848 / density 1.5',
    actualDemoCacheFilesDeleted: true, actualProtectedSentinelHashesChecked: true, actualRestartCacheRescanTested: true,
    actualActiveTdlibDatabaseTested: false, actualServerStorageOptimizationTested: false,
    syntheticOnly: ['Telegram media/search metadata, storage RPC routing, stats and ownership of original cached fixtures'],
    protectedScope: 'Controlled app attachment-source and unknown-file sentinels; real encrypted TDLib database untested',
    historicalAlbumQrValidation: 'dist/runtime-tests/Harmogram-0.16.0-validation.json' },
  verify: async () => {
    assert.match(await nodeText(cache, '15-seven-cache-files', 'cache-total'), /7 个媒体缓存$/);
    assert.match(await nodeText(cache, '18-confirm-scope', 'cache-confirm-estimate'), /^预计 3 个/);
    assert.match(await nodeText(cache, '22-four-files-remain', 'cache-total'), /4 个媒体缓存$/);
    assert.match(await nodeText(cache, '32-five-persisted', 'cache-total'), /5 个媒体缓存$/);
    assert.equal(await nodeText(cache, '36-no-media-cache', 'cache-total'), '0 B · 0 个媒体缓存');
    assert.match(await readFile(`${cache}/23-music-released.log`, 'utf8'), /Count\s*: 0/);
    for (const [before, after, source] of [['attachment-source-prepared', 'attachment-source-preserved-after-cleanup', 'protected-source.txt'],
      ['unknown-file-prepared', 'unknown-file-preserved-after-cleanup', 'protected-unknown.txt']]) {
      const expected = sha256(await readFile(`${cache}/${source}`));
      assert.equal(sha256(await readFile(`${cache}/${before}.bin`)), expected);
      assert.equal(sha256(await readFile(`${cache}/${after}.bin`)), expected);
    }
    assert.equal(sha256(await readFile(`${cache}/photo-105-redownload-matches-original.bin`)), (await jsonFile('dist/library-fixtures-0.16.0.json'))['105'].sha256);
    const afterPhotos = await readFile(`${cache}/24-after-photo-clear.log`, 'utf8');
    for (const name of ['photo-101.jpg', 'photo-105.jpg', 'photo-106.jpg']) assert.ok(!afterPhotos.includes(name));
    for (const name of ['music-103.m4a', 'music-104.m4a', 'video-102.mp4', 'library-notes.txt']) assert.ok(afterPhotos.includes(name));
    const afterAll = await readFile(`${cache}/37-after-all-clear.log`, 'utf8');
    for (const name of ['photo-105.jpg', 'music-103.m4a', 'music-104.m4a', 'video-102.mp4', 'library-notes.txt']) assert.ok(!afterAll.includes(name));
    assert.ok(afterAll.includes('cache-test-unknown-0.17.txt'));
    assert.equal(await nodeText(library, '08-three-photos', 'library-count'), '已加载 3 / 3');
    assert.ok((await layoutFile(library, '49-exact-message')).some(node => node.type === 'TextArea' && node.text === 'Library_draft_stays'));
  }
});
