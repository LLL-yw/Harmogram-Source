import assert from 'node:assert/strict';
import { validateRelease, layoutFile } from './release-validation.mjs';
const directory = 'dist/runtime-tests/self-profile-0.37.0-final', devices = 'dist/runtime-tests/account-devices-0.37.0-final';
await validateRelease({ version: '0.37.0', versionCode: 38, coreCount: 440, schemaSites: 194,
  runtime: [{ key: 'selfProfile', directory, count: 19 }, { key: 'accountDevicesRegression', directory: devices, count: 17 }],
  scope: 'Native synthetic self-name/bio input and save, unsaved keep/discard, username availability and change/removal confirmation/cancel/save, field/draft isolation, system Back and independent account-device revocation regression passed',
  extra: { device: 'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',
    realProfileChanged: false, realUsernameChanged: false, realSessionRevocationTested: false, newSessionEventInjectedNative: false,
    externalBrowserLaunchTested: false, systemScreenshotProtectionImplemented: false },
  verify: async () => {
    assert.ok((await layoutFile(directory, '17-name-saved')).some(n => n.id === 'profile-name' && n.text === 'Native Demo'));
    assert.ok((await layoutFile(directory, '24-bio-saved')).some(n => n.id === 'profile-bio' && n.text === 'Profile_native_bio'));
    assert.ok((await layoutFile(directory, '31-unsaved-kept')).some(n => n.id === 'profile-bio-input' && n.text === 'Unsaved_profile'));
    assert.ok((await layoutFile(directory, '44-occupied-result')).some(n => n.id === 'profile-username-status' && n.text === '此用户名已被占用'));
    assert.ok((await layoutFile(directory, '60-username-saved')).some(n => n.id === 'profile-username' && n.text === '@harmogram_native_demo'));
    assert.ok((await layoutFile(directory, '67-username-removed')).some(n => n.id === 'profile-username' && n.text === '尚未设置用户名'));
    assert.ok((await layoutFile(directory, '75-source-draft')).some(n => n.type === 'TextArea' && n.text === 'Profile_chat_draft'));
    assert.ok((await layoutFile(devices, '35-current-only')).some(n => n.id === 'devices-terminate-others' && n.enabled === 'false'));
    assert.ok((await layoutFile(devices, '43-bot-disconnected')).some(n => n.id === 'devices-no-bot'));
  }
});
