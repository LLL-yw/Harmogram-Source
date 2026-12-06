import test from 'node:test';
import assert from 'node:assert/strict';
import { directoryContacts } from '../entry/src/main/ets/core/SocialModels.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { SocialService } from '../entry/src/main/ets/core/SocialService.ts';
import { setImmediate as turn } from 'node:timers/promises';
const user = (id, name, username = '', extra = {}) => ({ id, name, username, deleted: false, isBot: false, ...extra });
test('directory matches trimmed names and case-insensitive @usernames without changing input order', () => {
  const users = [user(2, 'Bob', 'bob_demo'), user(1, 'Alice', 'alice_demo')];
  assert.deepEqual(directoryContacts(users, ' @BOB ').map(value => value.id), [2]);
  assert.deepEqual(directoryContacts(users, 'ali').map(value => value.id), [1]); assert.equal(users[0].id, 2);
});
test('directory omits deleted/bot users and returns sorted isolated profile copies', () => {
  const users = [user(3, 'B'), user(2, 'A'), user(1, 'A'), user(4, 'Bot', '', { isBot: true }), user(5, 'Gone', '', { deleted: true })];
  const found = directoryContacts(users, ''); assert.deepEqual(found.map(value => value.id), [1, 2, 3]);
  found[0].name = 'changed'; assert.equal(users[2].name, 'A');
});
class RecordedDemo extends DemoTransport {
  requests = []; special = new Map(); onEvent;
  start(callback) { this.onEvent = callback; super.start(callback); }
  send(payload) { const request = JSON.parse(payload); this.requests.push(request); const handler = this.special.get(request['@type']);
    if (handler) { const value = typeof handler === 'function' ? handler(request) : handler; setTimeout(() => this.onEvent?.(JSON.stringify({ ...value, '@extra': request['@extra'] })), 5); }
    else super.send(payload);
  }
}
async function setup(t) {
  const transport = new RecordedDemo(), service = new TelegramService(new TdClient(transport, 1000), { apiId: 1, apiHash: 'a'.repeat(32),
    databaseDirectory: '', filesDirectory: '', databaseEncryptionKey: 'A'.repeat(43) + '=' });
  t.after(() => service.stop()); await service.start(); await service.social.me(); return { transport, social: service.social };
}
test('contact pages deduplicate safe IDs, exclude self/bot/deleted and hydrate at most four profiles concurrently', async t => {
  let callback, maximum = 0;
  const held = [], store = new ChatStore();
  const rawUser = id => ({ '@type': 'user', id, first_name: `User ${id}`, type: { '@type': id === 10003 ? 'userTypeBot' : id === 10004 ? 'userTypeDeleted' : 'userTypeRegular' } });
  const respond = (request, value) => callback(JSON.stringify({ ...value, '@extra': request['@extra'] }));
  // Count requests until their actual response, without timer ordering or background demo traffic.
  const transport = { start(fn) { callback = fn; }, send(payload) {
    const request = JSON.parse(payload);
    if (request['@type'] === 'getMe') respond(request, rawUser(1000));
    else if (request['@type'] === 'getContacts') respond(request, { '@type': 'users', user_ids: [1000, 10000, 10000, ...Array.from({ length: 42 }, (_, i) => 10001 + i), 0, -1, 1.5, 'invalid'] });
    else if (request['@type'] === 'getUser') { held.push(request); maximum = Math.max(maximum, held.length); }
    else throw new Error(`Unexpected contact request: ${request['@type']}`);
  }, async stop() {} };
  const client = new TdClient(transport), social = new SocialService(client, store);
  t.after(async () => { social.stop(); await client.stop(); store.clear(); }); client.start(); await social.me();
  async function pageAt(offset = 0) {
    const pending = social.contacts(offset);
    await turn();
    while (held.length) {
      const batch = held.splice(0);
      for (const request of batch) respond(request, rawUser(request.user_id));
      await turn();
    }
    return pending;
  }
  const page = await pageAt(); assert.equal(page.total, 44); assert.equal(page.nextOffset, 40); assert.equal(page.users.length, 37);
  assert.equal(maximum, 4); assert.equal(page.users.some(value => [1000, 10003, 10004].includes(value.id)), false);
  const next = await pageAt(40); assert.equal(next.nextOffset, 44); assert.equal(next.users.length, 4); assert.equal(maximum, 4);
});
test('invalid contact offsets are rejected before querying the server', async t => {
  const { transport, social } = await setup(t), before = transport.requests.length;
  for (const offset of [-1, 1.5, NaN, Number.MAX_SAFE_INTEGER + 1]) await assert.rejects(social.contacts(offset));
  assert.equal(transport.requests.length, before);
});
test('unexpected contact response types cannot be silently interpreted as an empty address book', async t => {
  const { transport, social } = await setup(t); transport.special.set('getContacts', { '@type': 'unexpected', user_ids: [] });
  await assert.rejects(social.contacts(), /格式无效/);
});
test('reading the demo directory does not add contacts, open chats or send messages', async t => {
  const { transport, social } = await setup(t); const page = await social.contacts();
  assert.deepEqual(page.users.map(value => value.id), [1002, 1003]);
  assert.equal(transport.requests.some(value => ['addContact', 'createPrivateChat', 'sendMessage'].includes(value['@type'])), false);
});
