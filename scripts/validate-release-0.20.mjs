import assert from 'node:assert/strict';
import { validateRelease, layoutFile } from './release-validation.mjs';
const directory = 'dist/runtime-tests/chat-unread-0.20.0-final';
await validateRelease({ version: '0.20.0', versionCode: 21, coreCount: 245, schemaSites: 138,
  runtime: [{ key: 'manualUnread', directory, count: 9 }],
  scope: 'Native manual unread set/clear/cancel, unread-count independence, pin coexistence/order and draft preservation passed',
  extra: { device: 'HarmonyOS 7 / API 26 / x86_64 / HDC 127.0.0.1:5557 / 1320x2848 / density 1.5',
    syntheticOnly: ['Telegram manual flags, unread counts, positions and draft responses'],
    realFlagSyncTested: false, bulkMarkReadImplemented: false, readReceiptsModifiedByManualFlag: false,
    historicalContactsValidation: 'dist/runtime-tests/Harmogram-0.19.0-validation.json' },
  verify: async () => {
    const marked = await layoutFile(directory, '06-group-marked'), cleared = await layoutFile(directory, '09-group-flag-cleared');
    assert.ok(marked.some(node => node.id === 'chat-unread-2')); assert.ok(marked.some(node => node.text === '3'));
    assert.ok(!cleared.some(node => node.id === 'chat-unread-2')); assert.ok(cleared.some(node => node.text === '3'));
    const both = await layoutFile(directory, '17-both-flags');
    assert.ok(both.some(node => node.id === 'chat-unread-4')); assert.ok(both.some(node => node.id === 'chat-pin-4'));
    assert.equal(both.filter(node => /^chat-row-/.test(node.id))[0].id, 'chat-row-4');
    assert.ok((await layoutFile(directory, '22-unread-remains')).some(node => node.id === 'chat-unread-4'));
    const final = await layoutFile(directory, '25-draft-kept'); assert.ok(!final.some(node => node.id === 'chat-unread-4'));
    assert.ok(final.some(node => node.type === 'TextArea' && node.text === 'Unread_draft_stays'));
  }
});
