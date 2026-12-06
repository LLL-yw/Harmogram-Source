import assert from 'node:assert/strict';
import { validateRelease, layoutFile } from './release-validation.mjs';
const directory = 'dist/runtime-tests/phone-privacy-0.40.0-final';
await validateRelease({ version: '0.40.0', versionCode: 41, coreCount: 505, schemaSites: 221,
  runtime: [{ key: 'phonePrivacy', directory, count: 15 }],
  scope: 'Synthetic phone visibility/finding defaults, preserved priority exception, separate confirmation/cancel/readback, explicit refresh, nested Back and chat draft preservation passed',
  extra: { device: 'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',
    realPhonePrivacyChanged: false, exceptionEditorImplemented: false, unknownPolicyNativeTested: false },
  verify: async () => {
    const nobody = await layoutFile(directory, '25-none-saved');
    assert.ok(nobody.some(n => n.id === 'phone-privacy-number-mode' && n.text === '默认范围：没有人'));
    assert.ok(nobody.some(n => n.id === 'phone-privacy-number-exceptions' && n.text === '保留 1 条优先例外'));
    const finding = await layoutFile(directory, '33-finding-choices');
    assert.ok(finding.some(n => n.id === 'phone-privacy-mode-contacts'));
    assert.ok(!finding.some(n => n.id === 'phone-privacy-mode-none'));
    const changed = await layoutFile(directory, '45-finding-saved');
    assert.ok(changed.some(n => n.id === 'phone-privacy-finding-mode' && n.text === '默认范围：仅联系人'));
    assert.ok(changed.some(n => n.id === 'phone-privacy-number-mode' && n.text === '默认范围：所有人'));
    assert.ok((await layoutFile(directory, '53-final-draft')).some(n => n.type === 'TextArea' && n.text === 'Privacy_draft_stays'));
  }
});
