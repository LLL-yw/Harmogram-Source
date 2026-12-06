import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, jsonFile, sha256 } from './release-validation.mjs';
const directory = 'dist/runtime-tests/service-messages-0.35.0-final', exports = 'dist/runtime-tests/content-exports-0.35.0-final';
const contrastFile = `${exports}/window-contrast.json`, contrast = await jsonFile(contrastFile);
await validateRelease({ version: '0.35.0', versionCode: 36, coreCount: 399, schemaSites: 179,
  runtime: [{ key: 'serviceMessages', directory, count: 13 }, { key: 'contentExportRegression', directory: exports, count: 12 }],
  scope: 'Centered native service events, cached actors, pin-original and both group migration references, draft/selection isolation, guarded content exports and nested viewer system-bar contrast passed',
  extra: { device: 'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',
    realServiceEventsTested: false, externalBrowserLaunchTested: false, systemScreenshotProtectionImplemented: false,
    windowContrastReport: { path: contrastFile, sha256: sha256(await readFile(contrastFile)), ...contrast } },
  verify: async () => {
    assert.ok((await layoutFile(directory, '06-joined')).some(n => n.id === 'service-text-8-314572800' && n.text === '小雨 林 · 加入了群聊'));
    const original = await layoutFile(directory, '13-original-focused');
    assert.ok(original.some(n => n.id === 'message-text-8-83886080' && n.text.startsWith('服务消息引用的原文：')));
    assert.ok(original.some(n => n.type === 'TextArea' && n.text === 'Service_draft_stays'));
    assert.ok((await layoutFile(directory, '18-upgraded-chat')).some(n => n.id === 'chat-title' && n.text === 'Telegram X 研究 · 演示'));
    assert.ok((await layoutFile(directory, '24-original-group')).some(n => n.id === 'chat-title' && n.text === '鸿蒙开发交流 · 演示'));
    assert.ok((await layoutFile(directory, '32-disabled-reference')).some(n => n.id === 'service-reference-8-419430400' && n.enabled === 'false'));
    assert.ok((await layoutFile(exports, '09-protected-viewer')).some(n => n.id === 'media-viewer-save' && n.enabled === 'false'));
    assert.ok((await layoutFile(exports, '22-save-result')).some(n => n.text === '已保存到所选位置'));
    assert.equal(contrast.passed, true); assert.ok(contrast.darkPixelRatio > 0.9 && contrast.medianLuminance < 80);
    assert.equal(sha256(await readFile(`${exports}/protected-photo-viewer.png`)), contrast.sha256);
  }
});
