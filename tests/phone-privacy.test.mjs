import test from 'node:test';
import assert from 'node:assert/strict';
import { PhonePrivacy } from '../entry/src/main/ets/core/PhonePrivacy.ts';
import { decodePhonePrivacyRules, replacePhonePrivacyMode, phonePrivacySetting } from '../entry/src/main/ets/core/PhonePrivacyRules.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
const rule = (type, fields = {}) => ({ '@type': `userPrivacySettingRule${type}`, ...fields });
const box = rules => ({ '@type': 'userPrivacySettingRules', rules });
const numberRules = () => box([rule('AllowUsers', { user_ids: [11, 12] }), rule('RestrictUsers', { user_ids: [13] }), rule('AllowContacts')]);
const read = (privacy, key = 'number') => privacy.snapshot().items.find(item => item.key === key);
class Transport {
  requests = []; callback; handler; meId = 1; policies = { number: numberRules(), finding: box([rule('AllowAll')]) };
  start(callback) { this.callback = callback; }
  send(payload) { const r = JSON.parse(payload); this.requests.push(r); const value = this.handler ? this.handler(r) : this.respond(r); if (value) this.reply(r, value); }
  key(r) { return r.setting?.['@type'] === 'userPrivacySettingShowPhoneNumber' ? 'number' : 'finding'; }
  respond(r) {
    if (r['@type'] === 'getMe') return { '@type': 'user', id: this.meId };
    const key = this.key(r);
    if (r['@type'] === 'getUserPrivacySettingRules') return this.policies[key];
    if (r['@type'] === 'setUserPrivacySettingRules') { this.policies[key] = JSON.parse(JSON.stringify(r.rules)); this.emit({ '@type': 'updateUserPrivacySettingRules', setting: r.setting, rules: this.policies[key] }); return { '@type': 'ok' }; }
    return { '@type': 'ok' };
  }
  emit(value) { this.callback?.(JSON.stringify(value)); }
  reply(r, value) { this.emit({ ...value, '@extra': r['@extra'] }); }
  async stop() { this.callback = undefined; }
  writes() { return this.requests.filter(r => r['@type'] === 'setUserPrivacySettingRules'); }
}
async function setup(t) {
  const transport = new Transport(), client = new TdClient(transport, 1500), auth = { ready: true }, clock = { value: 1000 }, privacy = new PhonePrivacy(client, () => auth.ready, () => clock.value);
  client.start(); t.after(async () => { privacy.stop(); await client.stop(); }); await privacy.refresh(); return { privacy, transport, auth, clock };
}
const tick = () => new Promise(resolve => setImmediate(resolve));

test('privacy decoding honors implicit default deny and TDLib trailing RestrictAll removal', () => {
  assert.equal(decodePhonePrivacyRules('number', box([])).mode, 'none');
  for (const rules of [[rule('AllowContacts')], [rule('AllowContacts'), rule('RestrictAll')]]) assert.equal(decodePhonePrivacyRules('number', box(rules)).mode, 'contacts');
  assert.equal(decodePhonePrivacyRules('number', box([rule('RestrictAll')])).fingerprint, decodePhonePrivacyRules('number', box([])).fingerprint);
  assert.equal(decodePhonePrivacyRules('number', box([rule('AllowAll')])).mode, 'all');
});
test('base replacement preserves first-match exception order and exact vectors without mutating input', () => {
  const raw = numberRules(), original = JSON.stringify(raw), current = decodePhonePrivacyRules('number', raw), next = replacePhonePrivacyMode(current, 'none');
  assert.equal(current.exceptions.length, 2); assert.deepEqual(next.rules, raw.rules.slice(0, 2)); assert.equal(JSON.stringify(raw), original);
  const everyone = replacePhonePrivacyMode(current, 'all'); assert.deepEqual(everyone.rules.slice(0, 2), raw.rules.slice(0, 2)); assert.equal(everyone.rules[2]['@type'], 'userPrivacySettingRuleAllowAll');
});
test('unknown fields, unsupported ordering, invalid IDs and aggregate budgets are read-only instead of dropped', () => {
  for (const raw of [box([rule('AllowBots')]), box([rule('AllowAll'), rule('RestrictUsers', { user_ids: [2] })]), box([rule('AllowUsers', { user_ids: ['2'] })]), box([rule('AllowUsers', { user_ids: [2], future_scope: true })]),
    box([rule('AllowUsers', { user_ids: Array.from({length: 1001}, (_, i) => i + 1) })]), box([rule('AllowChatMembers', { chat_ids: Array.from({length: 21}, (_, i) => -i - 1) })]), { ...box([]), future_scope: true }]) {
    const decoded = decodePhonePrivacyRules('number', raw); assert.equal(decoded.canEdit, false); assert.throws(() => replacePhonePrivacyMode(decoded, 'all'));
  }
});
test('phone finding exposes only all or contacts and refuses exceptions and nobody edits', () => {
  for (const mode of ['all', 'contacts']) assert.equal(replacePhonePrivacyMode(decodePhonePrivacyRules('finding', box([rule('AllowAll')])), mode)['@type'], 'userPrivacySettingRules');
  assert.throws(() => replacePhonePrivacyMode(decodePhonePrivacyRules('finding', box([rule('AllowAll')])), 'none'));
  assert.equal(decodePhonePrivacyRules('finding', box([rule('AllowUsers', {user_ids:[2]}), rule('AllowAll')])).canEdit, false);
  assert.throws(() => phonePrivacySetting('arbitrary_setting'));
});
test('refresh reads both independent settings without writing and isolates snapshots', async t => {
  const { privacy, transport } = await setup(t); assert.equal(read(privacy).rules.mode, 'contacts'); assert.equal(read(privacy, 'finding').rules.mode, 'all');
  privacy.snapshot().items[0].rules.prefix[0].user_ids[0] = 999; assert.deepEqual(read(privacy).rules.prefix[0].user_ids, [11, 12]); assert.equal(transport.writes().length, 0);
});
test('confirmation and commit re-read one setting and retain all priority exceptions, without changing finding', async t => {
  const { privacy, transport } = await setup(t), plan = await privacy.prepare('number', 'none'); assert.equal(plan.before, 'contacts'); assert.equal(plan.exceptions.length, 2); assert.equal(transport.writes().length, 0);
  await privacy.commit(plan); assert.equal(read(privacy).rules.mode, 'none'); assert.deepEqual(transport.writes()[0].rules.rules, numberRules().rules.slice(0, 2)); assert.equal(read(privacy, 'finding').rules.mode, 'all');
  assert.equal(transport.writes()[0].setting['@type'], 'userPrivacySettingShowPhoneNumber'); await assert.rejects(privacy.commit(plan)); assert.equal(transport.writes().length, 1);
});
test('cancel, refresh, expiry and tampering cannot reuse a privacy confirmation', async t => {
  const { privacy, transport, clock } = await setup(t); let plan = await privacy.prepare('number', 'all'); privacy.cancelPlan(); await assert.rejects(privacy.commit(plan));
  plan = await privacy.prepare('number', 'all'); await privacy.refresh(); await assert.rejects(privacy.commit(plan));
  plan = await privacy.prepare('number', 'all'); plan.next = 'none'; await assert.rejects(privacy.commit(plan));
  plan = await privacy.prepare('number', 'all'); clock.value = plan.expiresAt + 1; await assert.rejects(privacy.commit(plan)); assert.equal(transport.writes().length, 0);
});
test('changed default scope or exception order between confirmation and commit prevents a write', async t => {
  const { privacy, transport } = await setup(t), plan = await privacy.prepare('number', 'none'); transport.policies.number = box([...numberRules().rules.slice(0, 2), rule('AllowAll')]); await assert.rejects(privacy.commit(plan));
  const second = await privacy.prepare('number', 'none'); transport.policies.number.rules.reverse(); await assert.rejects(privacy.commit(second)); assert.equal(transport.writes().length, 0);
});
test('equivalent vector ordering and fallback encoding preserve confirmation while fresh exact vectors are sent', async t => {
  const { privacy, transport } = await setup(t), plan = await privacy.prepare('number', 'none');
  transport.policies.number = box([rule('AllowUsers', { user_ids: [12, 11, 11] }), rule('RestrictUsers', { user_ids: [13] }), rule('AllowContacts'), rule('RestrictAll')]);
  transport.emit({ '@type': 'updateUserPrivacySettingRules', setting: phonePrivacySetting('number'), rules: transport.policies.number }); assert.equal(privacy.snapshot().planToken, plan.token);
  await privacy.commit(plan); assert.deepEqual(transport.writes()[0].rules.rules[0].user_ids, [12, 11, 11]);
});
test('a live change invalidates its confirmation, while changing the other setting does not', async t => {
  const { privacy, transport } = await setup(t), plan = await privacy.prepare('number', 'none');
  transport.emit({ '@type': 'updateUserPrivacySettingRules', setting: phonePrivacySetting('finding'), rules: box([rule('AllowContacts')]) }); assert.equal(privacy.snapshot().planToken, plan.token);
  transport.emit({ '@type': 'updateUserPrivacySettingRules', setting: phonePrivacySetting('number'), rules: box([rule('AllowAll')]) }); assert.equal(privacy.snapshot().planToken, 0); await assert.rejects(privacy.commit(plan)); assert.equal(transport.writes().length, 0);
});
test('new live rules beat an older in-flight rules snapshot', async t => {
  const { privacy, transport } = await setup(t); transport.handler = r => r['@type'] === 'getUserPrivacySettingRules' && transport.key(r) === 'number' ? undefined : transport.respond(r);
  const job = privacy.refresh(); await tick(); const request = transport.requests.findLast(r => r['@type'] === 'getUserPrivacySettingRules' && transport.key(r) === 'number');
  transport.emit({ '@type': 'updateUserPrivacySettingRules', setting: phonePrivacySetting('number'), rules: box([rule('AllowAll')]) }); transport.reply(request, numberRules()); await job; assert.equal(read(privacy).rules.mode, 'all');
});
test('unparseable live changes invalidate older preflight reads rather than restoring editable old policy', async t => {
  const { privacy, transport } = await setup(t), plan = await privacy.prepare('number', 'none'); transport.handler = r => r['@type'] === 'getUserPrivacySettingRules' && transport.key(r) === 'number' ? undefined : transport.respond(r);
  const job = privacy.commit(plan); await tick(); const request = transport.requests.at(-1); transport.emit({ '@type': 'updateUserPrivacySettingRules', setting: phonePrivacySetting('number'), rules: null });
  transport.reply(request, numberRules()); await assert.rejects(job); assert.equal(read(privacy).rules.canEdit, false); assert.equal(transport.writes().length, 0);
});
test('unsupported future policy can be read but never replaced by a default selection', async t => {
  const { privacy, transport } = await setup(t); transport.policies.number = box([rule('AllowPremiumUsers')]); await privacy.refresh(); assert.equal(read(privacy).loaded, true); assert.equal(read(privacy).rules.canEdit, false);
  await assert.rejects(privacy.prepare('number', 'all')); await assert.rejects(privacy.prepare('finding', 'none')); assert.equal(transport.writes().length, 0);
});
test('a partial read failure leaves the other setting usable and hides private diagnostics', async t => {
  const { privacy, transport } = await setup(t); transport.handler = r => r['@type'] === 'getUserPrivacySettingRules' && transport.key(r) === 'number' ? { '@type': 'error', code: 500, message: 'private rule IDs' } : transport.respond(r);
  await privacy.refresh(); assert.equal(read(privacy).stale, true); assert.equal(read(privacy, 'finding').stale, false); assert.ok(!JSON.stringify(privacy.snapshot()).includes('private rule IDs'));
  const plan = await privacy.prepare('finding', 'contacts'); await privacy.commit(plan); assert.equal(transport.writes().length, 1); assert.equal(transport.writes()[0].setting['@type'], 'userPrivacySettingAllowFindingByPhoneNumber');
});
test('account identity changes clear private cached rules and stop the pending operation', async t => {
  const { privacy, transport } = await setup(t), plan = await privacy.prepare('number', 'none'); transport.meId = 2; await assert.rejects(privacy.commit(plan)); assert.equal(transport.writes().length, 0); assert.ok(privacy.snapshot().items.every(item => !item.loaded && !item.rules));
});
test('busy, stop and logout guards prevent delayed privacy writes and clear old data', async t => {
  const { privacy, transport, auth } = await setup(t), plan = await privacy.prepare('number', 'none'); transport.handler = r => r['@type'] === 'getMe' ? undefined : transport.respond(r);
  const job = privacy.commit(plan), request = transport.requests.at(-1); await assert.rejects(privacy.refresh(), /进行中/); privacy.stop(); transport.reply(request, { '@type': 'user', id: 1 }); await assert.rejects(job, /失效/); assert.equal(transport.writes().length, 0);
  auth.ready = false; await assert.rejects(privacy.prepare('number', 'all')); assert.ok(privacy.snapshot().items.every(item => !item.rules));
});
test('ambiguous update timeout is not retried and consumes its single-use confirmation', async t => {
  const { privacy, transport } = await setup(t), plan = await privacy.prepare('number', 'none'); transport.handler = r => r['@type'] === 'setUserPrivacySettingRules' ? { '@type': 'error', code: 408, message: 'private timeout' } : transport.respond(r);
  await assert.rejects(privacy.commit(plan), /结果尚未确认/); assert.equal(transport.writes().length, 1); await assert.rejects(privacy.commit(plan)); assert.equal(transport.writes().length, 1); assert.ok(!JSON.stringify(privacy.snapshot()).includes('private timeout'));
});
test('acknowledged update followed by read failure remains acknowledged without a repeated setter', async t => {
  const { privacy, transport } = await setup(t), plan = await privacy.prepare('number', 'none'); let changed = false;
  transport.handler = r => { if (r['@type'] === 'setUserPrivacySettingRules') { changed = true; return transport.respond(r); } if (changed && r['@type'] === 'getUserPrivacySettingRules') return { '@type': 'error', code: 500, message: 'private refresh' }; return transport.respond(r); };
  await privacy.commit(plan); assert.match(privacy.snapshot().notice, /请求已确认/); assert.match(read(privacy).error, /请求已确认/); assert.equal(transport.writes().length, 1);
});
test('offline phone privacy preserves its allow exception while visibility and finding change independently', async t => {
  const client = new TdClient(new DemoTransport(), 1500), privacy = new PhonePrivacy(client); client.start(); t.after(async () => { privacy.stop(); await client.stop(); }); await privacy.refresh();
  assert.equal(read(privacy).rules.exceptions.length, 1); await privacy.commit(await privacy.prepare('number', 'none')); assert.equal(read(privacy).rules.mode, 'none'); assert.deepEqual(read(privacy).rules.prefix[0].user_ids, [1001]); assert.equal(read(privacy, 'finding').rules.mode, 'all');
  await privacy.commit(await privacy.prepare('finding', 'contacts')); assert.equal(read(privacy, 'finding').rules.mode, 'contacts'); assert.equal(read(privacy).rules.mode, 'none');
});
