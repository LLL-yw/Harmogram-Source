import test from 'node:test';
import assert from 'node:assert/strict';
import { AccountProfiles, accountPaths, decodeAccountCatalog } from '../entry/src/main/ets/core/AccountProfiles.ts';
import { prepareAccountSwitch } from '../entry/src/main/ets/core/AccountSwitch.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';

function catalog() {
  const storage = { raw: undefined, next: 1, fail: false, async read() { return this.raw; }, async write(raw) { this.raw = raw; if (this.fail) throw new Error('flush'); }, async token() { return String(this.next++).padStart(32, '0'); } };
  return { storage, profiles: new AccountProfiles(storage) };
}
class RecordedDemo extends DemoTransport {
  requests = []; failDraft = false;
  start(callback) { this.callback = callback; super.start(callback); }
  send(payload) { const request = JSON.parse(payload); this.requests.push(request);
    if (request['@type'] === 'setChatDraftMessage' && this.failDraft) this.callback(JSON.stringify({ '@type': 'error', code: 400, message: 'synthetic draft failure', '@extra': request['@extra'] }));
    else super.send(payload);
  }
}
async function live(t) {
  const transport = new RecordedDemo(), service = new TelegramService(new TdClient(transport, 1000), { apiId: 1, apiHash: '0'.repeat(32), databaseDirectory: '/synthetic/db', filesDirectory: '/synthetic/files', databaseEncryptionKey: 'A'.repeat(43) + '=' });
  t.after(() => service.stop()); await service.start(); await service.loadChats(); await service.openChat(1);
  return { service, transport };
}

test('default paths and key alias remain compatible while profiles and demo use separate data, media and outgoing roots', () => {
  const a = accountPaths('/app/files', '/app/cache', 'legacy', false), id = 'a'.repeat(32), b = accountPaths('/app/files', '/app/cache', id, false), demo = accountPaths('/app/files', '/app/cache', id, true);
  assert.equal(a.database, '/app/files/tdlib'); assert.equal(a.media, '/app/cache/tdlib-media'); assert.equal(a.outgoing, '/app/files/outgoing');
  assert.equal(a.databaseAlias, 'harmogram.db.v1'); assert.equal(a.attachmentKey, 'unsubmitted_v1');
  for (const key of ['database', 'media', 'outgoing', 'attachmentKey']) { assert.notEqual(a[key], b[key]); assert.notEqual(b[key], demo[key]); }
  assert.notEqual(a.databaseAlias, b.databaseAlias); assert.notEqual(a.apiAlias, b.apiAlias);
  for (const bad of ['../old', 'legacy/../../', '', 'z'.repeat(32), ['legacy']]) assert.throws(() => accountPaths('/app/files', '/app/cache', bad, false));
  for (const root of ['/', '/app/../files', 'E:\\outside', '/app//files', '/app\0/files']) assert.throws(() => accountPaths(root, '/app/cache', id, false));
});

test('catalog adds, renames and persists active profiles without any credential fields or mutable snapshot aliases', async () => {
  const { profiles, storage } = catalog(); await profiles.load(); assert.equal(profiles.snapshot().active, 'legacy');
  await profiles.add('工作', () => true); const id = profiles.snapshot().profiles[1].id;
  await profiles.rename(id, '工作专用', () => true);
  await assert.rejects(profiles.add('工作专用', () => true));
  await assert.rejects(profiles.rename(id, '默认账号', () => true));
  let closes = 0; await profiles.select(id, async () => { ++closes; assert.equal(profiles.snapshot().active, 'legacy'); }, () => true);
  assert.equal(closes, 1); assert.equal(profiles.snapshot().active, id);
  assert.equal(decodeAccountCatalog(storage.raw).profiles[1].label, '工作专用'); assert.doesNotMatch(storage.raw, /apiHash|databaseKey|password/);
  const copy = profiles.snapshot(); copy.profiles[0].label = '污染'; assert.equal(profiles.snapshot().profiles[0].label, '默认账号');
});

test('malformed or uncertain catalog writes cannot silently create a new default or switch selection', async () => {
  const { profiles, storage } = catalog(); storage.raw = '{broken'; await assert.rejects(profiles.load()); assert.equal(profiles.snapshot().loaded, false);
  storage.raw = undefined; await profiles.load(); storage.fail = true;
  await assert.rejects(profiles.add('新配置', () => true)); assert.equal(profiles.snapshot().loaded, false);
  storage.fail = false; await profiles.load(); assert.equal(profiles.snapshot().profiles.length, 2);
  const id = profiles.snapshot().profiles[1].id;
  await assert.rejects(profiles.select(id, async () => { throw new Error('native close failed'); }, () => true));
  assert.equal(profiles.snapshot().active, 'legacy');
  for (const raw of [JSON.stringify({ version: 1, active: 'legacy', profiles: [] }), JSON.stringify({ version: 1, active: 'legacy', profiles: [{ id: 'legacy', label: 'a' }, { id: 'legacy', label: 'b' }] })]) assert.throws(() => decodeAccountCatalog(raw));
});

test('catalog rejects duplicate tokens, stale views and reentrant switching without a second close', async () => {
  const { profiles, storage } = catalog(); await profiles.load(); storage.token = async () => 'legacy';
  await assert.rejects(profiles.add('错误配置', () => true)); assert.equal(profiles.snapshot().profiles.length, 1);
  storage.token = async () => 'a'.repeat(32); await profiles.add('工作', () => true);
  let release, active = true; const work = profiles.select('a'.repeat(32), () => new Promise(resolve => { release = resolve; }), () => active);
  await assert.rejects(profiles.select('a'.repeat(32), async () => assert.fail('second close'), () => true));
  active = false; release(); await assert.rejects(work); assert.equal(profiles.snapshot().active, 'legacy');
});

test('actual Service flushes a normal text draft and fully closes before the selected catalog pointer changes', async t => {
  const { service, transport } = await live(t), { profiles } = catalog(); await profiles.load(); await profiles.add('另一个账号', () => true);
  service.composer.change('属于原账号的草稿');
  const id = profiles.snapshot().profiles[1].id; let closed = false;
  await profiles.select(id, () => prepareAccountSwitch(service, async () => { assert.equal(service.drafts.hasUnsaved(), false); await service.stop(); closed = true; }, () => true), () => true);
  assert.equal(closed, true); assert.equal(profiles.snapshot().active, id);
  assert.ok(transport.requests.some(row => row['@type'] === 'setChatDraftMessage' && row.draft_message?.content.text.text === '属于原账号的草稿'));
  assert.deepEqual(service.store.listChats(), []);
});

test('failed draft sync, hidden local attachments and unsubmitted topic or comment drafts block switching', async t => {
  const { service, transport } = await live(t); let closes = 0;
  service.composer.change('必须保留'); transport.failDraft = true;
  await assert.rejects(prepareAccountSwitch(service, async () => { ++closes; }, () => true)); assert.equal(closes, 0);
  transport.failDraft = false; await service.drafts.flushAll();
  service.composer.attach({ id: 'local', kind: 'document', path: '/synthetic/private/document', size: 2, fileName: 'sample.txt', width: 0, height: 0, duration: 0, mimeType: 'text/plain' });
  await service.openChat(2);
  await assert.rejects(prepareAccountSwitch(service, async () => { ++closes; }, () => true), /附件/);
  await service.openChat(1); service.composer.removeAttachment();
  const scope = service.topicComposer.open(11, 7); service.topicComposer.setText(scope, '话题草稿'); service.topicComposer.close(scope);
  await assert.rejects(prepareAccountSwitch(service, async () => { ++closes; }, () => true), /话题或评论/);
  assert.equal(closes, 0);
});
