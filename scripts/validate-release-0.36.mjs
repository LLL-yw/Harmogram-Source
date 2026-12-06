import assert from 'node:assert/strict';
import { validateRelease, layoutFile } from './release-validation.mjs';
const directory = 'dist/runtime-tests/account-devices-0.36.0-final', services = 'dist/runtime-tests/service-messages-0.36.0-final';
await validateRelease({ version: '0.36.0', versionCode: 37, coreCount: 418, schemaSites: 184,
  runtime: [{ key: 'accountDevices', directory, count: 17 }, { key: 'serviceMessageRegression', directory: services, count: 13 }],
  scope: 'Native synthetic device list/current and other details/exact int64 ID/single and all-other confirmed revocation/independent business bot disconnection/system Back/draft preservation and service-reference regression passed',
  extra: { device: 'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555', realSessionRevocationTested: false,
    realBusinessBotTested: false, externalBrowserLaunchTested: false, systemScreenshotProtectionImplemented: false },
  verify: async () => {
    const current = await layoutFile(directory, '13-current-details');
    assert.ok(current.some(n => n.id === 'device-detail-ip' && n.text === 'IP：192.0.2.1')); assert.ok(!current.some(n => n.id === 'device-terminate-one'));
    assert.ok((await layoutFile(directory, '27-after-one')).some(n => n.id === 'devices-count' && n.text === '登录会话：2 个'));
    assert.ok((await layoutFile(directory, '35-current-only')).some(n => n.id === 'devices-terminate-others' && n.enabled === 'false'));
    assert.ok((await layoutFile(directory, '43-bot-disconnected')).some(n => n.id === 'devices-no-bot'));
    assert.ok((await layoutFile(directory, '51-source-draft')).some(n => n.type === 'TextArea' && n.text === 'Devices_draft_stays'));
    assert.ok((await layoutFile(services, '13-original-focused')).some(n => n.id === 'message-text-8-83886080'));
    assert.ok((await layoutFile(services, '24-original-group')).some(n => n.id === 'chat-title' && n.text === '鸿蒙开发交流 · 演示'));
    assert.ok((await layoutFile(services, '34-draft-after-selection')).some(n => n.type === 'TextArea' && n.text === 'Service_draft_stays'));
  }
});
