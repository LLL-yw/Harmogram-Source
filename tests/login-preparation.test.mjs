import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyLoginPreparation, inspectLoginPreparation, parseApiCredentials, validateApiCredentials } from '../entry/src/main/ets/core/LoginPreparation.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { DemoLoginTransport } from '../entry/src/main/ets/core/DemoLoginTransport.ts';

// All values and transports here are synthetic; no account, filesystem or network is used.
const hash = 'aB0123456789cDefaB0123456789cDef';
const config = { apiId: 1, apiHash: hash, databaseEncryptionKey: 'A'.repeat(43) + '=', databaseDirectory: '/synthetic/db', filesDirectory: '/synthetic/files' };

test('decimal input accepts both int32 boundaries and surrounding whitespace without altering hash case', () => {
  assert.deepEqual(parseApiCredentials(' 1 ', ` ${hash} `), { apiId: 1, apiHash: hash });
  assert.deepEqual(parseApiCredentials('2147483647', hash), { apiId: 2147483647, apiHash: hash });
  assert.equal(parseApiCredentials('0000000001', hash).apiId, 1);
});

for (const value of ['', '0', '-1', '+1', '1.0', '1e3', '0x10', '1_000', '１', '1 2', '2147483648', '9999999999', '9007199254740991']) {
  test(`decimal API ID rejects ${JSON.stringify(value)} before conversion`, () => {
    assert.throws(() => parseApiCredentials(value, hash), /API ID 应为/);
    assert.ok(inspectLoginPreparation(value, hash, true).apiIdIssue);
  });
}

test('hash validation rejects incomplete, extra, nonhex and embedded control input without echoing it', () => {
  for (const value of ['f'.repeat(31), 'f'.repeat(33), 'g'.repeat(32), hash + 'private_suffix', hash.slice(0, 16) + '\n' + hash.slice(16), '私'.repeat(32)]) {
    assert.throws(() => parseApiCredentials('1', value), error => error.message === 'API Hash 应为 32 位十六进制字符' && !error.message.includes(value));
    assert.ok(inspectLoginPreparation('1', value, true).apiHashIssue);
  }
});

test('local inspection reports fields independently and never returns the entered credentials', () => {
  const result = inspectLoginPreparation('197654321', hash, true);
  assert.deepEqual(result, { checked: true, apiIdIssue: '', apiHashIssue: '', libraryAvailable: true });
  assert.equal(JSON.stringify(result).includes(hash), false);
  assert.equal(JSON.stringify(result).includes('197654321'), false);
  const invalid = inspectLoginPreparation('', '', false);
  assert.ok(invalid.apiIdIssue); assert.ok(invalid.apiHashIssue); assert.equal(invalid.libraryAvailable, false);
  assert.deepEqual(emptyLoginPreparation(), { checked: false, apiIdIssue: '', apiHashIssue: '', libraryAvailable: false });
});

test('valid field format remains independent of native library availability and cannot certify an account', () => {
  const result = inspectLoginPreparation('1', '0'.repeat(32), false);
  assert.equal(result.apiIdIssue, ''); assert.equal(result.apiHashIssue, ''); assert.equal(result.libraryAvailable, false);
  assert.deepEqual(Object.keys(result).sort(), ['apiHashIssue', 'apiIdIssue', 'checked', 'libraryAvailable']);
});

test('direct service callers reject invalid credentials before any transport start or request', async () => {
  for (const invalid of [
    { apiId: 2147483648 }, { apiId: 0 }, { apiId: -1 }, { apiId: 1.5 }, { apiId: NaN }, { apiId: Infinity }, { apiId: '1' },
    { apiHash: hash + '\n' }, { apiHash: hash + 'x' }, { apiHash: null }
  ]) {
    let starts = 0, sends = 0;
    const transport = { start() { starts++; }, send() { sends++; }, async stop() {} };
    const service = new TelegramService(new TdClient(transport, 100), { ...config, ...invalid });
    await assert.rejects(service.start(), /API (ID|Hash) 应为/);
    assert.equal(starts, 0); assert.equal(sends, 0);
    await service.stop();
  }
});

test('service accepts the int32 upper boundary and passes exact validated values only to its synthetic transport', async t => {
  class Recording extends DemoLoginTransport {
    requests = [];
    send(payload) { this.requests.push(JSON.parse(payload)); super.send(payload); }
  }
  const transport = new Recording(), service = new TelegramService(new TdClient(transport, 1500), { ...config, apiId: 2147483647 });
  t.after(() => service.stop()); await service.start();
  const parameters = transport.requests.find(r => r['@type'] === 'setTdlibParameters');
  assert.ok(parameters); assert.equal(parameters.api_id, 2147483647); assert.equal(parameters.api_hash, hash);
  assert.doesNotThrow(() => validateApiCredentials(parameters.api_id, parameters.api_hash));
});
