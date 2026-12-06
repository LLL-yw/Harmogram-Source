import test from 'node:test';
import assert from 'node:assert/strict';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';

class RecordedDemo extends DemoTransport {
  requests = [];
  overrides = new Map();
  start(callback) { this.callback = callback; super.start(callback); }
  reply(request, value) { this.callback(JSON.stringify({ ...value, '@extra': request['@extra'] })); }
  send(payload) {
    const request = JSON.parse(payload); this.requests.push(request);
    if (this.overrides.has(request['@type'])) {
      const override = this.overrides.get(request['@type']);
      const value = typeof override === 'function' ? override(request) : override;
      if (value) this.reply(request, value);
    } else super.send(payload);
  }
  calls(method) { return this.requests.filter(request => request['@type'] === method); }
}
async function fixture(t) {
  const transport = new RecordedDemo(), client = new TdClient(transport, 1000);
  const service = new TelegramService(client, { apiId: 1, apiHash: '0'.repeat(32), databaseDirectory: '/synthetic/db', filesDirectory: '/synthetic/files', databaseEncryptionKey: 'A'.repeat(43) + '=' });
  t.after(() => service.stop());
  await service.start(); await service.loadChats();
  const actor = service.passwordSettings;
  await actor.refresh();
  return { service, actor, transport };
}

test('normal Service supports password setup with email confirmation, password editing and removal', async t => {
  const { actor, transport } = await fixture(t);
  assert.equal(actor.snapshot().state.hasPassword, false);
  await actor.savePassword('', 'PRIVATE_FIRST_PASSWORD', 'PRIVATE_FIRST_PASSWORD', 'first hint', 'demo@example.com');
  assert.equal(actor.snapshot().state.hasPassword, false);
  assert.equal(actor.snapshot().state.pendingEmail, 'd***@example.com');
  await actor.confirmEmail('246810');
  assert.equal(actor.snapshot().state.hasPassword, true);
  assert.equal(actor.snapshot().state.hasRecoveryEmail, true);
  await actor.savePassword('PRIVATE_FIRST_PASSWORD', 'PRIVATE_SECOND_PASSWORD', 'PRIVATE_SECOND_PASSWORD', 'second hint');
  assert.equal(actor.snapshot().state.hint, 'second hint');
  assert.doesNotMatch(JSON.stringify(actor.snapshot()), /PRIVATE_FIRST_PASSWORD|PRIVATE_SECOND_PASSWORD|demo@example.com/);
  await actor.removePassword('PRIVATE_SECOND_PASSWORD');
  assert.equal(actor.snapshot().state.hasPassword, false);
  assert.equal(transport.calls('setPassword').length, 3);
});

test('recovery email verification can be resent, cancelled and replaced without changing the password', async t => {
  const { actor } = await fixture(t);
  await actor.savePassword('', 'PRIVATE_PASSWORD', 'PRIVATE_PASSWORD', 'hint');
  await actor.saveRecoveryEmail('PRIVATE_PASSWORD', 'first@example.com');
  await actor.resendEmail();
  await actor.cancelEmail();
  assert.equal(actor.snapshot().state.pendingEmail, '');
  assert.equal(actor.snapshot().state.hasRecoveryEmail, false);
  await actor.saveRecoveryEmail('PRIVATE_PASSWORD', 'second@example.com');
  await actor.confirmEmail('246810');
  assert.equal(actor.snapshot().state.hasRecoveryEmail, true);
  await actor.saveRecoveryEmail('PRIVATE_PASSWORD', '');
  assert.equal(actor.snapshot().state.hasRecoveryEmail, false);
});

test('forgotten password can recover through the requested email challenge and server reset waiting can be cancelled', async t => {
  const { actor, transport } = await fixture(t);
  await actor.savePassword('', 'OLD_PRIVATE_PASSWORD', 'OLD_PRIVATE_PASSWORD', 'hint', 'demo@example.com');
  await actor.confirmEmail('246810');
  await actor.requestRecovery();
  assert.equal(actor.snapshot().recoveryPattern, 'd***@example.com');
  await actor.recover('246810', 'NEW_PRIVATE_PASSWORD', 'NEW_PRIVATE_PASSWORD', 'new hint');
  assert.equal(actor.snapshot().state.hint, 'new hint');
  assert.equal(actor.snapshot().recoveryPattern, '');
  await actor.requestReset();
  assert.ok(actor.snapshot().state.pendingResetDate > Math.floor(Date.now() / 1000));
  await actor.cancelReset();
  assert.equal(actor.snapshot().state.pendingResetDate, 0);
  assert.equal(transport.calls('recoverPassword').length, 1);
});

test('changed account is rejected before using the previous account password or reading new private settings', async t => {
  const { actor, transport } = await fixture(t);
  const count = transport.calls('getPasswordState').length;
  transport.overrides.set('getMe', { '@type': 'user', id: 2000 });
  await assert.rejects(actor.savePassword('', 'PRIVATE_PASSWORD', 'PRIVATE_PASSWORD', 'hint'));
  assert.equal(transport.calls('getPasswordState').length, count);
  assert.equal(transport.calls('setPassword').length, 0);
  assert.equal(actor.snapshot().state, undefined);
});

test('background or page suspension blocks a mutation waiting for current settings', async t => {
  const { service, actor, transport } = await fixture(t);
  let held;
  transport.overrides.set('getPasswordState', request => { held = request; });
  const pending = actor.savePassword('', 'PRIVATE_PASSWORD', 'PRIVATE_PASSWORD', 'hint');
  while (!held) await new Promise(resolve => setTimeout(resolve, 1));
  service.setVisible(false);
  transport.reply(held, { '@type': 'passwordState', has_password: false, has_recovery_email_address: false, has_passport_data: false,
    password_hint: '', pending_reset_date: 0, recovery_email_address_code_info: null });
  await assert.rejects(pending);
  assert.equal(transport.calls('setPassword').length, 0);
  assert.equal(actor.snapshot().state, undefined);
});

test('bad input and mismatched password confirmation do not issue a password update', async t => {
  const { actor, transport } = await fixture(t);
  await assert.rejects(actor.savePassword('', 'one', 'two', 'hint'));
  await assert.rejects(actor.savePassword('', 'one', 'one', 'one'));
  await assert.rejects(actor.savePassword('', 'one', 'one', 'hint', 'invalid-email'));
  assert.equal(transport.calls('setPassword').length, 0);
  assert.equal(actor.snapshot().state.hasPassword, false);
});

test('a failed password update requires a state refresh and is not automatically retried', async t => {
  const { actor, transport } = await fixture(t);
  transport.overrides.set('setPassword', { '@type': 'error', code: 400, message: 'PRIVATE_SERVER_PASSWORD_ERROR' });
  await assert.rejects(actor.savePassword('', 'PRIVATE_PASSWORD', 'PRIVATE_PASSWORD', 'hint'));
  assert.equal(actor.snapshot().state, undefined);
  assert.doesNotMatch(JSON.stringify(actor.snapshot()), /PRIVATE_SERVER_PASSWORD_ERROR|PRIVATE_PASSWORD/);
  await assert.rejects(actor.savePassword('', 'PRIVATE_PASSWORD', 'PRIVATE_PASSWORD', 'hint'));
  assert.equal(transport.calls('setPassword').length, 1);
  await actor.refresh();
  transport.overrides.delete('setPassword');
  await actor.savePassword('', 'PRIVATE_PASSWORD', 'PRIVATE_PASSWORD', 'hint');
  assert.equal(actor.snapshot().state.hasPassword, true);
});
