import test from 'node:test';
import assert from 'node:assert/strict';
import { MessageBlocking } from '../entry/src/main/ets/core/MessageBlocking.ts';
import { decodeBlockSender, blockListKind } from '../entry/src/main/ets/core/BlockModels.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { SocialService } from '../entry/src/main/ets/core/SocialService.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';

const sender = (id = 11, kind = 'user') => ({ kind, id });
const rawSender = (id, kind = 'user') => kind === 'user' ? { '@type': 'messageSenderUser', user_id: id } : { '@type': 'messageSenderChat', chat_id: id };
const list = kind => kind === 'main' ? { '@type': 'blockListMain' } : kind === 'stories' ? { '@type': 'blockListStories' } : null;
class Transport {
  requests = []; callback; handler; blocks = new Map([['user:12', 'main'], ['chat:-99', 'main']]); title = 'Fresh sender'; userTitle = 'User ';
  start(callback) { this.callback = callback; }
  send(payload) { const r = JSON.parse(payload); this.requests.push(r); const value = this.handler ? this.handler(r) : this.respond(r); if (value) this.reply(r, value); }
  chat(id, userId) { return { '@type': 'chat', id, title: this.title, type: userId ? { '@type': 'chatTypePrivate', user_id: userId } : { '@type': 'chatTypeSupergroup', supergroup_id: 99 },
    block_list: list(this.blocks.get(`${userId ? 'user' : 'chat'}:${userId || id}`)), positions: [] }; }
  respond(r) {
    if (r['@type'] === 'getMe') return { '@type': 'user', id: 1 };
    if (r['@type'] === 'getUser') return { '@type': 'user', id: r.user_id, first_name: `${this.userTitle}${r.user_id}`, last_name: '' };
    if (r['@type'] === 'createPrivateChat') return this.chat(10000 + r.user_id, r.user_id);
    if (r['@type'] === 'getChat') return this.chat(r.chat_id);
    if (r['@type'] === 'getBlockedMessageSenders') {
      const values = [...this.blocks].filter(([, kind]) => kind === 'main').map(([key]) => { const [kind, id] = key.split(':'); return rawSender(Number(id), kind); });
      return { '@type': 'messageSenders', total_count: values.length, senders: values.slice(r.offset, r.offset + r.limit) };
    }
    if (r['@type'] === 'setMessageSenderBlockList') {
      const s = decodeBlockSender(r.sender_id), kind = blockListKind(r.block_list), key = `${s.kind}:${s.id}`;
      if (kind === 'none') this.blocks.delete(key); else this.blocks.set(key, kind);
      this.emit({ '@type': 'updateChatBlockList', chat_id: s.kind === 'user' ? 10000 + s.id : s.id, block_list: r.block_list }); return { '@type': 'ok' };
    }
    return { '@type': 'ok' };
  }
  emit(value) { this.callback?.(JSON.stringify(value)); }
  reply(r, value) { this.emit({ ...value, '@extra': r['@extra'] }); }
  async stop() { this.callback = undefined; }
  mutations() { return this.requests.filter(r => ['setMessageSenderBlockList', 'deleteMessages', 'removeContacts', 'reportChat'].includes(r['@type'])); }
}
function setup(t) {
  const transport = new Transport(), client = new TdClient(transport, 1500), store = new ChatStore(), clock = { value: 1000 }, auth = { ready: true };
  const blocking = new MessageBlocking(client, store, () => auth.ready, () => clock.value); client.start();
  t.after(async () => { blocking.stop(); store.clear(); await client.stop(); }); return { transport, client, store, blocking, clock, auth };
}
const tick = () => new Promise(resolve => setImmediate(resolve));

test('block scope and sender decode preserve user/chat identity and keep absent state unknown', () => {
  assert.equal(blockListKind(undefined), 'unknown'); assert.equal(blockListKind(null), 'none'); assert.equal(blockListKind(list('stories')), 'stories');
  assert.deepEqual(decodeBlockSender(rawSender(11)), sender(11)); assert.deepEqual(decodeBlockSender(rawSender(-99, 'chat')), sender(-99, 'chat'));
  for (const raw of [rawSender(0), rawSender(-1), rawSender(0, 'chat'), rawSender(9007199254740992), { '@type': 'unknownSender', user_id: 11 }]) assert.equal(decodeBlockSender(raw), undefined);
});
test('main list distinguishes users and chats, makes no mutation and returns deep snapshot copies', async t => {
  const { blocking, transport } = setup(t); await blocking.refresh(); assert.equal(blocking.snapshot().items.length, 2); assert.equal(blocking.snapshot().total, 2);
  assert.deepEqual(blocking.snapshot().items.map(item => item.kind), ['user', 'chat']); blocking.snapshot().items[0].id = 1; assert.equal(blocking.snapshot().items[0].id, 12);
  assert.equal(transport.requests[0].block_list['@type'], 'blockListMain'); assert.equal(transport.mutations().length, 0);
});
test('short pages use raw offsets and continue despite approximate totals, then stop at an empty page', async t => {
  const { blocking, transport } = setup(t);
  transport.handler = r => r['@type'] === 'getBlockedMessageSenders' ? { '@type': 'messageSenders', total_count: 0, senders: r.offset === 0 ? [rawSender(12)] : r.offset === 1 ? [rawSender(-99, 'chat')] : [] } : transport.respond(r);
  await blocking.refresh(); assert.equal(blocking.snapshot().exhausted, false); await blocking.more(); assert.equal(blocking.snapshot().items.length, 2); await blocking.more(); assert.equal(blocking.snapshot().exhausted, true);
  assert.deepEqual(transport.requests.filter(r => r['@type'] === 'getBlockedMessageSenders').map(r => r.offset), [0, 1, 2]);
});
test('duplicate identity keys and malformed pages cannot silently target another sender', async t => {
  const { blocking, transport } = setup(t);
  transport.handler = r => r['@type'] === 'getBlockedMessageSenders' ? { '@type': 'messageSenders', total_count: 2, senders: [rawSender(12), rawSender(12, 'chat')] } : transport.respond(r);
  await blocking.refresh(); assert.equal(blocking.snapshot().items.length, 2); await blocking.more(); assert.equal(blocking.snapshot().stale, true);
  transport.handler = r => r['@type'] === 'getBlockedMessageSenders' ? { '@type': 'messageSenders', senders: [rawSender(0)] } : transport.respond(r);
  await blocking.refresh(); assert.equal(blocking.snapshot().stale, true); assert.equal(transport.mutations().length, 0);
});
test('metadata requests are bounded to four workers and list memory to 200 entries', async t => {
  const { blocking, transport } = setup(t); let active = 0, maximum = 0;
  transport.handler = r => {
    if (r['@type'] === 'getBlockedMessageSenders') return { '@type': 'messageSenders', total_count: 300, senders: Array.from({ length: 40 }, (_, i) => rawSender(10 + r.offset + i)) };
    if (r['@type'] === 'getUser') { active++; maximum = Math.max(maximum, active); setImmediate(() => { active--; transport.reply(r, transport.respond(r)); }); return; }
    return transport.respond(r);
  };
  await blocking.refresh(); for (let i = 0; i < 4; i++) await blocking.more(); assert.equal(blocking.snapshot().items.length, 200); assert.equal(blocking.snapshot().limited, true); assert.ok(maximum <= 4);
  const count = transport.requests.length; await blocking.more(); assert.equal(transport.requests.length, count);
});
test('metadata failure uses an explicit sender ID fallback without echoing diagnostics', async t => {
  const { blocking, transport } = setup(t); transport.handler = r => r['@type'] === 'getUser' ? { '@type': 'error', code: 500, message: 'private diagnostics' } : transport.respond(r);
  await blocking.refresh(); assert.equal(blocking.snapshot().items[0].title, '用户 12'); assert.ok(!JSON.stringify(blocking.snapshot()).includes('private'));
});
test('fresh user inspection uses force false and updates the cached block scope without sending or joining', async t => {
  const { blocking, store, transport } = setup(t); await blocking.inspect(sender()); assert.equal(blocking.snapshot().target.list, 'none'); assert.equal(store.getChat(10011).blockList, 'none');
  assert.equal(transport.requests.find(r => r['@type'] === 'createPrivateChat').force, false); assert.equal(transport.mutations().length, 0);
});
test('unknown status never means unblocked and does not clear an existing cache restriction', async t => {
  const { blocking, store, transport } = setup(t); store.mergeChat({ ...transport.chat(10011, 11), block_list: list('main') });
  transport.handler = r => r['@type'] === 'createPrivateChat' ? { ...transport.respond(r), block_list: undefined } : transport.respond(r);
  await blocking.inspect(sender()); assert.equal(blocking.snapshot().target.list, 'unknown'); assert.equal(store.getChat(10011).blockList, 'main'); await assert.rejects(blocking.prepare(sender(), true)); assert.equal(transport.mutations().length, 0);
});
test('user block confirmation performs only the exact main-list mutation and refreshes its status', async t => {
  const { blocking, transport } = setup(t); const plan = await blocking.prepare(sender(), true); assert.equal(plan.target.title, 'User 11'); assert.equal(transport.mutations().length, 0);
  await blocking.commit(plan); assert.equal(blocking.snapshot().target.list, 'main'); assert.equal(transport.mutations().length, 1);
  assert.deepEqual(transport.mutations()[0].sender_id, rawSender(11)); assert.deepEqual(transport.mutations()[0].block_list, list('main'));
  await assert.rejects(blocking.commit(plan)); assert.equal(transport.mutations().length, 1);
});
test('supergroup/channel unblocking keeps chat sender identity and sends explicit null scope', async t => {
  const { blocking, transport } = setup(t); await blocking.commit(await blocking.prepare(sender(-99, 'chat'), false));
  assert.equal(blocking.snapshot().target.list, 'none'); assert.deepEqual(transport.mutations()[0].sender_id, rawSender(-99, 'chat')); assert.equal(transport.mutations()[0].block_list, null);
});
test('self, malformed sender, foreign user chat and basic group are never mutated', async t => {
  const { blocking, transport } = setup(t); for (const value of [sender(1), sender(0), sender(-1), sender(3, 'unknown')]) await assert.rejects(blocking.prepare(value, true));
  transport.handler = r => r['@type'] === 'createPrivateChat' ? { ...transport.respond(r), type: { '@type': 'chatTypePrivate', user_id: 20 } } : transport.respond(r); await assert.rejects(blocking.prepare(sender(), true));
  transport.handler = r => r['@type'] === 'getChat' ? { ...transport.respond(r), type: { '@type': 'chatTypeBasicGroup', basic_group_id: 99 } } : transport.respond(r); await assert.rejects(blocking.prepare(sender(-99, 'chat'), false)); assert.equal(transport.mutations().length, 0);
});
test('changed sender title, scope or user-provided confirmation payload prevents execution', async t => {
  const { blocking, transport } = setup(t); const first = await blocking.prepare(sender(), true); transport.userTitle = 'Changed identity label '; await assert.rejects(blocking.commit(first));
  const second = await blocking.prepare(sender(), true); transport.blocks.set('user:11', 'main'); await assert.rejects(blocking.commit(second));
  const third = await blocking.prepare(sender(), false); third.target.id = 12; await assert.rejects(blocking.commit(third)); assert.equal(transport.mutations().length, 0);
});
test('plan cancellation, refresh and expiry consume confirmations without a mutation', async t => {
  const { blocking, clock, transport } = setup(t); const first = await blocking.prepare(sender(), true); blocking.cancelPlan(); await assert.rejects(blocking.commit(first));
  const second = await blocking.prepare(sender(), true); await blocking.refresh(); await assert.rejects(blocking.commit(second));
  const third = await blocking.prepare(sender(), true); clock.value = third.expiresAt + 1; await assert.rejects(blocking.commit(third)); assert.equal(transport.mutations().length, 0);
});
test('live block updates invalidate matching plans and override an older in-flight chat snapshot', async t => {
  const { blocking, transport } = setup(t); const first = await blocking.prepare(sender(), true);
  transport.emit({ '@type': 'updateChatBlockList', chat_id: 10011, block_list: list('main') }); assert.equal(blocking.snapshot().planToken, 0); await assert.rejects(blocking.commit(first));
  const second = await blocking.prepare(sender(), true); transport.handler = r => r['@type'] === 'createPrivateChat' ? undefined : transport.respond(r);
  const job = blocking.commit(second); await tick(); const request = transport.requests.at(-1); assert.equal(request['@type'], 'createPrivateChat');
  transport.emit({ '@type': 'updateChatBlockList', chat_id: 10011, block_list: list('main') }); transport.reply(request, transport.chat(10011, 11)); await assert.rejects(job); assert.equal(transport.mutations().length, 0);
});
test('a burst that evicts update metadata invalidates an older lookup instead of trusting its stale scope', async t => {
  const { blocking, transport } = setup(t); const plan = await blocking.prepare(sender(), true); transport.handler = r => r['@type'] === 'createPrivateChat' ? undefined : transport.respond(r);
  const job = blocking.commit(plan); await tick(); const request = transport.requests.at(-1);
  for (let i = 0; i < 300; i++) transport.emit({ '@type': 'updateChatBlockList', chat_id: 20000 + i, block_list: list('main') });
  transport.reply(request, transport.chat(10011, 11)); await assert.rejects(job); assert.equal(transport.mutations().length, 0);
});
test('live list updates reject an old page and leave explicit refresh required', async t => {
  const { blocking, transport } = setup(t); transport.handler = r => r['@type'] === 'getBlockedMessageSenders' ? undefined : transport.respond(r);
  const job = blocking.refresh(), request = transport.requests.at(-1); transport.emit({ '@type': 'updateChatBlockList', chat_id: -99, block_list: null });
  transport.reply(request, { '@type': 'messageSenders', senders: [rawSender(12)], total_count: 1 }); await job; assert.equal(blocking.snapshot().stale, true); assert.equal(blocking.snapshot().items.length, 0);
});
test('story-only status is separate, can become main, and explicit unblock removes both scopes', async t => {
  const { blocking, transport } = setup(t); transport.blocks.set('user:11', 'stories'); await blocking.inspect(sender()); assert.equal(blocking.snapshot().target.list, 'stories');
  await assert.rejects(blocking.prepare(sender(), false)); await blocking.commit(await blocking.prepare(sender(), true)); assert.equal(blocking.snapshot().target.list, 'main');
  await blocking.commit(await blocking.prepare(sender(), false)); assert.equal(blocking.snapshot().target.list, 'none');
});
test('stop, auth changes and concurrent operations prevent delayed or duplicate mutations and clear private state', async t => {
  const { blocking, transport, auth } = setup(t), plan = await blocking.prepare(sender(), true); transport.handler = r => r['@type'] === 'getMe' ? undefined : transport.respond(r);
  const job = blocking.commit(plan), request = transport.requests.at(-1); await assert.rejects(blocking.refresh(), /进行中/); blocking.stop(); transport.reply(request, { '@type': 'user', id: 1 }); await assert.rejects(job, /失效/);
  assert.equal(blocking.snapshot().target, undefined); assert.equal(transport.mutations().length, 0); auth.ready = false; await assert.rejects(blocking.prepare(sender(), true));
});
test('errors and ambiguous mutation results hide raw diagnostics and never automatically retry', async t => {
  const { blocking, transport } = setup(t); transport.handler = r => r['@type'] === 'getMe' ? { '@type': 'error', code: 500, message: 'private payload' } : transport.respond(r);
  await assert.rejects(blocking.prepare(sender(), true), error => !error.message.includes('private'));
  transport.handler = undefined; const plan = await blocking.prepare(sender(), true); transport.handler = r => r['@type'] === 'setMessageSenderBlockList' ? { '@type': 'error', code: 408, message: 'private diagnostic' } : transport.respond(r);
  await assert.rejects(blocking.commit(plan), /结果尚未确认/); assert.equal(transport.mutations().length, 1); assert.ok(!JSON.stringify(blocking.snapshot()).includes('private')); await assert.rejects(blocking.commit(plan)); assert.equal(transport.mutations().length, 1);
});
test('successful mutation followed by failed status read stays acknowledged and never repeats', async t => {
  const { blocking, transport } = setup(t), plan = await blocking.prepare(sender(), true); let changed = false;
  transport.handler = r => { if (r['@type'] === 'setMessageSenderBlockList') { changed = true; return transport.respond(r); } if (changed && r['@type'] === 'getMe') return { '@type': 'error', code: 500, message: 'private refresh' }; return transport.respond(r); };
  await blocking.commit(plan); assert.match(blocking.snapshot().notice, /请求已确认/); assert.match(blocking.snapshot().error, /刷新失败/); assert.equal(transport.mutations().length, 1);
});
test('store block updates restrict private text/media but preserve ordinary and story-only permission semantics', async t => {
  const { client, store, transport } = setup(t), social = new SocialService(client, store); store.mergeChat(transport.chat(10011, 11));
  assert.equal(social.access(10011).canSend, true); store.apply({ '@type': 'updateChatBlockList', chat_id: 10011, block_list: list('main') }); assert.equal(social.access(10011).canSend, false); assert.equal(social.mediaAccess(10011, 'photo').allowed, false);
  store.apply({ '@type': 'updateChatBlockList', chat_id: 10011, block_list: list('stories') }); assert.equal(social.access(10011).canSend, true); assert.equal(social.mediaAccess(10011, 'photo').allowed, true);
});
test('a block update placeholder is upgraded to the actual private-chat type before applying its send restriction', async t => {
  const { blocking, store, transport, client } = setup(t); store.apply({ '@type': 'updateChatBlockList', chat_id: 10011, block_list: list('main') }); transport.blocks.set('user:11', 'main');
  await blocking.inspect(sender()); assert.equal(store.getChat(10011).kind, 'private'); assert.equal(new SocialService(client, store).access(10011).canSend, false);
});
test('a TDLib unknown user cannot produce a block mutation even with a syntactically valid ID', async t => {
  const { blocking, transport } = setup(t); transport.handler = r => r['@type'] === 'getUser' ? { '@type': 'user', id: r.user_id, type: { '@type': 'userTypeUnknown' } } : transport.respond(r);
  await assert.rejects(blocking.prepare(sender(), true)); assert.equal(transport.mutations().length, 0);
});
test('offline blocking preserves contacts/history/draft and rejects text, single and batch forwards into a blocked private chat', async t => {
  class TrackedDemo extends DemoTransport { requests = []; send(payload) { this.requests.push(JSON.parse(payload)); super.send(payload); } }
  const transport = new TrackedDemo(), client = new TdClient(transport, 2000), service = new TelegramService(client, { apiId: 1, apiHash: '0'.repeat(32), databaseDirectory: '', filesDirectory: '', databaseEncryptionKey: 'A'.repeat(43) + '=' });
  t.after(() => service.stop()); await service.start(); await service.loadChats(); await service.openChat(4); service.composer.change('Preserved draft');
  const before = service.store.listMessages(4).map(m => m.id); await service.blocking.commit(await service.blocking.prepare(sender(1002), true));
  assert.equal(service.store.getChat(4).blockList, 'main'); assert.equal(service.social.access(4).canSend, false); assert.equal(service.composer.snapshot().text, 'Preserved draft'); assert.deepEqual(service.store.listMessages(4).map(m => m.id), before); assert.equal((await service.social.user(1002, true)).isContact, true);
  await assert.rejects(service.sendText('Blocked text')); await assert.rejects(service.actions.forward(1, 300 * 1048576, 4), /取消屏蔽/);
  await service.openChat(1); service.selection.enter(1, 100 * 1048576); const plan = await service.selection.prepare(); await assert.rejects(service.selection.forward(plan.id, 4), /取消屏蔽/);
  assert.equal(transport.requests.filter(r => r['@type'] === 'forwardMessages' || r['@type'] === 'sendMessage').length, 0);
  await service.blocking.commit(await service.blocking.prepare(sender(1002), false)); assert.equal(service.social.access(4).canSend, true); assert.deepEqual(service.store.listMessages(4).map(m => m.id), before);
});
