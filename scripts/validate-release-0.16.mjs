import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, nodeText, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
const qr = 'dist/runtime-tests/album-qr-0.16.0-final', library = 'dist/runtime-tests/shared-media-0.16.0-final';
await validateRelease({ version: '0.16.0', versionCode: 17, coreCount: 211, schemaSites: 128,
  runtime: [{ key: 'albumQr', directory: qr, count: 17 }, { key: 'sharedMedia', directory: library, count: 19 }],
  scope: 'Native album QR decode/save/personal round trip and shared-media gallery/player/original-message navigation passed',
  extra: { device: 'HarmonyOS 7 / API 26 / x86_64 / HDC 127.0.0.1:5557 / 1320x2848 / density 1.5',
    nativePhotoPickerTested: true, nativeSaveButtonTested: true, actualQrImageDecodingTested: true,
    actualMultipleQrDecodingTested: true, personalQrPngRoundTripTested: true,
    qrGenerationFallback: 'ScanKit createBarcode returned 804; native QRCode component-only snapshot encoded to PNG before SaveButton gesture',
    physicalCameraTested: false, oldCameraInternalAlbumShortcutTested: false,
    syntheticOnly: ['QR fixtures, Telegram contact/group/personal link, media-message/search metadata and download routing'],
    historicalMusicValidation: 'dist/runtime-tests/Harmogram-0.14.0-validation.json' },
  verify: async () => {
    const contact = await layoutFile(qr, 'alice-profile');
    assert.ok(contact.some(node => node.text === '@alice_demo'));
    assert.ok(contact.some(node => node.id === 'social-add-contact' && node.enabled === 'true'));
    const choices = (await layoutFile(qr, 'multiple-choices')).filter(node => node.id.startsWith('qr-choice-'));
    assert.equal(choices.length, 2);
    assert.ok(choices.some(node => node.text.endsWith('· 联系人资料')));
    assert.ok(choices.some(node => node.text.endsWith('· 群邀请')));
    assert.equal((await layoutFile(qr, 'multiple-preserved')).filter(node => node.id.startsWith('qr-choice-')).length, 2);
    assert.equal(await nodeText(qr, 'cancel-returned', 'social-link-input'), 'https://t.me/contact/demo-alice');
    assert.ok(!(await layoutFile(qr, 'cancel-returned')).some(node => node.id === 'social-error'));
    assert.match(await nodeText(qr, 'my-code-saved', 'social-notice'), /图片已保存到相册/);
    assert.ok((await layoutFile(qr, 'personal-decoded')).some(node => node.text === '@harmogram_me'));
    for (const kind of ['alice', 'group', 'multiple', 'invalid', 'empty']) {
      const expected = (await jsonFile('dist/qr-fixtures-0.15.0.json'))[kind];
      assert.equal(sha256(await readFile(`entry/src/main/resources/rawfile/qr-demo/${kind}.png`)), expected.sha256);
      assert.match(await readFile(`${qr}/${kind}-selected-image.txt`, 'utf8'), new RegExp(`Harmogram-demo-${kind}-\\d+\\.png`));
    }
    assert.equal(await nodeText(library, '06-first-page', 'library-count'), '已加载 2 / 3');
    assert.equal(await nodeText(library, '08-three-photos', 'library-count'), '已加载 3 / 3');
    assert.equal(new Set((await layoutFile(library, '08-three-photos')).filter(node => /^\d{4} 年 \d+ 月$/.test(node.text)).map(node => node.text)).size, 3);
    for (const id of [105, 107]) {
      assert.equal(sha256(await readFile(`${library}/downloaded-${id}.bin`)), (await jsonFile('dist/library-fixtures-0.16.0.json'))[id].sha256);
    }
    assert.ok((await layoutFile(library, '15-second-photo')).some(node => node.text.startsWith('共享媒体图片 105')));
    assert.match(await nodeText(library, '27-video-prepared', 'video-status'), /已暂停|播放中/);
    assert.match(await nodeText(library, '36-music-playing', 'music-queue-count'), /2 首/);
    const focused = await layoutFile(library, '49-exact-message');
    assert.ok(focused.some(node => node.id === 'message-text-2-742391808' && node.text.startsWith('共享链接')));
    assert.ok(focused.some(node => node.type === 'TextArea' && node.text === 'Library_draft_stays'));
    assert.equal(await nodeText(library, '52-empty-state', 'library-count'), '已加载 0 / 0');
  }
});
