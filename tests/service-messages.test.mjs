import test from 'node:test';
import assert from 'node:assert/strict';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { MessageSearch } from '../entry/src/main/ets/core/MessageSearch.ts';
import { decodeMessage, messageText, messageRenderFingerprint } from '../entry/src/main/ets/core/Models.ts';
import { serviceMessageDescription, serviceMessageLabel } from '../entry/src/main/ets/core/ServiceMessageText.ts';
import { ServiceMessages, serviceReferenceLabel } from '../entry/src/main/ets/core/ServiceMessages.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';

const content = (type, fields = {}) => ({ '@type': type, ...fields });
const pin = id => content('messagePinMessage', { message_id: id });
const event = (body = pin(20), chatId = -8, id = 40) => ({ '@type': 'message', chat_id: chatId, id, date: 1,
  sender_id: { '@type': 'messageSenderUser', user_id: 123 }, is_outgoing: false, content: body });
const chat = (id = -8, type = { '@type': 'chatTypeBasicGroup', basic_group_id: 8 }) => ({ '@type': 'chat', id, title: 'test', type, positions: [] });
class Transport {
  requests = []; callback; handler;
  constructor() { this.handler = r => r['@type'] === 'getMessage' ? event(r.message_id === 40 ? pin(20) : content('messageText', { text: { text: 'original' } }), r.chat_id, r.message_id) : chat(r.chat_id); }
  start(callback) { this.callback = callback; }
  send(payload) { const r = JSON.parse(payload); this.requests.push(r); const value = this.handler(r); if (value) this.reply(r, value); }
  emit(value) { this.callback?.(JSON.stringify(value)); }
  reply(r, value) { this.emit({ ...value, '@extra': r['@extra'] }); }
  async stop() { this.callback = undefined; }
}
function fixture(t) {
  const transport = new Transport(), client = new TdClient(transport, 1500), store = new ChatStore(), service = new ServiceMessages(client, store);
  client.start(); t.after(async () => { service.stop(); store.clear(); await client.stop(); });
  return { transport, client, store, service };
}
const tick = () => new Promise(resolve => setImmediate(resolve));

test('service metadata is decoded alongside readable preview, and normal content retains formatting', () => {
  const message = decodeMessage(event(content('messageChatAddMembers', { member_user_ids: [123] })));
  assert.equal(message.text, '加入了群聊'); assert.equal(message.service.kind, 'joined'); assert.deepEqual(message.textEntities, []);
  assert.equal(messageText(pin(20)), '置顶了一条消息'); assert.equal(decodeMessage(event(content('unknownFuture'))).service, undefined);
  const normal = decodeMessage(event(content('messageText', { text: { text: 'hello', entities: [{ offset: 0, length: 5, type: content('textEntityTypeBold') }] } })));
  assert.equal(normal.text, 'hello'); assert.equal(normal.service, undefined); assert.equal(normal.textEntities.length, 1);
});
test('service labels use only provided names and keep automatic settings and expired notices neutral', () => {
  const joined = serviceMessageDescription(content('messageChatJoinByLink'));
  assert.equal(serviceMessageLabel(joined), '通过邀请链接加入群聊'); assert.equal(serviceMessageLabel(joined, 'Alice\n'), 'Alice · 通过邀请链接加入群聊');
  assert.equal(serviceMessageLabel(serviceMessageDescription(content('messageExpiredPhoto')), 'Alice'), '图片已过期');
  assert.equal(serviceMessageLabel(serviceMessageDescription(content('messageChatSetMessageAutoDeleteTime', { message_auto_delete_time: 0 })), 'Alice'), '消息自动删除已关闭');
  assert.equal(serviceMessageDescription(content('messageChatUpgradeFrom', { title: '新群', basic_group_id: 8 })).text, '由普通群升级为“新群”');
});
test('chat previews distinguish a genuine self-add using the last-message sender', () => {
  const store = new ChatStore(), last = event(content('messageChatAddMembers', { member_user_ids: [123] }));
  store.mergeChat({ ...chat(), last_message: last }); assert.equal(store.getChat(-8).preview, '加入了群聊');
  store.apply({ '@type': 'updateChatLastMessage', chat_id: -8, last_message: event(pin(20)), positions: [] });
  assert.equal(store.getChat(-8).preview, '置顶了一条消息'); store.clear();
});
test('live and late history content preserve service metadata, actor identity, snapshot isolation and row invalidation', () => {
  const store = new ChatStore(); store.touchWindow(-8); const revision = store.currentRevision();
  store.apply({ '@type': 'updateMessageContent', chat_id: -8, message_id: 40, new_content: content('messageChatAddMembers', { member_user_ids: [123] }) });
  store.mergeHistory(-8, [event()], revision); const first = store.listMessages(-8)[0];
  assert.equal(first.service.kind, 'joined'); assert.equal(first.text, '加入了群聊'); first.service.text = 'mutated';
  assert.equal(store.listMessages(-8)[0].service.text, '加入了群聊'); const fingerprint = messageRenderFingerprint(store.listMessages(-8)[0]);
  store.apply({ '@type': 'updateMessageContent', chat_id: -8, message_id: 40, new_content: pin(99) });
  assert.equal(store.listMessages(-8)[0].service.pinnedMessageId, 99); assert.notEqual(messageRenderFingerprint(store.listMessages(-8)[0]), fingerprint);
  store.apply({ '@type': 'updateMessageContent', chat_id: -8, message_id: 40, new_content: content('messageText', { text: { text: 'ordinary' } }) });
  assert.equal(store.listMessages(-8)[0].service, undefined); assert.equal(store.listMessages(-8)[0].text, 'ordinary'); store.clear();
});
test('cached names update service rows without fetching a member for every history entry', () => {
  const store = new ChatStore(); store.touchWindow(-8); store.mergeHistory(-8, [event()], 0);
  const old = messageRenderFingerprint(store.listMessages(-8)[0]);
  store.apply({ '@type': 'updateUser', user: { '@type': 'user', id: 123, first_name: 'Alice', last_name: '', type: content('userTypeRegular') } });
  assert.equal(store.listMessages(-8)[0].senderName, 'Alice'); assert.notEqual(messageRenderFingerprint(store.listMessages(-8)[0]), old); store.clear();
});
test('search overlays and snapshots keep service references and clear them on ordinary edits', async t => {
  const { transport, client } = fixture(t), search = new MessageSearch(client); t.after(() => search.stop()); transport.handler = () => undefined;
  const job = search.search('service', -8), request = transport.requests.at(-1);
  transport.emit({ '@type': 'updateMessageContent', chat_id: -8, message_id: 40, new_content: pin(99) });
  transport.reply(request, { '@type': 'foundChatMessages', messages: [event()], total_count: 1, next_from_message_id: 0 }); await job;
  assert.equal(search.snapshot().results[0].service.pinnedMessageId, 99); search.snapshot().results[0].service.pinnedMessageId = 10;
  assert.equal(search.snapshot().results[0].service.pinnedMessageId, 99);
  transport.emit({ '@type': 'updateMessageContent', chat_id: -8, message_id: 40, new_content: content('messageText', { text: { text: 'normal' } }) });
  assert.equal(search.snapshot().results[0].service, undefined);
});
test('pin navigation rechecks event and original in the same negative-ID chat before resolving', async t => {
  const { transport, service, store } = fixture(t), result = await service.resolve(decodeMessage(event()));
  assert.equal(result.chat.id, -8); assert.equal(result.messageId, 20); assert.equal(store.getChat(-8).id, -8);
  assert.deepEqual(transport.requests.map(r => [r['@type'], r.chat_id, r.message_id]), [['getMessage', -8, 40], ['getMessage', -8, 20], ['getChat', -8, undefined]]);
});
test('changed event references, foreign original messages and raw server errors refuse navigation', async t => {
  const { transport, service, store } = fixture(t);
  transport.handler = r => event(pin(21)); await assert.rejects(service.resolve(decodeMessage(event())), /无法打开引用/); assert.equal(transport.requests.length, 1);
  transport.handler = r => r.message_id === 40 ? event() : event(content('messageText'), -9, 20);
  await assert.rejects(service.resolve(decodeMessage(event()))); assert.equal(store.getChat(-8), undefined);
  transport.handler = () => ({ '@type': 'error', code: 404, message: 'private server diagnostic' });
  await assert.rejects(service.resolve(decodeMessage(event())), error => !error.message.includes('private'));
});
test('upgrade navigation checks peer type and ID, uses force false and never joins', async t => {
  const { transport, service } = fixture(t);
  for (const [type, field, kind, rpc] of [['messageChatUpgradeTo', 'supergroup_id', 'chatTypeSupergroup', 'createSupergroupChat'], ['messageChatUpgradeFrom', 'basic_group_id', 'chatTypeBasicGroup', 'createBasicGroupChat']]) {
    const raw = event(content(type, { [field]: 123 })); transport.handler = r => r['@type'] === 'getMessage' ? raw : chat(-99, content(kind, { [field]: 123 }));
    const result = await service.resolve(decodeMessage(raw)); assert.equal(result.chat.id, -99); assert.equal(result.messageId, 0);
    const request = transport.requests.at(-1); assert.equal(request['@type'], rpc); assert.equal(request[field], 123); assert.equal(request.force, false);
  }
  assert.equal(transport.requests.some(r => r['@type'].startsWith('join')), false);
});
test('mismatched migrated group responses are never merged', async t => {
  const { transport, service, store } = fixture(t), raw = event(content('messageChatUpgradeTo', { supergroup_id: 123 }));
  transport.handler = r => r['@type'] === 'getMessage' ? raw : chat(-99, content('chatTypeSupergroup', { supergroup_id: 124 }));
  await assert.rejects(service.resolve(decodeMessage(raw))); assert.equal(store.getChat(-99), undefined);
});
test('a second click cannot run another navigation and cancel discards delayed replies', async t => {
  const { transport, service, store } = fixture(t); transport.handler = () => undefined;
  const job = service.resolve(decodeMessage(event())); await assert.rejects(service.resolve(decodeMessage(event()))); assert.equal(transport.requests.length, 1);
  service.cancel(); transport.reply(transport.requests[0], event()); await assert.rejects(job, /已失效/); assert.equal(transport.requests.length, 1); assert.equal(store.getChat(-8), undefined);
});
test('live source edits and original deletion invalidate a pending reference without a follow-up RPC', async t => {
  const { transport, service } = fixture(t); transport.handler = () => undefined;
  const first = service.resolve(decodeMessage(event())); const source = transport.requests.at(-1);
  transport.emit({ '@type': 'updateMessageContent', chat_id: -8, message_id: 40, new_content: pin(99) });
  transport.reply(source, event()); await assert.rejects(first, /已失效/);
  const second = service.resolve(decodeMessage(event())), fresh = transport.requests.at(-1); transport.reply(fresh, event()); await tick();
  const target = transport.requests.at(-1); assert.equal(target.message_id, 20);
  transport.emit({ '@type': 'updateDeleteMessages', chat_id: -8, message_ids: [20], is_permanent: true });
  transport.reply(target, event(content('messageText'), -8, 20)); await assert.rejects(second, /已失效/);
  assert.equal(transport.requests.some(r => r['@type'] === 'getChat'), false);
});
test('stop, invalid IDs and non-reference events produce no navigation', async t => {
  const { transport, service } = fixture(t);
  for (const value of [decodeMessage(event(content('messageChatChangePhoto'))), { ...decodeMessage(event()), id: 0 }, { ...decodeMessage(event()), chatId: NaN }]) await assert.rejects(service.resolve(value));
  assert.equal(transport.requests.length, 0); service.stop(); await assert.rejects(service.resolve(decodeMessage(event()))); assert.equal(transport.requests.length, 0);
  assert.equal(serviceReferenceLabel(serviceMessageDescription(pin(20))), '查看原消息'); assert.equal(serviceReferenceLabel(serviceMessageDescription(pin(0))), '');
});
test('isolated offline service history keeps earlier anchors, resolves both groups and preserves sender semantics', async t => {
  const transport = new DemoTransport(), client = new TdClient(transport, 1500), store = new ChatStore(), service = new ServiceMessages(client, store); client.start();
  t.after(async () => { service.stop(); store.clear(); await client.stop(); });
  const history = await client.request('getChatHistory', { chat_id: 8, from_message_id: 0, offset: 0, limit: 40 });
  assert.equal(history.messages.length, 8); assert.equal(history.messages.filter(m => decodeMessage(m).service).length, 7);
  const join = history.messages.find(m => m.id === 300 * 1048576); assert.equal(decodeMessage(join).text, '加入了群聊');
  const pinned = history.messages.find(m => m.id === 400 * 1048576); assert.equal((await service.resolve(decodeMessage(pinned))).messageId, 80 * 1048576);
  for (const [id, expected] of [[600, 2], [700, 3]]) {
    const source = history.messages.find(m => m.id === id * 1048576);
    assert.equal((await service.resolve(decodeMessage(source))).chat.id, expected);
  }
  const original = await client.request('getMessage', { chat_id: 1, message_id: 100 * 1048576 }); assert.equal(messageText(original.content), '欢迎来到 Harmogram 的离线演示。');
});
