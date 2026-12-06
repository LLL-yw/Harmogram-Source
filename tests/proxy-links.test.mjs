import test from 'node:test';
import assert from 'node:assert/strict';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { ProxyService } from '../entry/src/main/ets/core/ProxyService.ts';
import { parseProxyLink, isProxyLink, DEMO_SOCKS_LINK, DEMO_MTPROTO_LINK } from '../entry/src/main/ets/core/ProxyLinks.ts';
import { ProxyImportController } from '../entry/src/main/ets/core/ProxyImportController.ts';

test('official SOCKS5 links accept HTTPS, aliases and tg scheme variants', () => {
  for (const prefix of ['https://t.me/socks', 'http://telegram.me/socks', 'telegram.dog/socks', 'tg://socks', 'tg:socks']) {
    const value = `${prefix}?server=proxy.example.com&port=1080`;
    assert.equal(isProxyLink(value), true); const draft = parseProxyLink(value);
    assert.equal(draft.kind, 'socks5'); assert.equal(draft.server, 'proxy.example.com'); assert.equal(draft.port, 1080);
  }
});
test('proxy import rejects forged authorities, ports, fragments and non-proxy Telegram commands', () => {
  for (const value of ['https://t.me.evil.test/socks?server=a&port=1', 'https://t.me@evil.test/socks?server=a&port=1',
    'https://t.me:443/socks?server=a&port=1', 'file:///socks?server=a&port=1', 'javascript:alert(1)',
    'tg://login?token=abc', 'tg://socks?server=a&port=80#server=b', 'https://t.me/path/socks?server=a&port=1']) {
    assert.equal(isProxyLink(value), false); assert.throws(() => parseProxyLink(value));
  }
});
test('duplicate, malformed, cross-type and unknown parameters cannot select an ambiguous endpoint', () => {
  for (const suffix of ['server=a&server=b&port=1', 'server=a&%73erver=b&port=1', 'server=a&port=1&extra=x',
    'server=a&port=1&secret=x', 'server=a&port=1&', 'server=a&port=1e3', 'server=%00a&port=1', 'server=%20a&port=1',
    'server=%GG&port=1', 'server=a&port=65536', 'port=80', 'server=a&port=80&user=%0A']) {
    assert.throws(() => parseProxyLink(`tg://socks?${suffix}`));
  }
  assert.throws(() => parseProxyLink('tg://proxy?server=a&port=443&secret=' + 'a'.repeat(32) + '&pass=x'));
});
test('encoded SOCKS credentials retain UTF8, literal plus and equals with a single decode', () => {
  const draft = parseProxyLink('tg://socks?server=%3A%3A1&port=1080&user=%E5%B0%8F%E9%9B%A8&pass=a%2Bb%3Dc');
  assert.equal(draft.server, '::1'); assert.equal(draft.username, '小雨'); assert.equal(draft.password, 'a+b=c');
  assert.equal(parseProxyLink('tg://socks?server=a&port=1&pass=hello+world').password, 'hello world');
  assert.throws(() => parseProxyLink('tg://socks?server=%252Fwrong&port=1'));
});
test('MTProto imports normalize hexadecimal, base64 and base64url secrets into the API hex format', () => {
  const values = [Buffer.alloc(16, 42), Buffer.concat([Buffer.from([0xdd]), Buffer.alloc(16, 42)]),
    Buffer.concat([Buffer.from([0xee]), Buffer.alloc(16, 42), Buffer.from('example.com')])];
  for (const bytes of values) for (const encoded of [bytes.toString('hex'), bytes.toString('base64'), bytes.toString('base64url')]) {
    const draft = parseProxyLink(`https://t.me/proxy?server=a&port=443&secret=${encodeURIComponent(encoded)}`);
    assert.equal(draft.secret, bytes.toString('hex')); assert.equal(draft.kind, 'mtproto');
  }
});
test('invalid base64 padding, unsupported secret shapes and excessive input are rejected', () => {
  for (const secret of ['%%%x', 'A', 'AAAA=', 'AQ==A', 'AQ', 'AB', 'dd' + 'a'.repeat(28), 'ee' + 'a'.repeat(398)]) {
    assert.throws(() => parseProxyLink(`tg://proxy?server=a&port=443&secret=${encodeURIComponent(secret)}`));
  }
  assert.throws(() => parseProxyLink('tg://socks?server=' + 'x'.repeat(2048) + '&port=1'));
});
function fixture() {
  const calls = []; const commands = { refresh: async () => { calls.push('refresh'); }, save: async (draft, enable) => { calls.push({ draft, enable }); } };
  return { calls, commands, importer: new ProxyImportController(commands) };
}
test('preview does not make requests and its observable snapshot contains no authentication secrets', () => {
  const f = fixture(); f.importer.preview('tg://socks?server=a&port=80&user=private-user&pass=private-password');
  assert.equal(f.calls.length, 0); assert.equal(f.importer.snapshot().ready, true); assert.equal(f.importer.snapshot().hasAuth, true);
  const snapshot = JSON.stringify(f.importer.snapshot()); assert.ok(!snapshot.includes('private-user')); assert.ok(!snapshot.includes('private-password'));
});
test('canceling a preview leaves proxy configuration untouched and removes credentials', async () => {
  const f = fixture(); f.importer.preview(DEMO_MTPROTO_LINK); f.importer.cancel();
  assert.equal(f.importer.snapshot().ready, false); assert.equal(f.importer.snapshot().hasAuth, false);
  await assert.rejects(f.importer.confirm(true), /预览/); assert.equal(f.calls.length, 0);
});
test('confirmation refreshes before saving, honours save-only and consumes the preview exactly once', async () => {
  const f = fixture(); f.importer.preview(DEMO_SOCKS_LINK); await f.importer.confirm(false);
  assert.equal(f.calls[0], 'refresh'); assert.equal(f.calls[1].enable, false); assert.equal(f.importer.snapshot().saved, true);
  await assert.rejects(f.importer.confirm(true), /预览/); assert.equal(f.calls.length, 2);
});
test('stop during refresh and concurrent confirmation cannot submit an abandoned import', async () => {
  const f = fixture(); let finish; f.commands.refresh = () => new Promise(resolve => { finish = resolve; });
  f.importer.preview(DEMO_SOCKS_LINK); const flight = f.importer.confirm(true);
  await assert.rejects(f.importer.confirm(true), /预览/); f.importer.stop(); finish();
  await assert.rejects(flight, /未确认/); assert.equal(f.calls.length, 0); assert.equal(f.importer.snapshot().ready, false);
});
test('uncertain import errors redact upstream secrets and require a fresh preview', async () => {
  const f = fixture(); f.commands.save = async () => { throw new Error('private-password echoed by transport'); };
  f.importer.preview('tg://socks?server=a&port=80&pass=private-password');
  await assert.rejects(f.importer.confirm(true), error => !error.message.includes('private-password'));
  assert.ok(!JSON.stringify(f.importer.snapshot()).includes('private-password')); assert.equal(f.importer.snapshot().ready, false);
  await assert.rejects(f.importer.confirm(true), /预览/);
});
test('invalid replacement cannot leave a previously valid preview ready for confirmation', async () => {
  const f = fixture(); f.importer.preview(DEMO_SOCKS_LINK); assert.throws(() => f.importer.preview('https://evil.test/proxy'));
  assert.equal(f.importer.snapshot().ready, false); await assert.rejects(f.importer.confirm(true)); assert.equal(f.calls.length, 0);
});
test('shared importer and actual offline proxy service add only after explicit confirmation', async t => {
  const client = new TdClient(new DemoTransport()); client.start(); t.after(() => client.stop());
  const proxies = new ProxyService(client), importer = new ProxyImportController(proxies);
  importer.preview(DEMO_SOCKS_LINK); await proxies.refresh(); assert.equal(proxies.snapshot().items.length, 0);
  await importer.confirm(false); assert.equal(proxies.snapshot().items.length, 1); assert.equal(proxies.snapshot().items[0].enabled, false);
  importer.preview(DEMO_MTPROTO_LINK); await importer.confirm(true);
  assert.deepEqual(proxies.snapshot().items.map(item => item.enabled), [false, true]); assert.equal(proxies.snapshot().items[1].kind, 'mtproto');
});

test('reimporting the same proxy reuses its identifier and save-only preserves an already enabled configuration', async t => {
  const client = new TdClient(new DemoTransport()); client.start(); t.after(() => client.stop());
  const proxies = new ProxyService(client), importer = new ProxyImportController(proxies);
  importer.preview(DEMO_SOCKS_LINK); await importer.confirm(true);
  const id = proxies.snapshot().items[0].id;
  importer.preview(DEMO_SOCKS_LINK); await importer.confirm(false);
  assert.equal(proxies.snapshot().items.length, 1); assert.equal(proxies.snapshot().items[0].id, id); assert.equal(proxies.snapshot().items[0].enabled, true);
  await proxies.save(proxies.draft(id), false, id); assert.equal(proxies.snapshot().items[0].enabled, false);
});
