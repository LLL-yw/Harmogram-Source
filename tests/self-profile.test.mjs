import test from 'node:test';
import assert from 'node:assert/strict';
import { SelfProfile, decodeSelfProfile, validateProfileDraft, basicUsername } from '../entry/src/main/ets/core/SelfProfile.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';

const user = (extra = {}) => ({ '@type': 'user', id: 10, first_name: 'Alice', last_name: 'Li', type: { '@type': 'userTypeRegular' },
  usernames: { '@type': 'usernames', editable_username: 'alice_own', active_usernames: ['alice_own'], disabled_usernames: [] }, ...extra });
const info = (text = 'old bio') => ({ '@type': 'userFullInfo', bio: { '@type': 'formattedText', text, entities: [] } });
const limit = (value = '70') => ({ '@type': 'optionValueInteger', value });
const draft = (base, patch = {}) => ({ firstName: base.firstName, lastName: base.lastName, bio: base.bio, username: base.username, ...patch });
const changes = ['setName', 'setBio', 'setUsername'];
class Transport {
  requests = []; callback; me = user(); full = info(); max = limit(); available = 'checkChatUsernameResultOk'; handler;
  start(callback) { this.callback = callback; }
  send(payload) { const r = JSON.parse(payload); this.requests.push(r); const value = this.handler ? this.handler(r) : this.respond(r); if (value) this.reply(r, value); }
  respond(r) {
    switch (r['@type']) {
      case 'getMe': return this.me;
      case 'getUserFullInfo': return this.full;
      case 'getOption': return this.max;
      case 'createPrivateChat': return { '@type': 'chat', id: -10, type: { '@type': 'chatTypePrivate', user_id: 10 } };
      case 'checkChatUsername': return { '@type': this.available };
      case 'setName': this.me = { ...this.me, first_name: r.first_name, last_name: r.last_name }; this.emit({ '@type': 'updateUser', user: this.me }); return { '@type': 'ok' };
      case 'setBio': this.full = info(r.bio); this.emit({ '@type': 'updateUserFullInfo', user_id: 10, user_full_info: this.full }); return { '@type': 'ok' };
      case 'setUsername': this.me = { ...this.me, usernames: { ...this.me.usernames, editable_username: r.username, active_usernames: r.username ? [r.username] : [] } }; this.emit({ '@type': 'updateUser', user: this.me }); return { '@type': 'ok' };
    }
    return { '@type': 'ok' };
  }
  emit(value) { this.callback?.(JSON.stringify(value)); }
  reply(r, value) { this.emit({ ...value, '@extra': r['@extra'] }); }
  async stop() { this.callback = undefined; }
  mutations() { return this.requests.filter(r => changes.includes(r['@type'])); }
}
async function setup(t) {
  const transport = new Transport(), client = new TdClient(transport, 1000), store = new ChatStore(), auth = { ready: true }, profile = new SelfProfile(client, store, () => auth.ready);
  client.start(); t.after(async () => { profile.stop(); store.clear(); await client.stop(); }); await profile.refresh(); return { transport, client, store, profile, auth, base: profile.snapshot().profile };
}

test('self profile decodes editable username separately from aliases and int64 bio limit without input mutation', () => {
  const raw = user({ usernames: { editable_username: 'alice_own', active_usernames: ['collectible', 'alice_own'], disabled_usernames: ['old_alias'] } });
  const value = decodeSelfProfile(raw, info(), limit('140')); assert.equal(value.username, 'alice_own'); assert.equal(value.activeUsernames[0], 'collectible'); assert.equal(value.bioMax, 140);
  value.activeUsernames.push('modified'); assert.equal(raw.usernames.active_usernames.length, 2);
  assert.equal(decodeSelfProfile(raw, info(), limit('9999')).bioMax, 0);
  for (const invalid of [user({ id: -1 }), user({ type: { '@type': 'userTypeDeleted' } }), user({ usernames: { editable_username: 'bad@name' } })]) assert.throws(() => decodeSelfProfile(invalid, info(), limit()));
  assert.throws(() => decodeSelfProfile(user(), { '@type': 'userFullInfo', bio: 'bad legacy data' }, limit()));
});
test('basic username shape is explicit, bounded and does not infer server availability', () => {
  for (const name of ['alice', 'Alice_123', 'a'.repeat(32)]) assert.equal(basicUsername(` ${name} `), name); assert.equal(basicUsername(''), '');
  for (const name of ['abcd', 'a'.repeat(33), '1abcd', 'a__bc', 'alice_', '@alice', '阿明abc', 'alice\nname']) assert.throws(() => basicUsername(name));
});
test('profile draft validation counts Unicode code points and checks raw controls and authoritative bio limits', () => {
  const base = decodeSelfProfile(user(), info(), limit('3'));
  assert.equal(validateProfileDraft('name', draft(base, { firstName: '😀'.repeat(64), lastName: '' }), base).lastName, '');
  assert.equal(validateProfileDraft('bio', draft(base, { bio: '😀😀😀' }), base).bio, '😀😀😀');
  for (const [kind, patch] of [['name', { firstName: '' }], ['name', { firstName: 'A\n' }], ['name', { lastName: 'x'.repeat(65) }], ['bio', { bio: 'four' }], ['bio', { bio: 'a\nb' }]]) assert.throws(() => validateProfileDraft(kind, draft(base, patch), base));
  assert.throws(() => validateProfileDraft('bio', draft(base), { ...base, bioMax: 0 }));
});
test('profile refresh caches current names for message actors, isolates snapshots and makes no mutation', async t => {
  const { profile, store, transport } = await setup(t); assert.equal(profile.snapshot().profile.firstName, 'Alice'); assert.equal(store.getUser(10).name, 'Alice Li');
  profile.snapshot().profile.activeUsernames.push('fake'); assert.equal(profile.snapshot().profile.activeUsernames.length, 1); assert.equal(transport.mutations().length, 0);
});
test('unrelated status updates and another user do not stale profile, but own name changes do', async t => {
  const { profile, transport } = await setup(t);
  transport.emit({ '@type': 'updateUser', user: { ...transport.me, status: { '@type': 'userStatusOnline' } } }); assert.equal(profile.snapshot().stale, false);
  transport.emit({ '@type': 'updateUser', user: user({ id: 20, first_name: 'Other' }) }); assert.equal(profile.snapshot().stale, false);
  transport.emit({ '@type': 'updateUser', user: user({ first_name: 'New' }) }); assert.equal(profile.snapshot().stale, true);
});
test('initial full-info update before its response can initialize the profile and later unchanged updates do not stale it', async t => {
  const transport = new Transport(), client = new TdClient(transport, 1000), store = new ChatStore(), profile = new SelfProfile(client, store); client.start(); t.after(async () => { profile.stop(); store.clear(); await client.stop(); });
  transport.handler = r => { if (r['@type'] === 'getUserFullInfo') transport.emit({ '@type': 'updateUserFullInfo', user_id: 10, user_full_info: transport.full }); return transport.respond(r); };
  await profile.refresh(); assert.equal(profile.snapshot().profile.bio, 'old bio'); await profile.refresh(); assert.equal(profile.snapshot().stale, false);
});
test('name save rechecks its baseline, accepts unrelated bio changes and applies only setName', async t => {
  const { profile, base, transport, store } = await setup(t); transport.full = info('external bio');
  await profile.save('name', draft(base, { firstName: '  New  ', lastName: '' }), base);
  assert.deepEqual(transport.mutations().map(r => [r['@type'], r.first_name, r.last_name]), [['setName', 'New', '']]);
  assert.equal(profile.snapshot().profile.bio, 'external bio'); assert.equal(store.getUser(10).name, 'New'); assert.equal(profile.snapshot().stale, false);
});
test('same-field external edits refuse overwrite and preserve server content', async t => {
  const { profile, base, transport } = await setup(t); transport.me = user({ first_name: 'External' });
  await assert.rejects(profile.save('name', draft(base, { firstName: 'Local' }), base), /其他设备变化/); assert.equal(transport.mutations().length, 0); assert.equal(transport.me.first_name, 'External');
});
test('bio saves use a fresh lower limit before mutation, allow empty and never change names', async t => {
  const { profile, base, transport } = await setup(t); transport.max = limit('3');
  await assert.rejects(profile.save('bio', draft(base, { bio: 'four' }), base), /最多 3 字/); assert.equal(transport.mutations().length, 0);
  await profile.save('bio', draft(base, { bio: '' }), base); assert.equal(profile.snapshot().profile.bio, ''); assert.equal(transport.mutations()[0]['@type'], 'setBio'); assert.equal(transport.me.first_name, 'Alice');
});
test('username availability distinguishes occupied, purchasable, unknown and current without changing an account', async t => {
  const { profile, transport } = await setup(t);
  for (const [type, status] of [['checkChatUsernameResultUsernameOccupied', 'occupied'], ['checkChatUsernameResultUsernamePurchasable', 'purchasable'], ['futureUnknown', 'unavailable'], ['checkChatUsernameResultOk', 'available']]) {
    transport.available = type; await profile.checkUsername('fresh_name'); assert.equal(profile.snapshot().checkedUsername, 'fresh_name'); assert.equal(profile.snapshot().usernameStatus, status);
  }
  const before = transport.requests.length; await profile.checkUsername('ALICE_OWN'); assert.equal(profile.snapshot().usernameStatus, 'current'); assert.equal(transport.requests.slice(before).some(r => r['@type'] === 'checkChatUsername'), false); assert.equal(transport.mutations().length, 0);
});
test('username checks only use a verified private self chat and never check a foreign peer', async t => {
  const { profile, transport } = await setup(t);
  transport.handler = r => r['@type'] === 'createPrivateChat' ? { '@type': 'chat', id: 99, type: { '@type': 'chatTypePrivate', user_id: 20 } } : transport.respond(r);
  await profile.checkUsername('fresh_name'); assert.equal(profile.snapshot().usernameStatus, 'unknown'); assert.equal(transport.requests.some(r => r['@type'] === 'checkChatUsername'), false);
});
test('an earlier available result never authorizes a username that becomes occupied before save', async t => {
  const { profile, base, transport } = await setup(t); await profile.checkUsername('fresh_name'); assert.equal(profile.snapshot().usernameStatus, 'available');
  transport.available = 'checkChatUsernameResultUsernameOccupied'; await assert.rejects(profile.save('username', draft(base, { username: 'fresh_name' }), base), /当前不可用/); assert.equal(transport.mutations().length, 0);
});
test('username save uses the exact trimmed target and a fresh availability query, then re-reads aliases', async t => {
  const { profile, base, transport } = await setup(t); await profile.save('username', draft(base, { username: ' Fresh_name ' }), base);
  assert.equal(transport.mutations().length, 1); assert.equal(transport.mutations()[0].username, 'Fresh_name'); assert.equal(profile.snapshot().profile.username, 'Fresh_name');
  assert.equal(transport.requests.find(r => r['@type'] === 'createPrivateChat').force, false); assert.equal(transport.requests.find(r => r['@type'] === 'checkChatUsername').chat_id, -10);
});
test('removal preserves collectible aliases by refusing unsupported complete removal, including freshly added aliases', async t => {
  const { profile, base, transport } = await setup(t), aliases = { ...base, activeUsernames: ['alice_own', 'other_alias'] };
  await assert.rejects(profile.save('username', draft(base, { username: '' }), aliases), /其他激活或停用/); assert.equal(transport.mutations().length, 0);
  transport.me = user({ usernames: { ...user().usernames, disabled_usernames: ['other_alias'] } });
  await assert.rejects(profile.save('username', draft(base, { username: '' }), base), /其他激活或停用/); assert.equal(transport.mutations().length, 0);
});
test('basic username removal sends an explicit empty setter without an availability query or changing names', async t => {
  const { profile, base, transport } = await setup(t); await profile.save('username', draft(base, { username: '' }), base);
  assert.equal(transport.mutations()[0].username, ''); assert.equal(profile.snapshot().profile.username, ''); assert.equal(transport.requests.some(r => r['@type'] === 'checkChatUsername'), false); assert.equal(transport.me.first_name, 'Alice');
});
test('changed self identity and invalid self responses stop before account mutation', async t => {
  const { profile, base, transport } = await setup(t); transport.me = user({ id: 20 });
  await assert.rejects(profile.save('name', draft(base, { firstName: 'Local' }), base)); assert.equal(transport.mutations().length, 0);
});
test('live own edits arriving during username check invalidate that availability result', async t => {
  const { profile, transport } = await setup(t); transport.handler = r => r['@type'] === 'checkChatUsername' ? undefined : transport.respond(r);
  const job = profile.checkUsername('fresh_name'); await new Promise(resolve => setImmediate(resolve));
  const request = transport.requests.at(-1); assert.equal(request['@type'], 'checkChatUsername');
  transport.emit({ '@type': 'updateUser', user: user({ first_name: 'External' }) }); transport.reply(request, { '@type': 'checkChatUsernameResultOk' }); await job;
  assert.equal(profile.snapshot().usernameStatus, 'unknown'); assert.equal(transport.mutations().length, 0);
});
test('authorization and stop clear profile and prevent delayed revalidation from changing an account', async t => {
  const { profile, base, transport, auth } = await setup(t); transport.handler = r => r['@type'] === 'getMe' ? undefined : transport.respond(r);
  const job = profile.save('name', draft(base, { firstName: 'Local' }), base), request = transport.requests.at(-1);
  await assert.rejects(profile.refresh(), /进行中/); profile.stop(); transport.reply(request, user()); await assert.rejects(job, /失效/); assert.equal(profile.snapshot().profile, undefined); assert.equal(transport.mutations().length, 0);
  auth.ready = false; await assert.rejects(profile.refresh());
});
test('logout clears cached profile and username checks without touching account data', async t => {
  const { profile, transport, auth } = await setup(t); await profile.checkUsername('fresh_name');
  auth.ready = false; transport.emit({ '@type': 'updateAuthorizationState', authorization_state: { '@type': 'authorizationStateLoggingOut' } });
  assert.equal(profile.snapshot().profile, undefined); assert.equal(profile.snapshot().checkedUsername, ''); await assert.rejects(profile.checkUsername('fresh_name')); assert.equal(transport.mutations().length, 0);
});
test('mutation timeout is ambiguous, not retried, and raw TDLib or transport diagnostics never reach the profile', async t => {
  const { profile, base, transport } = await setup(t);
  transport.handler = r => r['@type'] === 'setName' ? { '@type': 'error', code: 408, message: 'private timeout' } : transport.respond(r);
  await assert.rejects(profile.save('name', draft(base, { firstName: 'New' }), base), /结果尚未确认/); assert.equal(transport.mutations().length, 1); assert.ok(!JSON.stringify(profile.snapshot()).includes('private'));
  transport.handler = r => { if (r['@type'] === 'getMe') throw new Error('private transport token'); return transport.respond(r); };
  await assert.rejects(profile.save('name', draft(base, { firstName: 'New' }), base), error => !error.message.includes('private')); assert.ok(!JSON.stringify(profile.snapshot()).includes('private'));
});
test('confirmed update with failed follow-up read stays confirmed and does not resend', async t => {
  const { profile, base, transport } = await setup(t); let updated = false;
  transport.handler = r => { if (r['@type'] === 'setBio') { updated = true; return transport.respond(r); } if (updated && r['@type'] === 'getMe') return { '@type': 'error', code: 500, message: 'private refresh' }; return transport.respond(r); };
  await profile.save('bio', draft(base, { bio: 'new bio' }), base); assert.match(profile.snapshot().notice, /请求已确认/); assert.match(profile.snapshot().error, /刷新失败/); assert.equal(transport.mutations().length, 1);
  transport.handler = undefined; await profile.refresh(); assert.equal(profile.snapshot().profile.bio, 'new bio'); assert.equal(transport.mutations().length, 1);
});
test('offline self profile covers name, bio, occupied/purchasable availability, change and removal with cached actors', async t => {
  const client = new TdClient(new DemoTransport(), 1500), store = new ChatStore(), profile = new SelfProfile(client, store); client.start(); t.after(async () => { profile.stop(); store.clear(); await client.stop(); });
  await profile.refresh(); let base = profile.snapshot().profile; assert.equal(base.username, 'harmogram_me');
  await profile.save('name', draft(base, { firstName: 'Demo', lastName: 'Native' }), base); assert.equal(store.getUser(1000).name, 'Demo Native');
  base = profile.snapshot().profile; await profile.save('bio', draft(base, { bio: 'Offline profile test' }), base);
  for (const [name, expected] of [['alice_demo', 'occupied'], ['collectible_demo', 'purchasable']]) { await profile.checkUsername(name); assert.equal(profile.snapshot().usernameStatus, expected); }
  base = profile.snapshot().profile; await profile.save('username', draft(base, { username: 'harmogram_native_demo' }), base); assert.equal(profile.snapshot().profile.username, 'harmogram_native_demo');
  base = profile.snapshot().profile; await profile.save('username', draft(base, { username: '' }), base); assert.equal(profile.snapshot().profile.username, ''); assert.equal(profile.snapshot().profile.bio, 'Offline profile test');
});
