import assert from 'node:assert/strict';
import { validateRelease, layoutFile } from './release-validation.mjs';
const directory = 'dist/runtime-tests/avatar-identity-0.41.0-final';
await validateRelease({ version: '0.41.0', versionCode: 42, coreCount: 510, schemaSites: 221,
  runtime: [{ key: 'avatarIdentity', directory, count: 10 }],
  scope: 'Synthetic verified/warning avatars in private chat list/header, contacts, peer profiles and scrolling group message senders, ordinary/self peer isolation and draft preservation passed',
  extra: { device: 'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555', realIdentityVerified: false, groupChannelIdentityImplemented: false },
  verify: async () => {
    const warning = await layoutFile(directory, '27-group-warning');
    assert.ok(warning.some(n => n.id === 'user-avatar-badge-1002' && n.text === '!'));
    assert.ok(!warning.some(n => n.id === 'user-avatar-badge-1002' && n.text === '✓'));
    assert.ok((await layoutFile(directory, '22-verified-profile')).some(n => n.id === 'user-avatar-badge-1001' && n.text === '✓'));
    assert.ok(!(await layoutFile(directory, '33-self-chat')).some(n => n.id?.startsWith('user-avatar-badge-')));
    assert.ok((await layoutFile(directory, '30-final-draft')).some(n => n.type === 'TextArea' && n.text === 'Avatar_draft_stays'));
  }
});
