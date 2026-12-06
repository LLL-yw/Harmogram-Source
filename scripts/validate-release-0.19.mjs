import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, layoutFile, nodeText } from './release-validation.mjs';
const directory = 'dist/runtime-tests/contacts-0.19.0-final';
await validateRelease({ version: '0.19.0', versionCode: 20, coreCount: 239, schemaSites: 137,
  runtime: [{ key: 'contactsDirectory', directory, count: 9 }],
  scope: 'Native independent Telegram directory, loaded filters, profile return, empty/refresh/clear, explicit chat and draft preservation passed',
  extra: { device: 'HarmonyOS 7 / API 26 / x86_64 / HDC 127.0.0.1:5557 / 1320x2848 / density 1.5',
    syntheticOnly: ['Telegram contacts, profile and private-chat/draft responses'], physicalAddressBookAccessed: false,
    maximumLoadedDirectoryContacts: 200, maximumProfileHydrationConcurrency: 4,
    realContactSyncTested: false, historicalPinsValidation: 'dist/runtime-tests/Harmogram-0.18.0-validation.json' },
  verify: async () => {
    assert.equal((await layoutFile(directory, '06-directory')).filter(node => /^contacts-user-/.test(node.id)).length, 2);
    assert.equal(await nodeText(directory, '13-filter-preserved', 'contacts-query'), 'BOB');
    assert.equal(await nodeText(directory, '18-refreshed', 'contacts-query'), 'No_match_contact');
    assert.equal(await nodeText(directory, '20-two-again', 'contacts-count'), '已加载 2 位 · 已检查 3/3 条记录');
    assert.ok((await layoutFile(directory, '27-chat-ready')).some(node => node.type === 'TextArea' && node.text === 'Contacts_draft_stays'));
    const permissions = JSON.parse(await readFile('entry/src/main/module.json5', 'utf8')).module.requestPermissions;
    assert.ok(!permissions.some(permission => /CONTACTS/.test(permission.name)));
  }
});
