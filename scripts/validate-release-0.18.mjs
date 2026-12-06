import assert from 'node:assert/strict';
import { validateRelease, layoutFile } from './release-validation.mjs';
const pins = 'dist/runtime-tests/chat-pins-0.18.0-final';
await validateRelease({ version: '0.18.0', versionCode: 19, coreCount: 233, schemaSites: 137,
  runtime: [{ key: 'chatPins', directory: pins, count: 10 }],
  scope: 'Native long-press pin menu/cancel, authoritative pin badges/order, unpin/repin and draft preservation passed',
  extra: { device: 'HarmonyOS 7 / API 26 / x86_64 / HDC 127.0.0.1:5557 / 1320x2848 / density 1.5 / wide layout',
    syntheticOnly: ['Telegram chat pin RPC, position updates/order and draft responses'],
    realServerPinPersistenceTested: false, realPinLimitTested: false,
    historicalCacheValidation: 'dist/runtime-tests/Harmogram-0.17.0-validation.json',
    historicalQrMediaValidation: 'dist/runtime-tests/Harmogram-0.16.0-validation.json' },
  verify: async () => {
    const pinned = await layoutFile(pins, '10-four-pinned'), restored = await layoutFile(pins, '14-four-restored');
    assert.equal(pinned.filter(node => /^chat-row-/.test(node.id))[0].id, 'chat-row-4');
    assert.ok(pinned.some(node => node.id === 'chat-pin-4'));
    assert.equal(restored.filter(node => /^chat-row-/.test(node.id))[0].id, 'chat-row-1');
    assert.ok(!restored.some(node => node.id === 'chat-pin-4'));
    assert.ok(!(await layoutFile(pins, '17-existing-unpinned')).some(node => node.id === 'chat-pin-1'));
    assert.ok((await layoutFile(pins, '20-first-restored')).some(node => node.id === 'chat-pin-1'));
    assert.ok((await layoutFile(pins, '23-draft-restored')).some(node => node.type === 'TextArea' && node.text === 'Pin_draft_stays'));
  }
});
