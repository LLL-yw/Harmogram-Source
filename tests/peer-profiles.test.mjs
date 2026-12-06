import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { PeerProfiles } from '../entry/src/main/ets/core/PeerProfiles.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { SocialService } from '../entry/src/main/ets/core/SocialService.ts';
import { decodeUser, directoryContacts } from '../entry/src/main/ets/core/SocialModels.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';

const user = (id = 10, extra = {}) => ({ '@type': 'user', id, first_name: `User ${id}`, last_name: '', type: { '@type': 'userTypeRegular' },
  status: { '@type': 'userStatusRecently', by_my_privacy_settings: true }, verification_status: { '@type': 'verificationStatus', is_verified: true, bot_verification_icon_custom_emoji_id: '9007199254740993' }, ...extra });
const info = text => ({ '@type': 'userFullInfo', bio: { '@type': 'formattedText', text, entities: [] }, birthdate: { '@type': 'birthdate', day: 29, month: 2, year: 0 },
  bot_verification: { '@type': 'botVerification', bot_user_id: 99, icon_custom_emoji_id: '9007199254740993', custom_description: { text: 'Synthetic third-party statement' } } });
class Transport {
  requests = []; callback; handler;
  start(callback) { this.callback = callback; }
  send(payload) { const r = JSON.parse(payload); this.requests.push(r); const value = this.handler ? this.handler(r) : this.respond(r); if (value) this.reply(r, value); }
  respond(r) { return r['@type'] === 'getUser' ? user(r.user_id) : r['@type'] === 'getMe' ? user(1) : r['@type'] === 'getUserFullInfo' ? info('Original bio') : { '@type': 'ok' }; }
  emit(value) { this.callback?.(JSON.stringify(value)); }
  reply(r, value) { this.emit({ ...value, '@extra': r['@extra'] }); }
  async stop() { this.callback = undefined; }
}
function setup(t) {
  const transport = new Transport(), client = new TdClient(transport, 1500), store = new ChatStore(), auth = { ready: true }, clock = { value: 100 };
  const peers = new PeerProfiles(client, store, () => auth.ready, () => clock.value); client.start();
  t.after(async () => { peers.stop(); store.clear(); await client.stop(); }); return { transport, client, store, peers, auth, clock };
}
const tick = () => new Promise(resolve => setImmediate(resolve));

test('peer facts combine typed identity, privacy-aware presence, bio, birthday and matched bot attribution with snapshot isolation', async t => {
  const { peers, store, transport } = setup(t); peers.open(10); await peers.refresh(); const state = peers.snapshot();
  assert.equal(state.profile.user.verified, true); assert.equal(state.profile.presenceText, '最近在线'); assert.equal(state.profile.presence.hiddenByMyPrivacy, true); assert.equal(state.profile.bio, 'Original bio'); assert.equal(state.profile.birthday, '2 月 29 日'); assert.equal(state.profile.verificationBotId, 99);
  state.profile.user.verified = false; state.profile.presence.kind = 'offline'; assert.equal(peers.snapshot().profile.user.verified, true); assert.equal(store.getUser(10).verified, true);
  assert.deepEqual(transport.requests.map(r => r['@type']), ['getUser', 'getUserFullInfo']);
});
test('wrong user identity is rejected before any full-info query or foreign data display', async t => {
  const { peers, transport } = setup(t); transport.handler = r => r['@type'] === 'getUser' ? user(20) : transport.respond(r);
  peers.open(10); await peers.refresh(); assert.equal(peers.snapshot().profile, undefined); assert.match(peers.snapshot().error, /资料读取失败/); assert.equal(transport.requests.length, 1);
});
test('navigation scopes discard late reads and releasing an old panel cannot close the newer profile', async t => {
  const { peers, transport } = setup(t); transport.handler = r => r['@type'] === 'getUser' ? undefined : transport.respond(r);
  const old = peers.open(10), oldRequest = transport.requests.at(-1), current = peers.open(20), currentRequest = transport.requests.at(-1);
  peers.close(old); transport.reply(currentRequest, user(20)); await peers.refresh(); assert.equal(peers.snapshot().profile.user.id, 20);
  transport.reply(oldRequest, user(10)); await tick(); assert.equal(peers.snapshot().scope, current); assert.equal(peers.snapshot().profile.user.id, 20);
});
test('new full-info updates beat an older requested snapshot without mixing profiles', async t => {
  const { peers, transport } = setup(t); transport.handler = r => r['@type'] === 'getUserFullInfo' ? undefined : transport.respond(r);
  peers.open(10); const job = peers.refresh(); await tick(); const request = transport.requests.at(-1);
  transport.emit({ '@type': 'updateUserFullInfo', user_id: 20, user_full_info: info('Foreign bio') });
  transport.emit({ '@type': 'updateUserFullInfo', user_id: 10, user_full_info: info('Live bio') });
  transport.reply(request, info('Old bio')); await job; assert.equal(peers.snapshot().profile.bio, 'Live bio');
});
test('new user identity flags and display names beat an older getUser response and reach the actor cache', async t => {
  const { peers, store, transport } = setup(t); transport.handler = r => r['@type'] === 'getUser' ? undefined : transport.respond(r);
  peers.open(10); const job = peers.refresh(), request = transport.requests[0];
  transport.emit({ '@type': 'updateUser', user: user(10, { first_name: 'Live', verification_status: { '@type': 'verificationStatus', is_fake: true } }) });
  transport.reply(request, user(10)); await job; assert.equal(peers.snapshot().profile.user.name, 'Live'); assert.equal(peers.snapshot().profile.user.fake, true); assert.equal(peers.snapshot().profile.user.verified, false); assert.equal(store.getUser(10).name, 'Live');
});
test('status-only updates overlay a pending user query while a later full user status supersedes them', async t => {
  const { peers, transport } = setup(t); transport.handler = r => r['@type'] === 'getUser' ? undefined : transport.respond(r);
  peers.open(10); const job = peers.refresh(), request = transport.requests[0];
  transport.emit({ '@type': 'updateUserStatus', user_id: 10, status: { '@type': 'userStatusOnline', expires: 500 } }); transport.reply(request, user(10)); await job;
  assert.equal(peers.snapshot().profile.presenceText, '在线'); assert.equal(peers.snapshot().profile.user.name, 'User 10');
  transport.emit({ '@type': 'updateUser', user: user(10, { status: { '@type': 'userStatusOffline', was_online: 90 } }) });
  assert.equal(peers.snapshot().profile.presenceText, '最近上线'); assert.equal(peers.snapshot().profile.presence.at, 90);
  transport.emit({ '@type': 'updateUserStatus', user_id: 20, status: { '@type': 'userStatusOnline', expires: 900 } }); assert.equal(peers.snapshot().profile.presenceText, '最近上线');
});
test('online expiry notifies the UI once without a network poll and never invents an offline time', async t => {
  const { peers, transport, clock } = setup(t); transport.handler = r => r['@type'] === 'getUser' ? user(10, { status: { '@type': 'userStatusOnline', expires: 101 } }) : transport.respond(r);
  peers.open(10); await peers.refresh(); let events = 0; peers.subscribe(() => events++); clock.value = 101;
  await delay(1100); assert.ok(events > 0); assert.equal(peers.snapshot().profile.presenceText, '在线状态待更新'); assert.equal(peers.snapshot().profile.presence.at, 0); assert.equal(transport.requests.length, 2);
});
test('unknown and deleted users skip unsupported details and do not gain identity trust or contact/chat actions', async t => {
  const { peers, transport, client, store } = setup(t); transport.handler = r => r['@type'] === 'getUser' ? user(r.user_id, { first_name: '', type: { '@type': 'userTypeUnknown' } }) : transport.respond(r);
  peers.open(10); await peers.refresh(); const value = peers.snapshot().profile; assert.equal(value.user.name, '资料暂不可用'); assert.equal(value.user.deleted, false); assert.equal(value.user.unavailable, true); assert.equal(value.user.verified, false); assert.equal(value.infoLoaded, false); assert.equal(transport.requests.some(r => r['@type'] === 'getUserFullInfo'), false);
  const social = new SocialService(client, store); await assert.rejects(social.addContact(10, 'Local', '')); await assert.rejects(social.privateChat(10)); assert.equal(transport.requests.some(r => ['addContact', 'createPrivateChat'].includes(r['@type'])), false);
  assert.equal(directoryContacts([value.user], '').length, 0);
  transport.handler = r => r['@type'] === 'getUser' ? user(r.user_id, { first_name: '', type: { '@type': 'userTypeDeleted' } }) : transport.respond(r);
  peers.open(20); await peers.refresh(); assert.equal(peers.snapshot().profile.user.name, '已注销账号'); assert.equal(peers.snapshot().profile.user.deleted, true);
});
test('unavailable updates hide old details even when an older full-info response arrives later', async t => {
  const { peers, transport } = setup(t); transport.handler = r => r['@type'] === 'getUserFullInfo' ? undefined : transport.respond(r); peers.open(10); const job = peers.refresh(); await tick(); const request = transport.requests.at(-1);
  transport.emit({ '@type': 'updateUser', user: user(10, { type: { '@type': 'userTypeUnknown' } }) }); transport.reply(request, info('Old private details')); await job;
  assert.equal(peers.snapshot().profile.user.unavailable, true); assert.equal(peers.snapshot().profile.bio, ''); assert.equal(peers.snapshot().profile.infoLoaded, false);
});
test('a changed third-party icon cannot retain an older bot attribution', async t => {
  const { peers, transport } = setup(t); peers.open(10); await peers.refresh(); assert.equal(peers.snapshot().profile.verificationBotId, 99);
  transport.emit({ '@type': 'updateUser', user: user(10, { verification_status: { '@type': 'verificationStatus', bot_verification_icon_custom_emoji_id: '9007199254740995' } }) });
  assert.equal(peers.snapshot().profile.user.thirdParty, true); assert.equal(peers.snapshot().profile.verificationBotId, 0);
});
test('failed or malformed details preserve known identity with explicit stale state and no false empty-bio result', async t => {
  const { peers, transport } = setup(t); transport.handler = r => r['@type'] === 'getUserFullInfo' ? { '@type': 'error', code: 500, message: 'private server diagnostic' } : transport.respond(r);
  peers.open(10); await peers.refresh(); assert.equal(peers.snapshot().profile.user.id, 10); assert.equal(peers.snapshot().profile.infoLoaded, false); assert.equal(peers.snapshot().stale, true); assert.ok(!JSON.stringify(peers.snapshot()).includes('private'));
});
test('logout and stop clear private facts and prevent late responses from repopulating them', async t => {
  const { peers, transport, auth } = setup(t); transport.handler = () => undefined; peers.open(10); const job = peers.refresh(), request = transport.requests[0];
  auth.ready = false; transport.emit({ '@type': 'updateAuthorizationState', authorization_state: { '@type': 'authorizationStateLoggingOut' } }); transport.reply(request, user(10)); await job;
  assert.equal(peers.snapshot().userId, 0); assert.equal(peers.snapshot().profile, undefined); assert.throws(() => peers.open(10)); peers.stop();
});
test('cached identity remains primitive and sanitized without confusing Premium or user-written check marks with verification', () => {
  const value = decodeUser(user(10, { first_name: '😀\u202e Official ✓', is_premium: true, verification_status: null }));
  assert.equal(value.verified, false); assert.equal(value.premium, true); assert.ok(!value.name.includes('\u202e')); assert.equal(value.name.includes('😀'), true);
});
test('offline peer facts include real-field verification, privacy scope, birthdays and separate scam/fake metadata', async t => {
  const client = new TdClient(new DemoTransport(), 1500), store = new ChatStore(), peers = new PeerProfiles(client, store); client.start(); t.after(async () => { peers.stop(); store.clear(); await client.stop(); });
  peers.open(1001); await peers.refresh(); assert.equal(peers.snapshot().profile.user.verified, true); assert.equal(peers.snapshot().profile.verificationBotId, 9001); assert.equal(peers.snapshot().profile.birthday, '2000 年 2 月 29 日'); assert.equal(peers.snapshot().profile.presence.hiddenByMyPrivacy, true);
  peers.open(1002); await peers.refresh(); assert.equal(peers.snapshot().profile.user.scam, true); assert.equal(peers.snapshot().profile.user.fake, true); assert.equal(peers.snapshot().profile.presenceText, '在线');
});
