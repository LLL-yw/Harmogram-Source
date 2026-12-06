import assert from 'node:assert/strict';
import { validateRelease, layoutFile } from './release-validation.mjs';
const directory = 'dist/runtime-tests/entry-row-0.21.0-final-run6';
await validateRelease({ version: '0.21.0', versionCode: 22, coreCount: 245, schemaSites: 138,
  coreLog: 'dist/runtime-tests/core-0.20.0.log',
  runtime: [{ key: 'sidebarEntries', directory, count: 5 }],
  scope: 'UI-only scanner padding fix; five native entry/navigation checks passed and screenshot visually reviewed',
  extra: { coreUnchangedSince: '0.20.0', coreTestsReusedFromHistoricalLog: true,
    device: 'HarmonyOS 7 / API 26 / x86_64 / HDC 127.0.0.1:5555 / 2848x1320 / default density',
    visualEvidence: `${directory}/sidebar-entry-labels.png` },
  verify: async () => {
    const nodes = await layoutFile(directory, '02-list-ready');
    for (const text of ['扫码加好友', '创建群聊', '联系人']) assert.ok(nodes.some(node => node.text === text && node.visible === 'true'));
    assert.ok((await layoutFile(directory, '04-scanner-ready')).some(node => node.id === 'social-scan-album'));
    assert.ok((await layoutFile(directory, '10-contacts-ready')).some(node => node.id === 'contacts-user-1002'));
  }
});
