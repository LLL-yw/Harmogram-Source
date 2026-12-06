import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as nextTurn, setTimeout as delay } from 'node:timers/promises';
import { ChatStore, compareOrder } from '../entry/src/main/ets/core/ChatStore.ts';
import { TdClient, TdError } from '../entry/src/main/ets/core/TdClient.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';

// All events and requests are synthetic. This transport never opens a socket or uses an account.
class ControlledTransport {
  requests = [];
  callbacks = [];
  immediate = new Map();
  stopCount = 0;
  stopGate;
  sendFailure;
  callback;

  start(callback) {
    this.callback = callback;
    this.callbacks.push(callback);
  }

  send(payload) {
    if (this.sendFailure) throw this.sendFailure;
    const request = JSON.parse(payload);
    this.requests.push(request);
    const reply = this.immediate.get(request['@type']);
    if (reply) this.respond(request, typeof reply === 'function' ? reply(request) : reply);
  }

  async stop() {
    this.stopCount++;
    await this.stopGate;
    this.callback = undefined;
  }

  emit(value, callback = this.callback) {
    callback?.(typeof value === 'string' ? value : JSON.stringify(value));
  }

  respond(request, response) {
    this.emit({ ...response, '@extra': request['@extra'] });
  }

  calls(method) { return this.requests.filter((request) => request['@type'] === method); }
  last(method) { return this.calls(method).at(-1); }
}

const serverMessageId = (serverId) => serverId * 1048576;
const pendingMessageId = (serverId) => serverMessageId(serverId) + 1;

function message(chatId, serverId, text, sendingState = null) {
  return {
    '@type': 'message', chat_id: chatId,
    id: sendingState ? pendingMessageId(serverId) : serverMessageId(serverId), date: 1700000000,
    is_outgoing: true, sending_state: sendingState,
    content: { '@type': 'messageText', text: { '@type': 'formattedText', text, entities: [] } }
  };
}

function chat(id, order, title = `chat ${id}`) {
  return {
    '@type': 'updateNewChat', chat: {
      '@type': 'chat', id, title, unread_count: 0, last_message: null,
      positions: [{ '@type': 'chatPosition', list: { '@type': 'chatListMain' }, order, is_pinned: false }]
    }
  };
}

function storeFixture(t, maxMessages = 300) {
  const store = new ChatStore(maxMessages);
  t.after(() => store.clear());
  return store;
}

async function serviceFixture(t) {
  const transport = new ControlledTransport();
  transport.immediate.set('getAuthorizationState', { '@type': 'authorizationStateReady' });
  transport.immediate.set('openChat', { '@type': 'ok' });
  transport.immediate.set('closeChat', { '@type': 'ok' });
  const client = new TdClient(transport, 1000);
  const service = new TelegramService(client, {
    apiId: 12345, apiHash: 'a'.repeat(32), databaseDirectory: 'synthetic-db',
    filesDirectory: 'synthetic-files', databaseEncryptionKey: 'A'.repeat(43) + '='
  });
  t.after(async () => { await service.stop(); });
  await service.start();
  transport.respond(transport.last('loadChats'), { '@type': 'ok' });
  await nextTurn();
  return { service, client, transport };
}

async function openWithHistory(fixture, chatId, messages = []) {
  const opening = fixture.service.openChat(chatId);
  const request = fixture.transport.last('getChatHistory');
  assert.equal(request.chat_id, chatId);
  fixture.transport.respond(request, { '@type': 'messages', messages, total_count: messages.length });
  await opening;
}

test('int64 chat order preserves precision, leading zeros, and descending ID ties', (t) => {
  assert.equal(compareOrder('9007199254740993', '9007199254740992'), -1);
  assert.equal(compareOrder('9223372036854775807', '9007199254740993'), -1);
  assert.equal(compareOrder('00012', '12'), 0);
  const store = storeFixture(t);
  store.apply(chat(3, '9007199254740992'));
  store.apply(chat(1, '9007199254740993'));
  store.apply(chat(2, '9007199254740993'));
  store.apply(chat(4, '0'));
  assert.deepEqual(store.listChats().map(({ id }) => id), [2, 1, 3]);
  store.apply({ '@type': 'updateChatPosition', chat_id: 3, position: {
    list: { '@type': 'chatListMain' }, order: '9223372036854775807', is_pinned: true
  } });
  assert.deepEqual(store.listChats().map(({ id }) => id), [3, 2, 1]);
});

test('a live edit wins over an already pending history response', (t) => {
  const store = storeFixture(t);
  store.touchWindow(10);
  store.mergeHistory(10, [message(10, 100, 'before')], store.currentRevision());
  const requestedAt = store.currentRevision();
  store.apply({ '@type': 'updateMessageContent', chat_id: 10, message_id: serverMessageId(100),
    new_content: message(10, 100, 'edited').content });
  store.mergeHistory(10, [message(10, 100, 'stale')], requestedAt);
  assert.equal(store.listMessages(10)[0].text, 'edited');
});

test('an edit for an unloaded message survives the first history merge', (t) => {
  const store = storeFixture(t);
  store.touchWindow(10);
  const requestedAt = store.currentRevision();
  store.apply({ '@type': 'updateMessageContent', chat_id: 10, message_id: serverMessageId(100),
    new_content: message(10, 100, 'edited before load').content });
  store.mergeHistory(10, [message(10, 100, 'old server snapshot')], requestedAt);
  assert.equal(store.listMessages(10)[0].text, 'edited before load');
});

test('permanent deletion cannot be resurrected by old history or a duplicate new update', (t) => {
  const store = storeFixture(t);
  store.touchWindow(10);
  const requestedAt = store.currentRevision();
  store.apply({ '@type': 'updateDeleteMessages', chat_id: 10, message_ids: [serverMessageId(100)], is_permanent: true });
  store.mergeHistory(10, [message(10, 100, 'deleted'), message(10, 200, 'kept')], requestedAt);
  store.apply({ '@type': 'updateNewMessage', message: message(10, 100, 'late duplicate') });
  assert.deepEqual(store.listMessages(10).map(({ id }) => id), [serverMessageId(200)]);
});

test('cache eviction updates allow history to restore a non-permanently removed message', (t) => {
  const store = storeFixture(t);
  store.touchWindow(10);
  store.apply({ '@type': 'updateDeleteMessages', chat_id: 10, message_ids: [serverMessageId(100)], is_permanent: false });
  store.mergeHistory(10, [message(10, 100, 'available remotely')], store.currentRevision());
  assert.equal(store.messageCount(10), 1);
});

test('send succeeded before send response produces one final message', (t) => {
  const store = storeFixture(t);
  store.touchWindow(10);
  const pending = message(10, 90, 'sent text', { '@type': 'messageSendingStatePending' });
  const final = message(10, 100, 'sent text');
  store.apply({ '@type': 'updateNewMessage', message: pending });
  store.apply({ '@type': 'updateMessageSendSucceeded', old_message_id: pendingMessageId(90), message: final });
  store.mergeSent(pending);
  store.mergeSent(final);
  assert.deepEqual(store.listMessages(10).map(({ id, state }) => ({ id, state })), [{ id: serverMessageId(100), state: 'sent' }]);
});

test('TDLib RPC correlates reverse responses, ignores unknown replies, and preserves update order', async (t) => {
  const transport = new ControlledTransport();
  const client = new TdClient(transport, 1000);
  t.after(() => client.stop());
  client.start();
  const seen = [];
  client.subscribe((update) => seen.push(update.value));
  const first = client.request('getOption', { name: 'first' });
  const second = client.request('getOption', { name: 'second', '@extra': 'caller-owned', '@type': 'wrong' });
  const [a, b] = transport.calls('getOption');
  assert.notEqual(a['@extra'], b['@extra']);
  assert.notEqual(b['@extra'], 'caller-owned');
  transport.emit({ '@type': 'ok', '@extra': 'unknown' });
  transport.emit('not JSON');
  transport.emit({ '@type': 'updateSynthetic', value: 1 });
  transport.respond(b, { '@type': 'optionValueString', value: 'B' });
  transport.emit({ '@type': 'updateSynthetic', value: 2 });
  transport.respond(a, { '@type': 'optionValueString', value: 'A' });
  assert.equal((await first).value, 'A');
  assert.equal((await second).value, 'B');
  assert.deepEqual(seen, [1, 2]);
});

test('RPC timeout releases capacity and a late response cannot settle another request', async (t) => {
  const transport = new ControlledTransport();
  const client = new TdClient(transport, 20, 1);
  t.after(() => client.stop());
  client.start();
  const timedOut = client.request('getOption');
  const oldRequest = transport.last('getOption');
  await assert.rejects(client.request('getOption'), /请求过多/);
  await assert.rejects(timedOut, (error) => error instanceof TdError && error.code === 408);
  const next = client.request('getOption');
  const nextRequest = transport.last('getOption');
  transport.respond(oldRequest, { '@type': 'optionValueString', value: 'old' });
  transport.respond(nextRequest, { '@type': 'optionValueString', value: 'new' });
  assert.equal((await next).value, 'new');
});

test('a synchronous send failure releases pending RPC capacity', async (t) => {
  const transport = new ControlledTransport();
  const client = new TdClient(transport, 1000, 1);
  t.after(() => client.stop());
  client.start();
  transport.sendFailure = new Error('synthetic send failure');
  await assert.rejects(client.request('getOption'), /synthetic send failure/);
  transport.sendFailure = undefined;
  const next = client.request('getOption');
  transport.respond(transport.last('getOption'), { '@type': 'ok' });
  await next;
});

test('stop rejects pending requests once and rejects callbacks from an earlier run', async (t) => {
  const transport = new ControlledTransport();
  let releaseStop;
  transport.stopGate = new Promise((resolve) => { releaseStop = resolve; });
  const client = new TdClient(transport, 1000, 1);
  t.after(async () => { releaseStop(); await client.stop(); });
  client.start();
  const oldCallback = transport.callback;
  const seen = [];
  client.subscribe((update) => seen.push(update.value));
  const pending = client.request('getOption');
  const rejection = assert.rejects(pending, /连接已关闭/);
  const stopping = client.stop();
  assert.equal(client.stop(), stopping);
  assert.throws(() => client.start(), /正在关闭/);
  await rejection;
  releaseStop();
  await stopping;
  assert.equal(transport.stopCount, 1);
  client.start();
  transport.emit({ '@type': 'updateSynthetic', value: 'stale' }, oldCallback);
  transport.emit({ '@type': 'updateSynthetic', value: 'current' });
  const fresh = client.request('getOption');
  transport.respond(transport.last('getOption'), { '@type': 'ok' });
  await fresh;
  assert.deepEqual(seen, ['current']);
});

test('history uses real TDLib IDs, deduplicates inclusive anchors, retries anchor-only pages, and exhausts on empty', async (t) => {
  const fixture = await serviceFixture(t);
  const opening = fixture.service.openChat(10);
  const initial = fixture.transport.last('getChatHistory');
  fixture.transport.respond(initial, { '@type': 'messages', messages: [message(10, 300, 'new')], total_count: 50 });
  await opening;
  assert.equal(fixture.service.history.exhausted, false);
  const first = fixture.service.loadHistory();
  const second = fixture.service.loadHistory();
  assert.equal(first, second);
  assert.equal(fixture.transport.calls('getChatHistory').length, 2);
  const next = fixture.transport.last('getChatHistory');
  assert.equal(next.from_message_id, serverMessageId(300));
  assert.equal(next.offset, 0);
  fixture.transport.respond(next, {
    '@type': 'messages', messages: [message(10, 300, 'new'), message(10, 200, 'older')], total_count: 50
  });
  await first;
  assert.equal(fixture.service.history.exhausted, false);
  assert.deepEqual(fixture.service.store.listMessages(10).map(({ id }) => id),
    [serverMessageId(200), serverMessageId(300)]);

  const anchorOnly = fixture.service.loadHistory();
  const anchorRequest = fixture.transport.last('getChatHistory');
  assert.equal(anchorRequest.from_message_id, serverMessageId(200));
  fixture.transport.respond(anchorRequest, { '@type': 'messages', messages: [message(10, 200, 'older')], total_count: 50 });
  await anchorOnly;
  assert.equal(fixture.service.history.loading, false);
  assert.equal(fixture.service.history.exhausted, false);
  assert.equal(fixture.service.store.messageCount(10), 2);

  const retry = fixture.service.loadHistory();
  const retryRequest = fixture.transport.last('getChatHistory');
  assert.equal(retryRequest.from_message_id, serverMessageId(200));
  fixture.transport.respond(retryRequest, {
    '@type': 'messages', messages: [message(10, 200, 'older'), message(10, 100, 'oldest')], total_count: 50
  });
  await retry;
  assert.equal(fixture.service.history.exhausted, false);
  assert.deepEqual(fixture.service.store.listMessages(10).map(({ id }) => id),
    [serverMessageId(100), serverMessageId(200), serverMessageId(300)]);
  const end = fixture.service.loadHistory();
  const endRequest = fixture.transport.last('getChatHistory');
  assert.equal(endRequest.from_message_id, serverMessageId(100));
  fixture.transport.respond(endRequest, { '@type': 'messages', messages: [], total_count: 50 });
  await end;
  assert.equal(fixture.service.history.exhausted, true);
  await fixture.service.loadHistory();
  assert.equal(fixture.transport.calls('getChatHistory').length, 5);
});

test('loadChats shares in-flight work, retries ordinary errors, and exhausts only on 404', async (t) => {
  const { service, transport } = await serviceFixture(t);
  const first = service.loadChats();
  assert.equal(service.loadChats(), first);
  assert.equal(transport.calls('loadChats').length, 2);
  transport.respond(transport.last('loadChats'), { '@type': 'error', code: 500, message: 'synthetic transient failure' });
  await assert.rejects(first, (error) => error instanceof TdError && error.code === 500);
  assert.equal(service.chatsExhausted, false);
  assert.equal(service.chatsLoading, false);
  const retry = service.loadChats();
  transport.respond(transport.last('loadChats'), { '@type': 'error', code: 404, message: 'synthetic end' });
  await retry;
  assert.equal(service.chatsExhausted, true);
  assert.equal(service.chatsLoading, false);
  await service.loadChats();
  assert.equal(transport.calls('loadChats').length, 3);
});

test('switching chats isolates stale history and stale completion cannot clear new loading state', async (t) => {
  const { service, transport } = await serviceFixture(t);
  const oldOpening = service.openChat(10);
  const oldHistory = transport.last('getChatHistory');
  const newOpening = service.openChat(20);
  const newHistory = transport.last('getChatHistory');
  transport.respond(oldHistory, { '@type': 'messages', messages: [message(10, 100, 'old navigation')] });
  await oldOpening;
  assert.equal(service.history.loading, true);
  assert.equal(service.store.messageCount(10), 0);
  transport.respond(newHistory, { '@type': 'messages', messages: [message(20, 200, 'current navigation')] });
  await newOpening;
  assert.equal(service.history.loading, false);
  assert.deepEqual(service.store.listMessages(20).map(({ text }) => text), ['current navigation']);
});

test('service preserves edits and deletions received while history is pending', async (t) => {
  const { service, transport } = await serviceFixture(t);
  const opening = service.openChat(10);
  const history = transport.last('getChatHistory');
  transport.emit({ '@type': 'updateMessageContent', chat_id: 10, message_id: serverMessageId(100),
    new_content: message(10, 100, 'fresh edit').content });
  transport.emit({ '@type': 'updateDeleteMessages', chat_id: 10, message_ids: [serverMessageId(200)], is_permanent: true });
  transport.respond(history, { '@type': 'messages', messages: [message(10, 200, 'deleted'), message(10, 100, 'stale')] });
  await opening;
  assert.deepEqual(service.store.listMessages(10).map(({ id, text }) => ({ id, text })),
    [{ id: serverMessageId(100), text: 'fresh edit' }]);
});

test('service does not duplicate a message when send-success precedes sendMessage response', async (t) => {
  const fixture = await serviceFixture(t);
  fixture.transport.emit(chat(10, '100'));
  await openWithHistory(fixture, 10);
  const send = fixture.service.sendText('synthetic text');
  const request = fixture.transport.last('sendMessage');
  fixture.transport.emit({ '@type': 'updateMessageSendSucceeded', old_message_id: pendingMessageId(90),
    message: message(10, 100, 'synthetic text') });
  fixture.transport.respond(request, message(10, 90, 'synthetic text', { '@type': 'messageSendingStatePending' }));
  await send;
  assert.deepEqual(fixture.service.store.listMessages(10).map(({ id }) => id), [serverMessageId(100)]);
});

test('closing a chat immediately clears its pending history UI state', async (t) => {
  const { service, transport } = await serviceFixture(t);
  const opening = service.openChat(10);
  const history = transport.last('getChatHistory');
  assert.equal(service.history.loading, true);
  service.closeChat();
  transport.respond(history, { '@type': 'messages', messages: [] });
  await opening;
  assert.equal(service.history.loading, false);
});

test('a late openChat error cannot overwrite the current navigation error state', async (t) => {
  const fixture = await serviceFixture(t);
  fixture.transport.immediate.delete('openChat');
  const oldOpening = fixture.service.openChat(10);
  const oldOpen = fixture.transport.last('openChat');
  const oldHistory = fixture.transport.last('getChatHistory');
  const newOpening = fixture.service.openChat(20);
  const newOpen = fixture.transport.last('openChat');
  const newHistory = fixture.transport.last('getChatHistory');
  fixture.transport.respond(newOpen, { '@type': 'ok' });
  fixture.transport.respond(newHistory, { '@type': 'messages', messages: [] });
  await newOpening;
  fixture.transport.respond(oldOpen, { '@type': 'error', code: 500, message: 'old navigation error' });
  fixture.transport.respond(oldHistory, { '@type': 'messages', messages: [] });
  await oldOpening;
  await nextTurn();
  assert.equal(fixture.service.error, '');
});

test('stopping during initialization leaves an idle service without a late close error', async (t) => {
  const transport = new ControlledTransport();
  transport.immediate.set('getAuthorizationState', { '@type': 'authorizationStateWaitTdlibParameters' });
  const client = new TdClient(transport, 1000);
  const service = new TelegramService(client, {
    apiId: 12345, apiHash: 'a'.repeat(32), databaseDirectory: 'synthetic-db',
    filesDirectory: 'synthetic-files', databaseEncryptionKey: 'A'.repeat(43) + '='
  });
  t.after(() => service.stop());
  await service.start();
  assert.equal(transport.calls('setTdlibParameters').length, 1);
  await service.stop();
  await nextTurn();
  assert.equal(service.auth.state, 'idle');
  assert.equal(service.error, '');
});

test('stop during the initial authorization request preserves the close error and completes cleanup', async (t) => {
  const transport = new ControlledTransport();
  const client = new TdClient(transport, 1000);
  const service = new TelegramService(client, {
    apiId: 12345, apiHash: 'a'.repeat(32), databaseDirectory: 'synthetic-db',
    filesDirectory: 'synthetic-files', databaseEncryptionKey: 'A'.repeat(43) + '='
  });
  t.after(() => service.stop());
  const starting = service.start();
  const rejection = assert.rejects(starting, /连接已关闭/);
  assert.equal(transport.calls('getAuthorizationState').length, 1);
  await service.stop();
  await rejection;
  assert.equal(service.auth.state, 'idle');
  assert.equal(transport.stopCount, 1);
});

test('repeated authorization states refresh rotating device-confirmation links', async (t) => {
  const { service, transport } = await serviceFixture(t);
  transport.emit({ '@type': 'updateAuthorizationState', authorization_state: {
    '@type': 'authorizationStateWaitOtherDeviceConfirmation', link: 'tg://login?token=first-synthetic-token'
  } });
  assert.equal(service.auth.link, 'tg://login?token=first-synthetic-token');
  transport.emit({ '@type': 'updateAuthorizationState', authorization_state: {
    '@type': 'authorizationStateWaitOtherDeviceConfirmation', link: 'tg://login?token=second-synthetic-token'
  } });
  assert.equal(service.auth.link, 'tg://login?token=second-synthetic-token');
});

test('a transient history error releases single-flight work and remains retryable', async (t) => {
  const fixture = await serviceFixture(t);
  await openWithHistory(fixture, 10, [message(10, 300, 'latest')]);
  const loading = fixture.service.loadHistory();
  fixture.transport.respond(fixture.transport.last('getChatHistory'), {
    '@type': 'error', code: 500, message: 'synthetic history failure'
  });
  await assert.rejects(loading, (error) => error instanceof TdError && error.code === 500);
  assert.equal(fixture.service.history.loading, false);
  assert.equal(fixture.service.history.exhausted, false);
  const retry = fixture.service.loadHistory();
  fixture.transport.respond(fixture.transport.last('getChatHistory'), {
    '@type': 'messages', messages: [message(10, 200, 'older')]
  });
  await retry;
  assert.deepEqual(fixture.service.store.listMessages(10).map(({ id }) => id), [serverMessageId(200), serverMessageId(300)]);
});

test('visible-message batching is canceled on close and never marks an abandoned chat', async (t) => {
  const fixture = await serviceFixture(t);
  await openWithHistory(fixture, 10, [message(10, 100, 'one'), message(10, 200, 'two')]);
  fixture.service.markVisible([serverMessageId(100), serverMessageId(100), serverMessageId(200)]);
  fixture.service.closeChat();
  await delay(110);
  assert.equal(fixture.transport.calls('viewMessages').length, 0);
});

test('backgrounding cancels visible-message batches and foregrounding permits fresh reports', async (t) => {
  const fixture = await serviceFixture(t);
  await openWithHistory(fixture, 10, [message(10, 100, 'one'), message(10, 200, 'two')]);
  fixture.service.markVisible([serverMessageId(100)]);
  fixture.service.setVisible(false);
  fixture.service.markVisible([serverMessageId(200)]);
  await delay(110);
  assert.equal(fixture.transport.calls('viewMessages').length, 0);

  fixture.service.setVisible(true);
  fixture.service.markVisible([serverMessageId(100), serverMessageId(200), serverMessageId(200)]);
  await delay(110);
  const reports = fixture.transport.calls('viewMessages');
  assert.equal(reports.length, 1);
  assert.equal(reports[0].chat_id, 10);
  assert.deepEqual(reports[0].message_ids, [serverMessageId(100), serverMessageId(200)]);
  fixture.transport.respond(reports[0], { '@type': 'ok' });
});
