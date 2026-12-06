import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeGroupIdentity } from '../entry/src/main/ets/core/GroupIdentity.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { SocialService } from '../entry/src/main/ets/core/SocialService.ts';
const group = (flags = {}, extra = {}) => ({ '@type': 'supergroup', id: 100, is_channel: false, status: { '@type': 'chatMemberStatusMember' }, verification_status: { '@type': 'verificationStatus', ...flags }, ...extra });
const chat = (kind = 'supergroup', peerId = 100) => ({ '@type': 'chat', id: -100, title: 'Synthetic', type: kind === 'group' ? { '@type': 'chatTypeBasicGroup', basic_group_id: peerId } : { '@type': 'chatTypeSupergroup', supergroup_id: peerId, is_channel: kind === 'channel' }, permissions: { can_send_basic_messages: true } });
function setup(t) { const store = new ChatStore(), client = new TdClient({ start() {}, send() {}, async stop() {} }), social = new SocialService(client, store); store.mergeChat(chat()); t.after(() => { social.stop(); store.flush(); }); return { store, social }; }
test('group identity requires a typed matching supergroup owner and channel classification', () => {
  assert.equal(decodeGroupIdentity(group({ is_verified: true }), 100, 'supergroup').verified, true);
  assert.equal(decodeGroupIdentity(group({ is_verified: true }, { is_channel: true }), 100, 'channel').verified, true);
  for (const [value, id, kind] of [[group({ is_verified: true }), 101, 'supergroup'], [group({ is_verified: true }), 100, 'channel'], [group({ is_verified: true }), 100, 'group'], [group({ is_verified: true }), 0, 'supergroup'], [group({ is_verified: true }, { '@type': 'supergroupFullInfo' }), 100, 'supergroup']]) assert.deepEqual(decodeGroupIdentity(value, id, kind), { verified: false, scam: false, fake: false });
});
test('group flags use strict booleans and never infer certification from a title or third-party icon', () => {
  const value = group({ is_verified: 'true', is_scam: 1, bot_verification_icon_custom_emoji_id: '123' }, { title: 'Official ✓' });
  assert.deepEqual(decodeGroupIdentity(value, 100, 'supergroup'), { verified: false, scam: false, fake: false });
  value.verification_status['@type'] = 'futureStatus'; value.verification_status.is_verified = true; assert.equal(decodeGroupIdentity(value, 100, 'supergroup').verified, false);
});
test('risk warnings take precedence over a contradictory verified field without dropping either warning', () => {
  assert.deepEqual(decodeGroupIdentity(group({ is_verified: true, is_scam: true, is_fake: true }), 100, 'supergroup'), { verified: false, scam: true, fake: true });
});
test('full-info merge cannot grant or replace group verification provenance', t => {
  const { store, social } = setup(t); store.apply({ '@type': 'updateSupergroup', supergroup: group({ is_verified: true }) });
  store.apply({ '@type': 'updateSupergroupFullInfo', supergroup_id: 100, supergroup_full_info: { '@type': 'supergroupFullInfo', verification_status: { '@type': 'verificationStatus', is_scam: true, is_fake: true }, description: 'Details' } });
  assert.equal(store.getGroup(-100)['@type'], 'supergroupFullInfo'); assert.equal(social.cachedGroup(-100).description, 'Details');
  assert.deepEqual(social.cachedGroup(-100).identity, { verified: true, scam: false, fake: false });
});
test('base and profile snapshots cannot mutate cached verification', t => {
  const { store, social } = setup(t); store.apply({ '@type': 'updateSupergroup', supergroup: group({ is_verified: true }) });
  store.getGroupBase(-100).verification_status.is_verified = false; social.cachedGroup(-100).identity.verified = false;
  assert.equal(social.cachedGroup(-100).identity.verified, true);
});
test('live revocation survives an older supergroup snapshot and leaves access rules unchanged', t => {
  const { store, social } = setup(t); const original = group({ is_verified: true }); store.apply({ '@type': 'updateSupergroup', supergroup: original });
  const revision = store.currentRevision(), access = social.cachedGroup(-100).access;
  store.apply({ '@type': 'updateSupergroup', supergroup: group({ is_scam: true }) }); store.applySocialSnapshot({ '@type': 'updateSupergroup', supergroup: original }, revision);
  assert.deepEqual(social.cachedGroup(-100).identity, { verified: false, scam: true, fake: false }); assert.deepEqual(social.cachedGroup(-100).access, access);
});
test('ordinary groups cannot inherit supergroup or user verification under a colliding numeric ID', t => {
  const { store, social } = setup(t); store.mergeChat(chat('group')); store.apply({ '@type': 'updateSupergroup', supergroup: group({ is_verified: true }) });
  store.apply({ '@type': 'updateBasicGroup', basic_group: { '@type': 'basicGroup', id: 100, verification_status: { '@type': 'verificationStatus', is_verified: true } } });
  assert.equal(social.cachedGroup(-100).identity.verified, false);
});
test('unavailable group metadata never creates an identity flag', () => {
  for (const value of [undefined, null, [], {}, group({ is_verified: true }, { id: '100' }), group({ is_verified: true }, { is_channel: 'false' })]) assert.deepEqual(decodeGroupIdentity(value, 100, 'supergroup'), { verified: false, scam: false, fake: false });
});
