import test from 'node:test';
import assert from 'node:assert/strict';
import { nonzeroInt64 } from '../entry/src/main/ets/core/Int64.ts';
import { decodeUserIdentity, decodeUserPresence, userPresenceLabel, birthdateLabel, thirdPartyVerification, displayUserText, avatarInitial } from '../entry/src/main/ets/core/UserIdentity.ts';
const user = (fields = {}, flags = {}) => ({ '@type': 'user', type: { '@type': 'userTypeRegular' }, verification_status: { '@type': 'verificationStatus', ...flags }, ...fields });
test('generic TDLib int64 parsing preserves signed custom-emoji IDs and rejects rounded, overflow and zero forms', () => {
  for (const value of ['9007199254740993', '-9223372036854775808', '9223372036854775807']) assert.equal(nonzeroInt64(value), value);
  for (const value of [0, '0', '-0', '01', '9223372036854775808', 9007199254740992, '1e9', true]) assert.equal(nonzeroInt64(value), '');
});
test('identity badges require real typed boolean fields and never infer trust from names, usernames or Premium', () => {
  const fakeName = decodeUserIdentity(user({ first_name: 'Telegram ✓ Official', is_premium: true, usernames: { editable_username: 'telegram_support' } }));
  assert.equal(fakeName.verified, false); assert.equal(fakeName.support, false); assert.equal(fakeName.premium, true);
  assert.equal(decodeUserIdentity(user({}, { is_verified: 'true', is_scam: 1 })).verified, false);
  assert.equal(decodeUserIdentity(user({}, { is_verified: true })).verified, true);
  assert.equal(decodeUserIdentity(user({ verification_status: { '@type': 'futureStatus', is_verified: true } })).verified, false);
});
test('scam and fake warnings coexist with other metadata and unavailable/deleted users gain no trust badges', () => {
  const flags = { is_verified: true, is_scam: true, is_fake: true, bot_verification_icon_custom_emoji_id: '9007199254740993' };
  const marked = decodeUserIdentity(user({}, flags)); assert.equal(marked.scam, true); assert.equal(marked.fake, true); assert.equal(marked.verified, true); assert.equal(marked.thirdParty, true);
  const unknown = decodeUserIdentity(user({ type: { '@type': 'userTypeUnknown' }, is_support: true }, flags)); assert.equal(unknown.unavailable, true); assert.equal(unknown.verified, false); assert.equal(unknown.support, false); assert.equal(unknown.scam, true);
  assert.equal(decodeUserIdentity(user({ type: { '@type': 'userTypeDeleted' } }, flags)).thirdParty, false);
  assert.equal(decodeUserIdentity(user({ type: { '@type': 'futureUnknownUserType' } }, flags)).unavailable, true);
});
test('online expiry and future or missing offline times cannot fabricate current presence or exact last-seen data', () => {
  const online = decodeUserPresence({ '@type': 'userStatusOnline', expires: 110 }); assert.equal(userPresenceLabel(online, 100), '在线'); assert.equal(userPresenceLabel(online, 110), '在线状态待更新');
  for (const value of [undefined, -1, 1.5, 2147483648]) assert.equal(userPresenceLabel(decodeUserPresence({ '@type': 'userStatusOnline', expires: value }), 100), '在线状态待更新');
  assert.equal(userPresenceLabel(decodeUserPresence({ '@type': 'userStatusOffline', was_online: 90 }), 100), '最近上线');
  assert.equal(userPresenceLabel(decodeUserPresence({ '@type': 'userStatusOffline', was_online: 110 }), 100), '上线时间待更新');
});
test('approximate presence keeps privacy scope and never creates a timestamp', () => {
  for (const [type, label] of [['userStatusRecently', '最近在线'], ['userStatusLastWeek', '一周内在线'], ['userStatusLastMonth', '一月内在线']]) {
    const value = decodeUserPresence({ '@type': type, by_my_privacy_settings: true, was_online: 10 }); assert.equal(userPresenceLabel(value, 100), label); assert.equal(value.hiddenByMyPrivacy, true); assert.equal(value.at, 0);
  }
  assert.equal(userPresenceLabel(decodeUserPresence({ '@type': 'userStatusEmpty' }), 100), '上线时间不可见'); assert.equal(userPresenceLabel(decodeUserPresence(null), 100), '上线状态暂不可用');
});
test('birthdates preserve unknown year and validate real calendar days without inferring an age', () => {
  const birth = (day, month, year) => birthdateLabel({ '@type': 'birthdate', day, month, year });
  assert.equal(birth(29, 2, 0), '2 月 29 日'); assert.equal(birth(29, 2, 2000), '2000 年 2 月 29 日');
  for (const [day, month, year] of [[29, 2, 1900], [31, 4, 2000], [0, 1, 2000], [1, 13, 2000], [1, 1, -1], [1, 1, 1.5]]) assert.equal(birth(day, month, year), '');
});
test('third-party attribution requires matching exact emoji ID, valid bot identity and typed full info', () => {
  const raw = user({}, { bot_verification_icon_custom_emoji_id: '9007199254740993' }), info = { '@type': 'userFullInfo', bot_verification: { '@type': 'botVerification', bot_user_id: 123, icon_custom_emoji_id: '9007199254740993', custom_description: { text: 'A verified-by-bot statement' } } };
  assert.equal(thirdPartyVerification(raw, info).botUserId, 123); info.bot_verification.icon_custom_emoji_id = '9007199254740992'; assert.equal(thirdPartyVerification(raw, info), undefined);
  info.bot_verification.icon_custom_emoji_id = '9007199254740993'; info.bot_verification.bot_user_id = 0; assert.equal(thirdPartyVerification(raw, info), undefined);
});
test('display labels strip controls and bidi overrides, remain bounded, and avatar initials never split a surrogate pair', () => {
  assert.equal(avatarInitial('😀Name'), '😀'); assert.equal(avatarInitial(''), '人'); assert.equal(avatarInitial('  林'), '林');
  const name = displayUserText('A\n\u202e' + '😀'.repeat(200)); assert.ok(Array.from(name).length <= 128); assert.ok(!/[\n\u202e\uFFFD]/.test(name));
});
