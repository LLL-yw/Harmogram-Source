import assert from 'node:assert/strict';
import { validateRelease, layoutFile } from './release-validation.mjs';
const directory = 'dist/runtime-tests/message-blocking-0.38.0-final', links = 'dist/runtime-tests/message-links-0.38.0-final';
await validateRelease({ version: '0.38.0', versionCode: 39, coreCount: 462, schemaSites: 210,
  runtime: [{ key: 'messageBlocking', directory, count: 21 }, { key: 'messageLinkRegression', directory: links, count: 10 }],
  scope: 'Native synthetic main/story block scope, explicit user/channel confirmation and unblocking, contact/history/draft retention, disabled/restored sending, pagination and nested contact/discovery Back plus message-link regression passed',
  extra: { device: 'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555', realBlockStateChanged: false,
    blockedTextAndForwardRefusalCoreTested: true, blockedSingleAndBulkForwardNativeTested: false, externalBrowserLaunchTested: false, systemScreenshotProtectionImplemented: false },
  verify: async () => {
    assert.ok((await layoutFile(directory, '17-blocked-target')).some(n => n.id === 'blocking-target-status' && n.text === '已屏蔽此发送者'));
    const chat = await layoutFile(directory, '21-blocked-chat');
    assert.ok(chat.some(n => n.type === 'TextArea' && n.text === 'Blocking_draft_stays' && n.enabled === 'false'));
    assert.ok((await layoutFile(directory, '36-channel-confirm')).some(n => n.id === 'blocking-confirm-id' && n.text === '超级群/频道 ID 5'));
    assert.ok((await layoutFile(directory, '46-draft-restored')).some(n => n.type === 'TextArea' && n.text === 'Blocking_draft_stays' && n.enabled === 'true'));
    assert.ok((await layoutFile(directory, '53-story-only')).some(n => n.id === 'blocking-target-status' && n.text === '仅向此发送者隐藏动态'));
    assert.ok((await layoutFile(directory, '80-query-and-result')).some(n => n.id === 'message-search-input' && n.text === 'alice_demo'));
    assert.ok((await layoutFile(directory, '84-final-draft')).some(n => n.type === 'TextArea' && n.text === 'Blocking_draft_stays'));
    assert.ok((await layoutFile(links, '18-contact-preview')).some(n => n.id === 'social-add-contact' && n.enabled === 'true'));
    assert.ok((await layoutFile(links, '49-original-draft')).some(n => n.type === 'TextArea' && n.text === 'Links_draft_stays'));
  }
});
