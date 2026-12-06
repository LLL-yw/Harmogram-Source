import test from 'node:test';
import assert from 'node:assert/strict';
import { avatarIdentity } from '../entry/src/main/ets/core/AvatarIdentity.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { decodeUser } from '../entry/src/main/ets/core/SocialModels.ts';
const raw = (id = 10, flags = {}, extra = {}) => ({ '@type': 'user', id, first_name: 'Name', type: { '@type': 'userTypeRegular' },
  verification_status: { '@type': 'verificationStatus', ...flags }, ...extra });
test('avatar warning outranks verification while preserving both warning categories', () => {
  const badge = avatarIdentity(decodeUser(raw(10, { is_verified: true, is_scam: true, is_fake: true })));
  assert.equal(badge.kind, 'warning'); assert.equal(badge.symbol, '!'); assert.equal(badge.label, 'Telegram 标记：诈骗、假冒');
  assert.equal(avatarIdentity(decodeUser(raw(10, { is_scam: true }))).label, 'Telegram 标记：诈骗');
  assert.equal(avatarIdentity(decodeUser(raw(10, { is_fake: true }))).label, 'Telegram 标记：假冒');
});
test('Premium, third-party metadata and a checkmark in a name never grant an avatar check', () => {
  const user = decodeUser(raw(10, { bot_verification_icon_custom_emoji_id: '123' }, { first_name: 'Official ✓', is_premium: true }));
  assert.equal(user.premium, true); assert.equal(user.thirdParty, true); assert.equal(avatarIdentity(user).kind, '');
  assert.equal(avatarIdentity(decodeUser(raw(10, { is_verified: 'true', is_fake: 1 }))).kind, '');
  assert.equal(avatarIdentity(decodeUser(raw(10, { is_verified: true }))).label, 'Telegram 已认证');
});
test('missing, unknown, deleted and invalid users cannot inherit a verified avatar', () => {
  for (const type of ['userTypeUnknown', 'userTypeDeleted', 'futureType']) {
    assert.equal(avatarIdentity(decodeUser(raw(10, { is_verified: true }, { type: { '@type': type } }))).kind, '');
  }
  for (const id of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) assert.equal(avatarIdentity({ id, verified: true, scam: true }).kind, '');
  assert.equal(avatarIdentity(undefined).kind, '');
  assert.equal(avatarIdentity({ id: 10, verified: true, deleted: true }).kind, '');
});
test('unavailable peers keep a typed scam warning while receiving no trust badge', () => {
  assert.equal(avatarIdentity(decodeUser(raw(10, { is_scam: true, is_verified: true }, { type: { '@type': 'userTypeUnknown' } }))).kind, 'warning');
  assert.equal(avatarIdentity({ id: 10, verified: true, unavailable: true }).kind, '');
});
test('store updates revoke and replace avatar identity without retaining previous flags', () => {
  const store = new ChatStore();
  store.apply({ '@type': 'updateUser', user: raw(10, { is_verified: true }) });
  assert.equal(avatarIdentity(store.getUser(10)).kind, 'verified');
  store.apply({ '@type': 'updateUser', user: raw(10, { is_fake: true }) });
  assert.equal(avatarIdentity(store.getUser(10)).kind, 'warning');
  store.apply({ '@type': 'updateUser', user: raw(10) });
  assert.equal(avatarIdentity(store.getUser(10)).kind, '');
  assert.equal(avatarIdentity(store.getUser(11)).kind, '');
  store.clear(); assert.equal(avatarIdentity(store.getUser(10)).kind, '');
});
