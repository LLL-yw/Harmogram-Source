import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { ProxyService, emptyProxyDraft, proxyObject } from '../entry/src/main/ets/core/ProxyService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { AttachmentRetention, safeAttachmentName } from '../entry/src/main/ets/core/AttachmentRetention.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { MessageSender } from '../entry/src/main/ets/core/MessageSender.ts';

const draft = (patch = {}) => ({ ...emptyProxyDraft(), server: 'proxy.example.com', ...patch });
class Transport {
  requests = []; handlers = new Map(); callback;
  start(callback) { this.callback = callback; }
  send(payload) { const request = JSON.parse(payload); this.requests.push(request); const response = this.handlers.get(request['@type'])?.(request); if (response) this.reply(request, response); }
  reply(request, response) { this.callback(JSON.stringify({ ...response, '@extra': request['@extra'] })); }
  async stop() {}
}
const raw = (id = 1) => ({ '@type': 'addedProxy', id, is_enabled: false, comment: 'test', proxy: proxyObject(draft({ password: 'private-password' })) });
test('proxy validation rejects invalid addresses, ports and controls before any request', () => {
  for (const server of ['', 'http://example.com', 'a/b', '-bad.com', 'bad-.com', '1.2.3.999', 'a..b', '1:::2', '1:2:3']) assert.throws(() => proxyObject(draft({ server })));
  for (const server of ['127.0.0.1', '::1', '2001:db8::1', 'proxy.example.com', '1:2:3:4:5:6:7:8']) assert.equal(proxyObject(draft({ server })).server, server);
  for (const port of [0, 65536, 1.2, NaN]) assert.throws(() => proxyObject(draft({ port })));
  assert.throws(() => proxyObject(draft({ password: 'x\ny' })), /认证/);
  assert.throws(() => proxyObject(draft({ comment: 'x'.repeat(101) })), /备注/);
});
test('proxy payload uses pinned nested schema and checks MTProto secret bounds', () => {
  assert.deepEqual(proxyObject(draft({ kind: 'http', username: 'u', password: 'p', httpOnly: true })).type,
    { '@type': 'proxyTypeHttp', username: 'u', password: 'p', http_only: true });
  for (const secret of ['a'.repeat(32), 'dd' + 'a'.repeat(32), 'ee' + 'a'.repeat(396)]) assert.equal(proxyObject(draft({ kind: 'mtproto', secret })).type.secret, secret);
  for (const secret of ['', 'x'.repeat(32), 'aa' + 'a'.repeat(32), 'ee' + 'a'.repeat(398), 'ee' + 'a'.repeat(32)]) assert.throws(() => proxyObject(draft({ kind: 'mtproto', secret })));
});
test('offline proxy CRUD, edit, switch, disable and synthetic ping work before authorization', async t => {
  const client = new TdClient(new DemoTransport()); client.start(); t.after(() => client.stop());
  const proxies = new ProxyService(client); await proxies.refresh();
  await proxies.save(draft({ password: 'secret-password' }), true);
  await proxies.save(draft({ kind: 'http', port: 8080 }), false);
  assert.deepEqual(proxies.snapshot().items.map(item => item.enabled), [true, false]);
  assert.ok(!JSON.stringify(proxies.snapshot()).includes('secret-password'));
  assert.equal(proxies.draft(1).password, 'secret-password');
  await proxies.enable(2); assert.deepEqual(proxies.snapshot().items.map(item => item.enabled), [false, true]);
  await proxies.save(draft({ kind: 'mtproto', secret: 'a'.repeat(32), port: 443 }), true, 2);
  assert.equal(proxies.snapshot().items[1].kind, 'mtproto'); assert.equal(await proxies.ping(2), 123);
  await proxies.disable(); assert.ok(proxies.snapshot().items.every(item => !item.enabled));
  await proxies.remove(2); assert.equal(proxies.snapshot().items.length, 1);
});
test('proxy requests serialize and stop discards late responses and private state', async t => {
  const transport = new Transport(), client = new TdClient(transport); client.start(); t.after(() => client.stop());
  const proxies = new ProxyService(client), flight = proxies.refresh();
  assert.equal(proxies.snapshot().busy, true); await assert.rejects(proxies.refresh(), /正在处理/);
  proxies.stop(); transport.reply(transport.requests[0], { '@type': 'addedProxies', proxies: [raw()] });
  await assert.rejects(flight, /关闭/); assert.equal(proxies.snapshot().items.length, 0);
  await assert.rejects(proxies.save(draft(), true), /关闭/);
});
test('proxy failures redact echoed credentials and require refresh after uncertain mutation', async t => {
  const transport = new Transport(), client = new TdClient(transport); client.start(); t.after(() => client.stop());
  transport.handlers.set('getProxies', () => ({ '@type': 'addedProxies', proxies: [raw()] }));
  transport.handlers.set('editProxy', () => ({ '@type': 'error', code: 400, message: 'private-password failed' }));
  const proxies = new ProxyService(client); await proxies.refresh();
  await assert.rejects(proxies.save(draft({ password: 'private-password' }), true, 1), error => !error.message.includes('private-password'));
  assert.ok(!JSON.stringify(proxies.snapshot()).includes('private-password')); assert.equal(proxies.snapshot().items.length, 0);
  await assert.rejects(proxies.save(draft(), true), /刷新/);
  await proxies.refresh(); assert.equal(proxies.snapshot().items.length, 1);
});
test('proxy mutations and ping use the new TDLib field layout', async t => {
  const transport = new Transport(), client = new TdClient(transport); client.start(); t.after(() => client.stop());
  transport.handlers.set('getProxies', () => ({ '@type': 'addedProxies', proxies: [raw()] }));
  transport.handlers.set('addProxy', () => raw()); transport.handlers.set('editProxy', () => raw());
  transport.handlers.set('pingProxy', () => ({ '@type': 'seconds', seconds: 0.2 }));
  const proxies = new ProxyService(client); await proxies.refresh(); await proxies.save(draft(), true);
  await proxies.save(draft(), false, 1); assert.equal(await proxies.ping(1), 200);
  const add = transport.requests.find(value => value['@type'] === 'addProxy');
  assert.equal(add.proxy['@type'], 'proxy'); assert.equal(add.server, undefined); assert.equal(add.comment, '');
  const edit = transport.requests.find(value => value['@type'] === 'editProxy'); assert.equal(edit.proxy_id, 1);
  const ping = transport.requests.find(value => value['@type'] === 'pingProxy'); assert.equal(ping.proxy_id, undefined); assert.equal(ping.proxy['@type'], 'proxy');
});

function retentionFixture() {
  let names = []; const files = new Map(), removed = []; let failSave = false;
  const adapter = { read: async () => [...names], save: async next => { if (failSave) throw new Error('disk'); names = [...next]; },
    files: () => [...files].map(([name, size]) => ({ name, size })), remove: async name => { files.delete(name); removed.push(name); } };
  return { adapter, files, removed, names: () => names, fail: value => { failSave = value; }, ledger: new AttachmentRetention(adapter) };
}
test('retention paths reject traversal, nested paths and non-owned names', () => {
  for (const name of ['../1-1-a', '1-1-a/b', '1-1-a\\b', 'database', '1-1-a\0']) assert.equal(safeAttachmentName(name), false);
  assert.equal(safeAttachmentName('123-1-图片.jpg'), true);
});
test('cleanup preserves current drafts, submitted and unknown old files', async () => {
  const f = retentionFixture(); f.files.set('old-unknown', 30);
  await f.ledger.register('123-1-selected'); f.files.set('123-1-selected', 10);
  await f.ledger.register('123-2-sent'); f.files.set('123-2-sent', 20); await f.ledger.protect('123-2-sent');
  assert.deepEqual(await f.ledger.summary(), { bytes: 60, protectedBytes: 60, reclaimableCount: 0, reclaimableBytes: 0 });
  assert.equal(await f.ledger.cleanup(), 0); await f.ledger.release('123-2-sent'); assert.equal(f.files.size, 3);
  await f.ledger.release('123-1-selected'); assert.deepEqual(f.removed, ['123-1-selected']);
});
test('restart reclaims interrupted never-submitted files but keeps durable submission protection', async () => {
  const f = retentionFixture();
  for (const name of ['123-1-orphan', '123-2-sent']) { await f.ledger.register(name); f.files.set(name, 10); }
  await f.ledger.protect('123-2-sent');
  const restarted = new AttachmentRetention(f.adapter); assert.equal((await restarted.summary()).reclaimableCount, 1);
  assert.equal(await restarted.cleanup(), 1); assert.deepEqual([...f.files.keys()], ['123-2-sent']);
});
test('failed protection persists no transition and blocks sending; cleanup stays safe', async () => {
  const f = retentionFixture(); await f.ledger.register('123-1-pending'); f.files.set('123-1-pending', 20);
  f.fail(true); await assert.rejects(f.ledger.protect('123-1-pending'), /disk/);
  assert.deepEqual(f.names(), ['123-1-pending']); assert.equal((await f.ledger.summary()).reclaimableCount, 0);
  f.fail(false); await f.ledger.protect('123-1-pending'); await f.ledger.release('123-1-pending'); assert.equal(f.files.size, 1);
});
test('concurrent registration, protection and cleanup cannot delete a source in use', async () => {
  const f = retentionFixture(); f.files.set('123-1-active', 10);
  await Promise.all([f.ledger.register('123-1-active'), f.ledger.cleanup(), f.ledger.protect('123-1-active')]);
  assert.equal(f.files.size, 1); assert.equal(await new AttachmentRetention(f.adapter).cleanup(), 0);
});
test('attachment send waits for durable protection and rechecks stop after it completes', async t => {
  const transport = new Transport(), client = new TdClient(transport); client.start(); t.after(() => client.stop());
  let release; const gate = new Promise(resolve => { release = resolve; });
  const sender = new MessageSender(client, new ChatStore(), {}, { mediaAccess: () => ({ allowed: true }) }, { protect: () => gate, release: async () => {} });
  const file = { id: '1', path: '/outgoing/123-1-file', fileName: 'test.txt', kind: 'document', size: 1, width: 0, height: 0, duration: 0, mimeType: 'text/plain' };
  const flight = sender.sendAttachment(1, file, '', [], 0, () => true); await delay(0);
  assert.equal(transport.requests.length, 0); sender.stop(); release(); await assert.rejects(flight, /切换|关闭/);
  assert.equal(transport.requests.length, 0);
});
test('attachment send does not reach TDLib when protection storage fails', async t => {
  const transport = new Transport(), client = new TdClient(transport); client.start(); t.after(() => client.stop());
  const sender = new MessageSender(client, new ChatStore(), {}, { mediaAccess: () => ({ allowed: true }) }, { protect: async () => { throw new Error('disk'); }, release: async () => {} });
  const file = { id: '1', path: '/outgoing/123-1-file', fileName: 'test.txt', kind: 'document', size: 1, width: 0, height: 0, duration: 0, mimeType: 'text/plain' };
  await assert.rejects(sender.sendAttachment(1, file, '', [], 0, () => true), /disk/); assert.equal(transport.requests.length, 0);
});

test('an uncertain timed-out attachment remains protected when removed and after restart', async t => {
  const f = retentionFixture(), name = '123-1-timeout'; await f.ledger.register(name); f.files.set(name, 129);
  const transport = new Transport(), client = new TdClient(transport, 20); client.start(); t.after(() => client.stop());
  const storage = { protect: async () => f.ledger.protect(name), release: async () => f.ledger.release(name) };
  const sender = new MessageSender(client, new ChatStore(), {}, { mediaAccess: () => ({ allowed: true }) }, storage);
  const file = { id: name, path: `/outgoing/${name}`, fileName: 'test.txt', kind: 'document', size: 129, width: 0, height: 0, duration: 0, mimeType: 'text/plain' };
  await assert.rejects(sender.sendAttachment(1, file, '', [], 0, () => true), /暂未确认/);
  assert.equal(transport.requests.length, 1); await storage.release(file);
  assert.equal(await new AttachmentRetention(f.adapter).cleanup(), 0); assert.equal(f.files.get(name), 129);
});
