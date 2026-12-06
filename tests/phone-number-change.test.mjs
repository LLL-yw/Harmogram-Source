import test from 'node:test';
import assert from 'node:assert/strict';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { PhoneNumberChange } from '../entry/src/main/ets/core/PhoneNumberChange.ts';

class RecordedDemo extends DemoTransport {
  requests = [];
  overrides = new Map();
  start(callback) { this.callback = callback; super.start(callback); }
  send(payload) {
    const request = JSON.parse(payload); this.requests.push(request);
    if (this.overrides.has(request['@type'])) {
      const override = this.overrides.get(request['@type']);
      const value = typeof override === 'function' ? override(request) : override;
      this.callback(JSON.stringify({ ...value, '@extra': request['@extra'] }));
    } else super.send(payload);
  }
  calls(method) { return this.requests.filter(request => request['@type'] === method); }
}
async function fixture(t, injectClock = false) {
  const transport = new RecordedDemo(), client = new TdClient(transport, 1000), clock = { now: 100000 };
  const service = new TelegramService(client, { apiId: 1, apiHash: '0'.repeat(32), databaseDirectory: '/synthetic/db', filesDirectory: '/synthetic/files', databaseEncryptionKey: 'A'.repeat(43) + '=' });
  await service.start(); await service.loadChats();
  const actor = injectClock ? new PhoneNumberChange(client, () => service.auth.state === 'authorizationStateReady' && service.visible, () => clock.now) : service.phoneNumberChange;
  t.after(async () => { actor.stop(); await service.stop(); });
  await actor.refresh();
  return { actor, service, transport, clock };
}

test('normal Service changes its own phone after explicit code confirmation and shows only masked numbers', async t => {
  const { actor, transport } = await fixture(t);
  assert.equal(actor.snapshot().currentHint, '••••0123');
  await actor.send('+15555550111');
  assert.equal(actor.snapshot().targetHint, '••••0111');
  assert.equal(actor.snapshot().delivery, '短信验证码');
  assert.doesNotMatch(JSON.stringify(actor.snapshot()), /15555550111|12025550123/);
  await actor.confirm('24680');
  assert.equal(actor.snapshot().currentHint, '••••0111');
  assert.equal(actor.snapshot().targetHint, '');
  assert.equal(transport.calls('checkPhoneNumberCode').length, 1);
});

test('server timeout gates explicit resend and supports a changed code delivery', async t => {
  const { actor, transport, clock } = await fixture(t, true);
  await actor.send('+15555550111');
  await assert.rejects(actor.resend());
  assert.equal(transport.calls('resendPhoneNumberCode').length, 0);
  clock.now += 30000;
  assert.equal(actor.snapshot().canResend, true);
  await actor.resend();
  assert.equal(actor.snapshot().delivery, '语音来电验证码');
  assert.equal(actor.snapshot().canResend, false);
  await actor.confirm('24680');
  assert.equal(actor.snapshot().currentHint, '••••0111');
});

test('changed account prevents using an old pending phone change code', async t => {
  const { actor, transport } = await fixture(t);
  await actor.send('+15555550111');
  transport.overrides.set('getMe', { '@type': 'user', id: 2000, phone_number: '12025550123' });
  await assert.rejects(actor.confirm('24680'));
  assert.equal(transport.calls('checkPhoneNumberCode').length, 0);
  assert.equal(actor.snapshot().loaded, false);
});

test('wrong target in returned challenge and malformed code cannot complete a phone change', async t => {
  const { actor, transport } = await fixture(t);
  transport.overrides.set('sendPhoneNumberCode', { '@type': 'authenticationCodeInfo', phone_number: '+16666660111',
    type: { '@type': 'authenticationCodeTypeSms', length: 5 }, next_type: null, timeout: 0 });
  await assert.rejects(actor.send('+15555550111'));
  assert.equal(actor.snapshot().canConfirm, false);
  await assert.rejects(actor.confirm('24680'));
  assert.equal(transport.calls('checkPhoneNumberCode').length, 0);
  transport.overrides.delete('sendPhoneNumberCode');
  await actor.refresh(); await actor.send('+15555550111');
  await assert.rejects(actor.confirm('short'));
  await assert.rejects(actor.confirm('1234'));
  assert.equal(transport.calls('checkPhoneNumberCode').length, 0);
});

test('background and page exit revoke the previous code and preserve the original phone', async t => {
  const { actor, service, transport } = await fixture(t);
  await actor.send('+15555550111');
  service.setVisible(false); service.setVisible(true);
  assert.equal(actor.snapshot().canConfirm, false);
  await assert.rejects(actor.confirm('24680'));
  await actor.refresh();
  assert.equal(actor.snapshot().currentHint, '••••0123');
  assert.equal(transport.calls('checkPhoneNumberCode').length, 0);
});
