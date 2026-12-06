import assert from 'node:assert/strict';
import { validateRelease, layoutFile } from './release-validation.mjs';
const directory = 'dist/runtime-tests/peer-profiles-0.39.0-final', links = 'dist/runtime-tests/message-links-0.39.0-final';
await validateRelease({ version: '0.39.0', versionCode: 40, coreCount: 486, schemaSites: 213,
  runtime: [{ key: 'peerProfiles', directory, count: 16 }, { key: 'messageLinkRegression', directory: links, count: 10 }],
  scope: 'Native synthetic user identity warnings/verified and third-party/Premium labels, online expiry, offline/approximate privacy, bio/birthdays/source attribution, refresh/isolation and draft navigation plus message-link regression passed',
  extra: { device: 'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555', realIdentityOrPresenceVerified: false,
    unknownUserGatesNativeTested: false, customEmojiIconRendered: false, externalBrowserLaunchTested: false, systemScreenshotProtectionImplemented: false },
  verify: async () => {
    const marked = await layoutFile(directory, '07-marked'); assert.ok(marked.some(n => n.id === 'peer-scam')); assert.ok(marked.some(n => n.id === 'peer-fake')); assert.ok(!marked.some(n => n.id === 'peer-verified'));
    assert.ok((await layoutFile(directory, '09-online-expired')).some(n => n.id === 'peer-presence' && n.text === '在线状态待更新'));
    assert.ok((await layoutFile(directory, '19-unknown-birth-year')).some(n => n.id === 'peer-birthday' && n.text === '生日：8 月 18 日'));
    assert.ok((await layoutFile(directory, '27-verified')).some(n => n.id === 'peer-verified' && n.text === '✓ Telegram 已认证'));
    assert.ok((await layoutFile(directory, '31-third-party-source')).some(n => n.id === 'peer-verification-bot' && n.text === '第三方验证来源：机器人 ID 9001'));
    assert.ok((await layoutFile(directory, '40-final-draft')).some(n => n.type === 'TextArea' && n.text === 'Peer_draft_stays'));
    assert.ok((await layoutFile(links, '18-contact-preview')).some(n => n.id === 'social-add-contact' && n.enabled === 'true'));
    assert.ok((await layoutFile(links, '49-original-draft')).some(n => n.type === 'TextArea' && n.text === 'Links_draft_stays'));
  }
});
