import test from 'node:test';
import assert from 'node:assert/strict';
import { LoginCodes } from '../entry/src/main/ets/core/LoginCodes.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoLoginTransport } from '../entry/src/main/ets/core/DemoLoginTransport.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
const type = (name = 'TelegramMessage', length = 5) => ({ '@type': `authenticationCodeType${name}`, length });
const state = (extra = {}) => ({ '@type': 'authorizationStateWaitCode', code_info: { '@type': 'authenticationCodeInfo', phone_number: '+12025550123', type: type(), next_type: type('Sms'), timeout: 0, ...extra } });
const config = { apiId: 1, apiHash: '0'.repeat(32), databaseDirectory: '/synthetic-db', filesDirectory: '/synthetic-files', databaseEncryptionKey: 'A'.repeat(43) + '=' };
class Transport {
  callback; handler; requests = []; state = state();
  start(callback) { this.callback = callback; }
  send(payload) { const r = JSON.parse(payload); this.requests.push(r); const value = this.handler ? this.handler(r) : this.respond(r); if (value) this.reply(r, value); }
  respond(r) { return r['@type'] === 'getAuthorizationState' ? this.state : { '@type': 'ok' }; }
  reply(r, value) { this.callback?.(JSON.stringify({ ...value, '@extra': r['@extra'] })); }
  emit(value) { this.callback?.(JSON.stringify(value)); }
  async stop() { this.callback = undefined; }
}
function setup(t, timeout = 1000) {
  const transport = new Transport(), client = new TdClient(transport, timeout), clock = { value: 10000 }, applied = [];
  const codes = new LoginCodes(client, s => applied.push(s['@type']), () => clock.value);
  client.subscribe(update => { if (update['@type'] === 'updateAuthorizationState') codes.observe(update.authorization_state); });
  client.start(); codes.observe(transport.state); t.after(async () => { codes.stop(); await client.stop(); }); return { transport, client, codes, clock, applied };
}
test('code metadata masks its phone and computes a local ceiling countdown without polling', t => {
  const { codes, clock, transport } = setup(t); codes.observe(state({ timeout: 3 }));
  assert.equal(codes.snapshot().phoneHint, '号码：••••0123'); assert.equal(codes.snapshot().remaining, 3); assert.equal(codes.snapshot().canResend, false);
  clock.value += 2999; assert.equal(codes.snapshot().remaining, 1); clock.value++; assert.equal(codes.snapshot().remaining, 0); assert.equal(codes.snapshot().canResend, true);
  assert.equal(JSON.stringify(codes.snapshot()).includes('+12025550123'), false); assert.equal(transport.requests.length, 0);
});
test('numeric delivery validates length and code content before any submission', t => {
  const { codes, transport } = setup(t); assert.equal(codes.value(' 24680 '), '24680');
  for (const value of ['', '1234', '123456', '12 34', 'abcde', '123\n4']) assert.throws(() => codes.value(value)); assert.equal(transport.requests.length, 0);
});
test('code submission serializes refresh and resend and cannot be submitted twice concurrently', async t => {
  const { codes, transport } = setup(t); transport.handler = () => undefined;
  const work = codes.submit('24680'); assert.equal(codes.snapshot().busy, true); await assert.rejects(codes.refresh()); await assert.rejects(codes.resend()); await assert.rejects(codes.submit('24680'));
  assert.equal(transport.requests.length, 1); transport.reply(transport.requests[0], { '@type': 'ok' }); await work;
});
test('code acknowledgement awaits authorization instead of fabricating ready or permitting a duplicate', async t => {
  const { codes } = setup(t); await codes.submit('24680'); assert.equal(codes.snapshot().active, true); assert.equal(codes.snapshot().uncertain, true);
  assert.equal(codes.snapshot().canSubmit, false); assert.match(codes.snapshot().notice, /等待登录状态/); await assert.rejects(codes.submit('24680'));
});
test('ambiguous code-check failure blocks replay and hides private diagnostics', async t => {
  const { codes, transport } = setup(t); transport.handler = () => ({ '@type': 'error', code: 500, message: 'private code 24680' });
  await assert.rejects(codes.submit('24680'), /尚未确认/); assert.equal(codes.snapshot().canSubmit, false); assert.equal(JSON.stringify(codes.snapshot()).includes('24680'), false); assert.equal(transport.requests.length, 1);
});
test('word and phrase delivery preserve Unicode and spaces while rejecting controls and overlong input', t => {
  const { codes } = setup(t);
  for (const name of ['SmsWord', 'SmsPhrase']) { codes.observe(state({ type: type(name) })); assert.equal(codes.snapshot().input, 'words'); assert.equal(codes.value('春天 comes here'), '春天 comes here'); }
  assert.throws(() => codes.value('a\nb')); assert.throws(() => codes.value('😀'.repeat(129)));
});
test('caller, missed-call and Fragment input retain their distinct supported shapes', t => {
  const { codes } = setup(t); codes.observe(state({ type: type('FlashCall') })); assert.equal(codes.value('+12025550123'), '+12025550123'); assert.throws(() => codes.value('call*123'));
  for (const name of ['MissedCall', 'Fragment', 'Call']) { codes.observe(state({ type: type(name, 4) })); assert.equal(codes.value('1234'), '1234'); }
});
test('platform-specific or unknown current methods cannot accept input but may expose a supported fallback', t => {
  const { codes } = setup(t);
  for (const name of ['FirebaseAndroid', 'FirebaseIos', 'Future']) { codes.observe(state({ type: type(name) })); assert.equal(codes.snapshot().canSubmit, false); assert.equal(codes.snapshot().canResend, true); assert.throws(() => codes.value('12345')); }
  codes.observe(state({ type: { '@type': 'constructor', length: 5 }, next_type: null })); assert.equal(codes.snapshot().canSubmit, false); assert.equal(codes.snapshot().canResend, false);
});
test('malformed code information never fabricates an input, fallback or deadline', t => {
  const { codes } = setup(t);
  for (const code_info of [null, {}, { ...state().code_info, timeout: -1 }, { ...state().code_info, timeout: 86401 }, { ...state().code_info, timeout: 1.5 }, { ...state().code_info, phone_number: 'private bad value' }]) {
    codes.observe({ '@type': 'authorizationStateWaitCode', code_info }); const s = codes.snapshot(); assert.equal(s.canSubmit, false); assert.equal(s.canResend, false); assert.equal(s.remaining, 0); assert.ok(s.error); assert.equal(s.phoneHint, '');
  }
});
test('invalid numeric lengths and absent or unsupported next methods cannot permit a resend', t => {
  const { codes } = setup(t);
  for (const length of [0, -1, 33, 1.5, '5']) { codes.observe(state({ type: type('Sms', length), next_type: null })); assert.equal(codes.snapshot().canSubmit, false); }
  for (const next_type of [null, type('Future'), type('FirebaseAndroid')]) { codes.observe(state({ next_type })); assert.equal(codes.snapshot().canResend, false); }
});
test('equivalent refreshed metadata preserves input revision while a new deadline or delivery invalidates it', t => {
  const { codes, clock } = setup(t); codes.observe(state({ timeout: 10 })); const revision = codes.snapshot().inputRevision;
  clock.value += 1000; codes.observe(state({ timeout: 9 })); assert.equal(codes.snapshot().inputRevision, revision);
  codes.observe(state({ timeout: 20 })); assert.ok(codes.snapshot().inputRevision > revision); const renewed = codes.snapshot().inputRevision;
  codes.observe(state({ type: type('Sms') })); assert.ok(codes.snapshot().inputRevision > renewed);
});

test('expired zero-timeout reads never move the deadline forward or erase the same code input', t => {
  const { codes, clock } = setup(t); codes.observe(state({ timeout: 3 })); const revision = codes.snapshot().inputRevision;
  clock.value += 6000; codes.observe(state({ timeout: 0 })); assert.equal(codes.snapshot().inputRevision, revision);
  clock.value += 10000; codes.observe(state({ timeout: 0 })); assert.equal(codes.snapshot().inputRevision, revision); assert.equal(codes.snapshot().remaining, 0);
  codes.observe(state({ timeout: 5 })); assert.ok(codes.snapshot().inputRevision > revision);
});
test('countdown gate and missing next method refuse before any RPC', async t => {
  const { codes, transport } = setup(t); codes.observe(state({ timeout: 5 })); await assert.rejects(codes.resend());
  codes.observe(state({ next_type: null })); await assert.rejects(codes.resend()); assert.equal(transport.requests.length, 0);
});
test('resend rereads current state and obeys the newly reported countdown', async t => {
  const { codes, transport } = setup(t); transport.state = state({ timeout: 4 }); await assert.rejects(codes.resend(), /倒计时/);
  assert.deepEqual(transport.requests.map(r => r['@type']), ['getAuthorizationState']); assert.equal(codes.snapshot().remaining, 4);
});
test('changed phone or method at preflight prevents a setter even if a previous button was enabled', async t => {
  const { codes, transport } = setup(t); transport.state = state({ phone_number: '+12025550999' }); await assert.rejects(codes.resend(), /方式已更新/);
  assert.equal(transport.requests.some(r => r['@type'] === 'resendAuthenticationCode'), false); assert.equal(codes.snapshot().phoneHint, '号码：••••0999');
});
test('a confirmed resend uses the explicit user-request reason and reads back a new delivery', async t => {
  const { codes, transport } = setup(t); transport.handler = r => { if (r['@type'] === 'resendAuthenticationCode') { transport.state = state({ type: type('Sms'), next_type: type('Call'), timeout: 8 }); return { '@type': 'ok' }; } return transport.respond(r); };
  await codes.resend(); assert.deepEqual(transport.requests.map(r => r['@type']), ['getAuthorizationState', 'resendAuthenticationCode', 'getAuthorizationState']);
  assert.equal(transport.requests[1].reason['@type'], 'resendCodeReasonUserRequest'); assert.equal(codes.snapshot().delivery, '短信验证码'); assert.equal(codes.snapshot().remaining, 8); assert.match(codes.snapshot().notice, /已确认/);
});
test('concurrent resend calls share one preflight and one mutation', async t => {
  const { codes, transport } = setup(t); transport.handler = r => r['@type'] === 'getAuthorizationState' && transport.requests.length === 1 ? undefined : transport.respond(r);
  const a = codes.resend(), b = codes.resend(); assert.equal(a, b); assert.equal(codes.snapshot().busy, true); transport.reply(transport.requests[0], state()); await Promise.all([a, b]);
  assert.equal(transport.requests.filter(r => r['@type'] === 'resendAuthenticationCode').length, 1); assert.equal(codes.snapshot().busy, false);
});
test('live authorization changes invalidate a late preflight response', async t => {
  const { codes, transport } = setup(t); transport.handler = () => undefined; const work = codes.resend(); const rejected = assert.rejects(work, /步骤已更新/);
  transport.emit({ '@type': 'updateAuthorizationState', authorization_state: state({ type: type('Sms') }) }); transport.reply(transport.requests[0], state()); await rejected;
  assert.equal(codes.snapshot().delivery, '短信验证码'); assert.equal(transport.requests.length, 1);
});
test('a live new challenge before acknowledgement is authoritative without redundant post-read', async t => {
  const { codes, transport } = setup(t); transport.handler = r => { if (r['@type'] === 'resendAuthenticationCode') { transport.emit({ '@type': 'updateAuthorizationState', authorization_state: state({ type: type('Sms'), timeout: 7 }) }); return { '@type': 'ok' }; } return transport.respond(r); };
  await codes.resend(); assert.equal(codes.snapshot().remaining, 7); assert.equal(transport.requests.length, 2); assert.match(codes.snapshot().notice, /已确认/);
});
test('malformed fresh authorization cannot replace a known challenge or request a resend', async t => {
  const { codes, transport } = setup(t); transport.state = { '@type': 'user', id: 1 }; await assert.rejects(codes.refresh(), /状态读取不完整/);
  assert.equal(codes.snapshot().delivery, 'Telegram 已登录设备中的消息'); assert.equal(transport.requests.length, 1);
});
test('ambiguous mutation failure hides diagnostics, blocks replay and recovers only through a fresh read', async t => {
  const { codes, transport, clock } = setup(t); transport.handler = r => r['@type'] === 'resendAuthenticationCode' ? { '@type': 'error', code: 500, message: 'private +12025550123 secret' } : transport.respond(r);
  await assert.rejects(codes.resend(), /尚未确认/); assert.equal(codes.snapshot().uncertain, true); clock.value += 999000; await assert.rejects(codes.resend());
  assert.equal(transport.requests.filter(r => r['@type'] === 'resendAuthenticationCode').length, 1); assert.equal(JSON.stringify(codes.snapshot()).includes('secret'), false);
  await codes.refresh(); assert.equal(codes.snapshot().uncertain, false); assert.equal(codes.snapshot().canResend, true);
});
test('timeout performs no automatic replay', async t => {
  const { codes, transport } = setup(t, 25); transport.handler = r => r['@type'] === 'resendAuthenticationCode' ? undefined : transport.respond(r);
  await assert.rejects(codes.resend(), /尚未确认/); assert.equal(codes.snapshot().uncertain, true); assert.equal(transport.requests.length, 2);
});
test('acknowledgement followed by read failure remains confirmed without another mutation', async t => {
  const { codes, transport } = setup(t); transport.handler = r => r['@type'] === 'getAuthorizationState' && transport.requests.length > 2 ? { '@type': 'error', code: 500, message: 'private' } : transport.respond(r);
  await codes.resend(); assert.match(codes.snapshot().notice, /已确认/); assert.equal(codes.snapshot().uncertain, true); assert.match(codes.snapshot().error, /新状态/); await assert.rejects(codes.resend());
  assert.equal(transport.requests.filter(r => r['@type'] === 'resendAuthenticationCode').length, 1);
});
test('server flood waits use only bounded explicit duration and never expose raw details', async t => {
  const { codes, transport, clock } = setup(t); transport.handler = r => r['@type'] === 'resendAuthenticationCode' ? { '@type': 'error', code: 429, message: 'Too Many Requests: retry after 10 private' } : transport.respond(r);
  await assert.rejects(codes.resend(), /过于频繁/); assert.equal(codes.snapshot().remaining, 10); assert.equal(codes.snapshot().error.includes('private'), false);
  clock.value += 10000; assert.equal(codes.snapshot().canResend, true);
});
test('unknown flood duration disables another mutation until refresh without inventing a countdown', async t => {
  const { codes, transport } = setup(t); transport.handler = r => r['@type'] === 'resendAuthenticationCode' ? { '@type': 'error', code: 429, message: 'private failure' } : transport.respond(r);
  await assert.rejects(codes.resend()); assert.equal(codes.snapshot().uncertain, true); assert.equal(codes.snapshot().remaining, 0); assert.equal(codes.snapshot().canResend, false);
});
test('ready transition and stop clear private challenge state; late read cannot resurrect it', async t => {
  const { codes, transport, client, applied } = setup(t); transport.state = { '@type': 'authorizationStateReady' }; await codes.refresh(); assert.deepEqual(applied, ['authorizationStateReady']); assert.equal(codes.snapshot().phoneHint, '');
  codes.observe(state()); transport.handler = () => undefined; const work = codes.refresh(); const rejected = assert.rejects(work, /关闭/); codes.stop(); await client.stop(); await rejected; assert.equal(codes.snapshot().phoneHint, ''); assert.equal(codes.snapshot().active, false);
});
test('startup authorization reply cannot overwrite a newer phone or ready update', async t => {
  for (const name of ['authorizationStateWaitPhoneNumber', 'authorizationStateReady']) {
    const transport = new Transport(), client = new TdClient(transport), service = new TelegramService(client, config);
    transport.handler = r => r['@type'] === 'getAuthorizationState' ? undefined : r['@type'] === 'getMe' ? { '@type': 'user', id: 1000, type: { '@type': 'userTypeRegular' } } : r['@type'] === 'loadChats' ? { '@type': 'error', code: 404, message: 'end' } : { '@type': 'ok' };
    const work = service.start(); transport.emit({ '@type': 'updateAuthorizationState', authorization_state: { '@type': name } }); transport.reply(transport.requests[0], { '@type': 'authorizationStateWaitTdlibParameters' }); await work;
    assert.equal(service.auth.state, name); assert.equal(transport.requests.some(r => r['@type'] === 'setTdlibParameters'), false); await service.stop();
  }
});
test('service refuses malformed code locally and sanitizes remote code-check failures', async () => {
  const transport = new Transport(), client = new TdClient(transport), service = new TelegramService(client, config); transport.handler = r => r['@type'] === 'checkAuthenticationCode' ? { '@type': 'error', code: 400, message: 'private code' } : transport.respond(r);
  await service.start(); await assert.rejects(service.submitAuthorization('1234'), /5 位/); assert.equal(transport.requests.some(r => r['@type'] === 'checkAuthenticationCode'), false);
  await assert.rejects(service.submitAuthorization('12345'), error => !error.message.includes('private') && /验证码未通过/.test(error.message)); await service.stop();
});
test('explicit synthetic login supports phone, countdown, two delivery changes and demo chats without native transport', async () => {
  const clock = { value: 10000 }, client = new TdClient(new DemoLoginTransport(new DemoTransport(), () => clock.value)), service = new TelegramService(client, config);
  await service.start(); assert.equal(service.auth.state, 'authorizationStateWaitPhoneNumber'); await service.submitAuthorization('+12025550123'); assert.equal(service.auth.state, 'authorizationStateWaitCode');
  clock.value += 12000; await service.loginCodes.refresh(); await service.loginCodes.resend(); assert.equal(service.loginCodes.snapshot().delivery, '短信验证码');
  clock.value += 8000; await service.loginCodes.refresh(); await service.loginCodes.resend(); assert.equal(service.loginCodes.snapshot().delivery, '语音来电验证码'); assert.equal(service.loginCodes.snapshot().canResend, false);
  await assert.rejects(service.submitAuthorization('11111'), /验证码未通过/); await service.submitAuthorization('24680'); assert.equal(service.auth.state, 'authorizationStateReady'); await service.stop();
});
