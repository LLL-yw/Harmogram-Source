import test from 'node:test';
import assert from 'node:assert/strict';
import { AccountDevices, decodeAccountDevices, sessionId } from '../entry/src/main/ets/core/AccountDevices.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';

const current = '9223372036854775807', desktop = '9007199254740993', tablet = '-9223372036854775808';
const device = (id, is_current = false, extra = {}) => ({ '@type': 'session', id, is_current, device_model: `Device ${id}`, application_name: 'App', application_version: '1',
  platform: 'OS', system_version: '1', log_in_date: 100, last_active_date: 200, ip_address: '192.0.2.1', location: 'Synthetic', ...extra });
const sessions = (items = [device(current, true), device(desktop), device(tablet)]) => ({ '@type': 'sessions', sessions: items, inactive_session_ttl_days: 180 });
const bot = (id = 99, stamp = 100) => ({ '@type': 'businessConnectedBotInfo', bot: { '@type': 'businessConnectedBot', bot_user_id: id }, device_model: 'bot login', location: 'Synthetic', connection_date: stamp });
const mutations = ['terminateSession', 'terminateAllOtherSessions', 'deleteBusinessConnectedBot'];
class Transport {
  requests = []; callback; items = sessions().sessions; connected; handler;
  start(callback) { this.callback = callback; }
  send(payload) {
    const request = JSON.parse(payload); this.requests.push(request);
    const value = this.handler ? this.handler(request) : this.respond(request);
    if (value) this.reply(request, value);
  }
  respond(r) {
    if (r['@type'] === 'getActiveSessions') return sessions(this.items);
    if (r['@type'] === 'getBusinessConnectedBot') return this.connected || { '@type': 'error', code: 404, message: 'private no bot' };
    if (r['@type'] === 'terminateSession') this.items = this.items.filter(item => item.id !== r.session_id);
    if (r['@type'] === 'terminateAllOtherSessions') this.items = this.items.filter(item => item.is_current);
    if (r['@type'] === 'deleteBusinessConnectedBot') this.connected = undefined;
    return { '@type': 'ok' };
  }
  emit(value) { this.callback?.(JSON.stringify(value)); }
  reply(r, value) { this.emit({ ...value, '@extra': r['@extra'] }); }
  async stop() { this.callback = undefined; }
  changes() { return this.requests.filter(r => mutations.includes(r['@type'])); }
}
function setup(t) {
  const transport = new Transport(), client = new TdClient(transport, 1000), clock = { value: 1000 }, auth = { ready: true };
  const devices = new AccountDevices(client, () => auth.ready, () => clock.value); client.start();
  t.after(async () => { devices.stop(); await client.stop(); }); return { transport, client, devices, clock, auth };
}
const tick = () => new Promise(resolve => setImmediate(resolve));

test('session int64 IDs keep both signed limits and reject overflow or rounded numeric forms', () => {
  for (const id of [current, desktop, tablet, '1', '-1']) assert.equal(sessionId(id), id);
  assert.equal(sessionId(12), '12'); assert.equal(sessionId(-12), '-12');
  for (const id of ['0', '-0', '01', '+1', '1e3', ' 1', '9223372036854775808', '-9223372036854775809', 9007199254740992, Infinity, NaN, null]) assert.equal(sessionId(id), '');
});
test('device decode enforces unique exact IDs, one current session, bounded vectors and neutral unknown timestamps', () => {
  const value = sessions([device(desktop, false, { last_active_date: 400 }), device(current, true, { log_in_date: -1 })]);
  const decoded = decodeAccountDevices(value); assert.equal(decoded.items[0].id, current); assert.equal(decoded.items[0].loginDate, 0); assert.equal(decoded.ttlDays, 180);
  for (const invalid of [sessions([]), sessions([device('1'), device('2')]), sessions([device('1', true), device('2', true)]), sessions([device('1', true), device('1')]), sessions([device('0', true)]), sessions(Array.from({length: 1001}, (_, i) => device(String(i + 1), i === 0)))]) assert.throws(() => decodeAccountDevices(invalid));
});
test('device labels strip control and bidi characters, have bounded Unicode output and do not mutate input', () => {
  const raw = sessions([device(current, true, { device_model: 'X\n\u202e' + '😀'.repeat(500) })]);
  const decoded = decodeAccountDevices(raw); assert.ok(Array.from(decoded.items[0].model).length <= 128); assert.ok(!/[\n\u202e\uFFFD]/.test(decoded.items[0].model));
  assert.ok(raw.sessions[0].device_model.includes('\n')); decoded.items[0].model = 'changed'; assert.notEqual(decodeAccountDevices(raw).items[0].model, 'changed');
});
test('refresh reads sessions and independent bot status, clones snapshots and sends no account mutation', async t => {
  const { transport, devices } = setup(t); await devices.refresh();
  assert.equal(devices.snapshot().items.length, 3); assert.equal(devices.snapshot().botState, 'none'); assert.equal(devices.snapshot().loaded, true);
  devices.snapshot().items[0].id = 'changed'; assert.equal(devices.snapshot().items[0].id, current); assert.equal(transport.changes().length, 0);
  transport.connected = bot(); await devices.refresh(); assert.equal(devices.snapshot().bot.userId, 99);
  devices.snapshot().bot.userId = 7; assert.equal(devices.snapshot().bot.userId, 99);
});
test('bot failure remains unknown while a valid device list stays usable; server diagnostics stay private', async t => {
  const { transport, devices } = setup(t); transport.handler = r => r['@type'] === 'getBusinessConnectedBot' ? { '@type': 'error', code: 500, message: 'private payload' } : transport.respond(r);
  await devices.refresh(); assert.equal(devices.snapshot().loaded, true); assert.equal(devices.snapshot().botState, 'unknown'); assert.ok(!JSON.stringify(devices.snapshot()).includes('private'));
});
test('single-device confirmation re-reads data and executes the exact string ID once after fresh revalidation', async t => {
  const { transport, devices } = setup(t), plan = await devices.prepare('one', desktop);
  assert.equal(plan.items.length, 1); assert.equal(plan.items[0].id, desktop); assert.equal(transport.changes().length, 0);
  await devices.commit(plan); assert.equal(transport.changes().length, 1); assert.equal(transport.changes()[0].session_id, desktop);
  assert.equal(typeof transport.changes()[0].session_id, 'string'); assert.deepEqual(devices.snapshot().items.map(item => item.id).sort(), [current, tablet].sort());
  await assert.rejects(devices.commit(plan)); assert.equal(transport.changes().length, 1);
});
test('current session, missing target and unknown operations never produce a termination plan', async t => {
  const { transport, devices } = setup(t);
  for (const [kind, id] of [['one', current], ['one', '123'], ['one', 'bad'], ['invalid', desktop]]) await assert.rejects(devices.prepare(kind, id));
  assert.equal(transport.changes().length, 0);
});
test('modified or expired confirmation tokens are consumed and cannot be retried', async t => {
  const { transport, devices, clock } = setup(t), plan = await devices.prepare('one', desktop);
  plan.items[0].id = tablet; await assert.rejects(devices.commit(plan));
  const second = await devices.prepare('one', desktop); clock.value = second.expiresAt + 1; await assert.rejects(devices.commit(second));
  assert.equal(transport.changes().length, 0);
});
test('cancel and explicit refresh invalidate earlier plans without ending any session', async t => {
  const { transport, devices } = setup(t), first = await devices.prepare('others'); devices.cancelPlan(); await assert.rejects(devices.commit(first));
  const second = await devices.prepare('one', desktop); await devices.refresh(); await assert.rejects(devices.commit(second)); assert.equal(transport.changes().length, 0);
});
test('freshly changed device identity or a target that is now current blocks termination', async t => {
  const { transport, devices } = setup(t), first = await devices.prepare('one', desktop);
  transport.items = transport.items.map(item => item.id === desktop ? { ...item, log_in_date: 999 } : item); await assert.rejects(devices.commit(first));
  const second = await devices.prepare('one', desktop); transport.items = transport.items.map(item => ({ ...item, is_current: item.id === desktop }));
  await assert.rejects(devices.commit(second)); assert.equal(transport.changes().length, 0);
});
test('all-other confirmation refuses a changed set and only sends its dedicated RPC after a new plan', async t => {
  const { transport, devices } = setup(t); transport.connected = bot(); const first = await devices.prepare('others');
  transport.items.push(device('4')); await assert.rejects(devices.commit(first)); assert.equal(transport.changes().length, 0);
  const fresh = await devices.prepare('others'); assert.equal(fresh.items.length, 3); await devices.commit(fresh);
  assert.deepEqual(transport.changes().map(r => r['@type']), ['terminateAllOtherSessions']); assert.equal(devices.snapshot().items.length, 1); assert.equal(devices.snapshot().items[0].current, true);
  assert.equal(devices.snapshot().bot.userId, 99); assert.ok(!transport.changes().some(r => r['@type'] === 'deleteBusinessConnectedBot'));
});
test('bot removal uses a separate confirmed operation and refuses a newly changed connection', async t => {
  const { transport, devices } = setup(t); transport.connected = bot(); const first = await devices.prepare('bot', '99');
  transport.connected = bot(99, 200); await assert.rejects(devices.commit(first)); assert.equal(transport.changes().length, 0);
  const second = await devices.prepare('bot', '99'); await devices.commit(second);
  assert.equal(devices.snapshot().botState, 'none'); assert.equal(devices.snapshot().items.length, 3); assert.equal(transport.changes()[0].bot_user_id, 99);
});
test('authorization gates read and mutation and clears cached IPs, devices and confirmation plans on logout', async t => {
  const { transport, devices, auth } = setup(t); auth.ready = false; await assert.rejects(devices.refresh()); assert.equal(transport.requests.length, 0);
  auth.ready = true; const plan = await devices.prepare('one', desktop);
  transport.emit({ '@type': 'updateAuthorizationState', authorization_state: { '@type': 'authorizationStateLoggingOut' } }); auth.ready = false;
  assert.equal(devices.snapshot().items.length, 0); assert.equal(devices.snapshot().bot, undefined); await assert.rejects(devices.commit(plan)); assert.equal(transport.changes().length, 0);
});
test('new-session updates invalidate a prepared plan and an older in-flight revalidation response', async t => {
  const { transport, devices } = setup(t), plan = await devices.prepare('one', desktop);
  transport.emit({ '@type': 'updateUnconfirmedSession', session: null, unconfirmed_session_count: 0 }); assert.equal(devices.snapshot().stale, true); await assert.rejects(devices.commit(plan));
  const second = await devices.prepare('one', desktop); transport.handler = r => r['@type'] === 'getActiveSessions' ? undefined : transport.respond(r);
  const job = devices.commit(second), request = transport.requests.findLast(r => r['@type'] === 'getActiveSessions');
  transport.emit({ '@type': 'updateUnconfirmedSession', session: null, unconfirmed_session_count: 1 }); transport.reply(request, sessions(transport.items));
  await assert.rejects(job); assert.equal(transport.changes().length, 0); assert.equal(devices.snapshot().stale, true);
});
test('only one operation runs and stop during revalidation prevents a later mutation', async t => {
  const { transport, devices } = setup(t), plan = await devices.prepare('one', desktop);
  transport.handler = r => r['@type'] === 'getActiveSessions' ? undefined : transport.respond(r);
  const job = devices.commit(plan), request = transport.requests.findLast(r => r['@type'] === 'getActiveSessions'); await assert.rejects(devices.refresh(), /进行中/);
  devices.stop(); transport.reply(request, sessions(transport.items)); await assert.rejects(job, /失效/); assert.equal(transport.changes().length, 0); assert.equal(devices.snapshot().items.length, 0);
});
test('ambiguous mutation timeout has no automatic retry, no raw errors and consumes its confirmation', async t => {
  const { transport, devices } = setup(t), plan = await devices.prepare('one', desktop);
  transport.handler = r => r['@type'] === 'terminateSession' ? { '@type': 'error', code: 408, message: 'private timeout diagnostic' } : transport.respond(r);
  await assert.rejects(devices.commit(plan), /结果尚未确认/); await tick(); assert.equal(transport.changes().length, 1); assert.equal(devices.snapshot().stale, true);
  assert.ok(!JSON.stringify(devices.snapshot()).includes('private')); await assert.rejects(devices.commit(plan)); assert.equal(transport.changes().length, 1);
});
test('a confirmed mutation followed by refresh failure remains confirmed and never repeats the mutation', async t => {
  const { transport, devices } = setup(t), plan = await devices.prepare('one', desktop); let changed = false;
  transport.handler = r => { if (r['@type'] === 'terminateSession') { changed = true; return transport.respond(r); } if (changed && r['@type'] === 'getActiveSessions') return { '@type': 'error', code: 500, message: 'private refresh' }; return transport.respond(r); };
  await devices.commit(plan); assert.match(devices.snapshot().notice, /请求已确认/); assert.match(devices.snapshot().error, /刷新失败/); assert.equal(devices.snapshot().stale, true);
  transport.handler = undefined; await devices.refresh(); assert.equal(devices.snapshot().items.length, 2); assert.equal(transport.changes().length, 1);
});
test('invalid list responses remain explicitly stale and never leak raw payloads', async t => {
  const { transport, devices } = setup(t); transport.handler = r => r['@type'] === 'getActiveSessions' ? sessions([device('0', true)]) : transport.respond(r);
  await devices.refresh(); assert.equal(devices.snapshot().loaded, false); assert.equal(devices.snapshot().stale, true); assert.match(devices.snapshot().error, /无法读取/); assert.equal(transport.changes().length, 0);
});
test('offline demo supports exact-ID single, all-other and independent bot revocation without touching the current session', async t => {
  const client = new TdClient(new DemoTransport(), 1500), devices = new AccountDevices(client); client.start(); t.after(async () => { devices.stop(); await client.stop(); });
  await devices.refresh(); assert.equal(devices.snapshot().items[0].id, current); assert.equal(devices.snapshot().items.length, 3); assert.equal(devices.snapshot().bot.userId, 9000);
  await devices.commit(await devices.prepare('one', desktop)); assert.equal(devices.snapshot().items.length, 2);
  await devices.commit(await devices.prepare('others')); assert.equal(devices.snapshot().items.length, 1); assert.equal(devices.snapshot().bot.userId, 9000);
  await devices.commit(await devices.prepare('bot', '9000')); assert.equal(devices.snapshot().botState, 'none'); assert.equal(devices.snapshot().items[0].id, current);
});
