import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { DraftService } from '../entry/src/main/ets/core/DraftService.ts';
import { ComposerController } from '../entry/src/main/ets/core/ComposerController.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { SessionHost } from '../entry/src/main/ets/core/SessionHost.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';

class Transport {
  callback;
  requests = [];
  handlers = new Map();
  startCount = 0;
  stopCount = 0;
  start(callback) { this.callback = callback; this.startCount++; }
  send(payload) {
    const request = JSON.parse(payload); this.requests.push(request);
    const response = this.handlers.get(request['@type'])?.(request);
    if (response) this.respond(request, response);
  }
  emit(value) { this.callback?.(JSON.stringify(value)); }
  respond(request, response) { this.emit({ ...response, '@extra': request['@extra'] }); }
  stop() { this.stopCount++; this.callback = undefined; return Promise.resolve(); }
  calls(type) { return this.requests.filter(request => request['@type'] === type); }
}
const wireDraft = (text, replyId = 0) => ({ '@type': 'draftMessage', date: 10,
  reply_to: replyId ? { '@type': 'inputMessageReplyToMessage', message_id: replyId } : null,
  content: { '@type': 'draftMessageContentText', text: { '@type': 'formattedText', text, entities: [] } } });
const draftUpdate = (chatId, value) => ({ '@type': 'updateChatDraftMessage', chat_id: chatId, draft_message: value, positions: [] });
const message = (chatId, id, text = 'text', sendingState = null) => ({ '@type': 'message', id, chat_id: chatId, date: 1,
  is_outgoing: true, sending_state: sendingState, content: { '@type': 'messageText', text: { '@type': 'formattedText', text, entities: [] } } });
function deferred() { let resolve, reject; const promise = new Promise((r, j) => { resolve = r; reject = j; }); return { promise, resolve, reject }; }
function draftFixture(t, debounce = 60000) {
  const transport = new Transport();
  const client = new TdClient(transport, 500);
  client.start();
  const drafts = new DraftService(client, debounce);
  drafts.setReady(true);
  drafts.apply({ '@type': 'updateNewChat', chat: { '@type': 'chat', id: 1, draft_message: null } });
  drafts.apply({ '@type': 'updateNewChat', chat: { '@type': 'chat', id: 2, draft_message: null } });
  t.after(async () => { drafts.stop(); await client.stop(); });
  return { transport, client, drafts };
}

test('draft writes coalesce and use current TL content with UTF-16 entities', async t => {
  const { drafts, transport } = draftFixture(t, 8);
  transport.handlers.set('setChatDraftMessage', () => ({ '@type': 'ok' }));
  drafts.update(1, 'a', []); drafts.update(1, 'ab', []);
  const entities = [{ '@type': 'textEntity', offset: 3, length: 3, type: { '@type': 'textEntityTypeMentionName', user_id: 7 } }];
  drafts.update(1, '😀 @小雨', entities, 1048576, 'original');
  await delay(30);
  assert.equal(transport.calls('setChatDraftMessage').length, 1);
  const saved = transport.calls('setChatDraftMessage')[0];
  assert.equal(saved.draft_message.content['@type'], 'draftMessageContentText');
  assert.deepEqual(saved.draft_message.content.text.entities, entities);
  assert.equal(saved.draft_message.reply_to.message_id, 1048576);
  assert.equal(drafts.get(1).dirty, false);
  const copy = drafts.get(1); copy.entities[0].offset = 99;
  assert.equal(drafts.get(1).entities[0].offset, 3);
});

test('late draft acknowledgement cannot clear newer input, and flushAll saves latest revision', async t => {
  const { drafts, transport } = draftFixture(t);
  drafts.update(1, 'first', []);
  const first = drafts.flush(1);
  const request = transport.calls('setChatDraftMessage')[0];
  drafts.update(1, 'newer input', []);
  transport.respond(request, { '@type': 'ok' });
  await first;
  assert.equal(drafts.get(1).text, 'newer input');
  assert.equal(drafts.get(1).dirty, true);
  transport.handlers.set('setChatDraftMessage', () => ({ '@type': 'ok' }));
  await drafts.flushAll();
  assert.equal(transport.calls('setChatDraftMessage').at(-1).draft_message.content.text.text, 'newer input');
  assert.equal(drafts.get(1).dirty, false);
});

test('remote drafts conflict with unsaved input and require an explicit resolution', async t => {
  const { drafts, transport } = draftFixture(t);
  drafts.update(1, 'local', []);
  drafts.apply(draftUpdate(1, wireDraft('remote', 42)));
  assert.equal(drafts.get(1).text, 'local');
  assert.equal(drafts.get(1).conflict, true);
  await drafts.flush(1);
  assert.equal(transport.calls('setChatDraftMessage').length, 0);
  drafts.resolve(1, true);
  assert.equal(drafts.get(1).text, 'remote');
  assert.equal(drafts.get(1).replyId, 42);
  assert.equal(drafts.get(1).dirty, false);
  drafts.update(1, 'local choice', []);
  drafts.apply(draftUpdate(1, wireDraft('other remote')));
  drafts.resolve(1, false);
  assert.equal(drafts.get(1).text, 'local choice');
  assert.equal(drafts.get(1).conflict, false);
  assert.equal(drafts.get(1).dirty, true);
});

test('unsupported audio, rich, effect and quote drafts are not overwritten with plain text', async t => {
  const { drafts, transport } = draftFixture(t);
  for (const value of [{ ...wireDraft(''), content: { '@type': 'draftMessageContentVoiceNote', file_path: '/voice' } },
    { ...wireDraft(''), content: { '@type': 'draftMessageContentRichMessage', message: {} } },
    { ...wireDraft(''), effect_id: 123 }, { ...wireDraft(''), effect_id: '9223372036854775807' },
    { ...wireDraft(''), reply_to: { '@type': 'inputMessageReplyToMessage', message_id: 1, quote: { '@type': 'inputTextQuote' } } }]) {
    drafts.apply(draftUpdate(2, value));
    assert.equal(drafts.get(2).supported, false);
    assert.throws(() => drafts.update(2, 'overwrite', []), /不支持/);
    await drafts.flush(2);
  }
  assert.equal(transport.calls('setChatDraftMessage').length, 0);
  drafts.apply(draftUpdate(2, { ...wireDraft('ordinary text'), effect_id: '0' }));
  assert.equal(drafts.get(2).supported, true);
});

test('a pending getChat snapshot cannot replace text entered after it started', async t => {
  const { drafts, transport } = draftFixture(t);
  const loading = drafts.load(1);
  drafts.update(1, 'typed during load', []);
  transport.respond(transport.calls('getChat')[0], { '@type': 'chat', id: 1, draft_message: wireDraft('old snapshot') });
  await loading;
  assert.equal(drafts.get(1).text, 'typed during load');
  assert.equal(drafts.get(1).conflict, false);
});

test('empty draft load publishes readiness; failures and stop preserve explicit state', async t => {
  const { drafts, transport } = draftFixture(t);
  const changed = [];
  drafts.subscribe(id => changed.push(id));
  transport.handlers.set('getChat', request => ({ '@type': 'chat', id: request.chat_id, draft_message: null }));
  await drafts.load(3);
  assert.equal(drafts.get(3).loaded, true);
  assert.ok(changed.includes(3));
  transport.handlers.set('setChatDraftMessage', () => ({ '@type': 'error', code: 500, message: 'draft offline' }));
  drafts.update(1, 'preserved after failure', []);
  await assert.rejects(drafts.flush(1), /draft offline/);
  assert.equal(drafts.get(1).text, 'preserved after failure');
  assert.equal(drafts.get(1).dirty, true);
  assert.match(drafts.get(1).error, /draft offline/);
  drafts.stop();
  drafts.apply(draftUpdate(1, wireDraft('late')));
  assert.equal(drafts.get(1).text, '');
});

test('composer isolates editing from normal draft, reply and mention metadata', async t => {
  const { drafts } = draftFixture(t);
  const composer = new ComposerController(drafts, { send: async () => ({ state: 'sent' }), edit: async () => {} });
  t.after(() => composer.stop());
  composer.select(1); composer.change('normal 😀'); composer.mention({ id: 7, username: '', name: '小雨' });
  composer.reply({ chatId: 1, id: 42, text: 'original' });
  const normal = drafts.get(1);
  composer.edit({ chatId: 1, id: 99, text: 'edit target', textEntities: [] }); composer.change('edited');
  assert.deepEqual(drafts.get(1), normal);
  composer.cancelEdit();
  assert.equal(composer.snapshot().text, normal.text);
  assert.equal(composer.snapshot().replyId, 42);
  composer.select(2); composer.change('second chat');
  composer.select(1);
  assert.equal(composer.snapshot().text, normal.text);
});

test('late send acceptance clears only its original chat draft and preserves a new chat', async t => {
  const { drafts } = draftFixture(t);
  const sending = deferred();
  const composer = new ComposerController(drafts, { send: () => sending.promise, edit: async () => {} });
  t.after(() => composer.stop());
  composer.select(1); composer.change('sent text');
  const submit = composer.submit();
  composer.select(2); composer.change('keep this');
  sending.resolve({ state: 'pending' });
  await submit;
  assert.equal(drafts.get(1).text, '');
  assert.equal(composer.snapshot().text, 'keep this');
  assert.equal(composer.snapshot().sending, false);
  drafts.update(1, 'new text', []);
  drafts.clearAccepted(1, 0);
  assert.equal(drafts.get(1).text, 'new text');
});

test('submit failure preserves all input and cannot be submitted twice concurrently', async t => {
  const { drafts } = draftFixture(t);
  const sending = deferred();
  let calls = 0;
  const composer = new ComposerController(drafts, { send: () => { calls++; return sending.promise; }, edit: async () => {} });
  t.after(() => composer.stop());
  composer.select(1); composer.change('preserve this');
  const submit = composer.submit(); const failure = assert.rejects(submit, /offline/);
  await assert.rejects(composer.submit(), /不能提交/);
  sending.reject(new Error('offline'));
  await failure;
  assert.equal(calls, 1);
  assert.equal(composer.snapshot().text, 'preserve this');
  assert.match(composer.snapshot().error, /offline/);
});

function serviceFixture(t, timeout = 500) {
  const transport = new Transport();
  transport.handlers.set('getAuthorizationState', () => ({ '@type': 'authorizationStateReady' }));
  transport.handlers.set('loadChats', () => {
    transport.emit({ '@type': 'updateNewChat', chat: { '@type': 'chat', id: 1, title: 'test chat',
      type: { '@type': 'chatTypePrivate', user_id: 1 }, draft_message: null,
      positions: [{ list: { '@type': 'chatListMain' }, order: '100', is_pinned: false }] } });
    return { '@type': 'ok' };
  });
  transport.handlers.set('getMe', () => ({ '@type': 'user', id: 1, first_name: 'me' }));
  transport.handlers.set('getChat', request => ({ '@type': 'chat', id: request.chat_id, draft_message: null }));
  transport.handlers.set('getChatHistory', () => ({ '@type': 'messages', messages: [] }));
  transport.handlers.set('openChat', () => ({ '@type': 'ok' }));
  transport.handlers.set('closeChat', () => ({ '@type': 'ok' }));
  const client = new TdClient(transport, timeout);
  const service = new TelegramService(client, { apiId: 1, apiHash: '0'.repeat(32), databaseDirectory: '', filesDirectory: '', databaseEncryptionKey: 'A'.repeat(43) + '=' });
  t.after(() => service.stop());
  return { service, client, transport };
}

test('sender timeout is explicitly uncertain and never automatically sends a duplicate', async t => {
  const { service, transport } = serviceFixture(t, 20);
  await service.start(); await service.openChat(1);
  service.composer.change('do not duplicate');
  await assert.rejects(service.composer.submit(), /结果暂未确认/);
  assert.equal(service.composer.snapshot().text, 'do not duplicate');
  assert.equal(transport.calls('sendMessage').length, 1);
  assert.equal(transport.calls('sendMessage')[0].input_message_content.clear_draft, false);
});

test('retry shares one request, respects restrictions and replaces the failed identity', async t => {
  const { service, transport } = serviceFixture(t);
  await service.start(); await service.openChat(1);
  let failed = { '@type': 'messageSendingStateFailed', can_retry: true, retry_after: 0, error: { '@type': 'error', message: 'failed' } };
  transport.handlers.set('getMessage', () => message(1, 1048576, 'failed text', failed));
  for (const extra of [{ retry_after: 2 }, { need_another_sender: true }, { need_another_reply_quote: true }, { need_drop_reply: true }, { required_paid_message_star_count: 1 }]) {
    failed = { '@type': 'messageSendingStateFailed', can_retry: true, ...extra };
    await assert.rejects(service.sender.retry(1, 1048576));
  }
  assert.equal(transport.calls('resendMessages').length, 0);
  failed = { '@type': 'messageSendingStateFailed', can_retry: true, retry_after: 0 };
  service.store.apply({ '@type': 'updateNewMessage', message: message(1, 1048576, 'failed text', failed) });
  const first = service.sender.retry(1, 1048576);
  const second = service.sender.retry(1, 1048576);
  assert.equal(first, second);
  await delay(0);
  const request = transport.calls('resendMessages')[0];
  assert.equal(transport.calls('resendMessages').length, 1);
  transport.respond(request, { '@type': 'messages', messages: [message(1, 2097152, 'failed text')] });
  await first;
  assert.deepEqual(service.store.listMessages(1).map(value => value.id), [2097152]);
});

test('null resend results leave the failed message available', async t => {
  const { service, transport } = serviceFixture(t);
  await service.start(); await service.openChat(1);
  const raw = message(1, 1048576, 'failed', { '@type': 'messageSendingStateFailed', can_retry: true });
  service.store.apply({ '@type': 'updateNewMessage', message: raw });
  transport.handlers.set('getMessage', () => raw);
  transport.handlers.set('resendMessages', () => ({ '@type': 'messages', messages: [null] }));
  await assert.rejects(service.sender.retry(1, 1048576), /原失败消息仍保留/);
  assert.equal(service.store.listMessages(1)[0].state, 'failed');
});

test('another failed retry retains the returned identity and allows retrying it', async t => {
  const { service, transport } = serviceFixture(t);
  await service.start(); await service.openChat(1);
  const failed = { '@type': 'messageSendingStateFailed', can_retry: true, error: { '@type': 'error', message: 'still offline' } };
  const original = message(1, 1048576, 'keep this message', failed);
  service.store.apply({ '@type': 'updateNewMessage', message: original });
  transport.handlers.set('getMessage', request => message(1, request.message_id, 'keep this message', failed));
  transport.handlers.set('resendMessages', () => ({ '@type': 'messages', messages: [message(1, 2097152, 'keep this message', failed)] }));
  await assert.rejects(service.sender.retry(1, 1048576), /still offline/);
  assert.deepEqual(service.store.listMessages(1).map(value => [value.id, value.state, value.canRetry]), [[2097152, 'failed', true]]);
  transport.handlers.set('resendMessages', () => ({ '@type': 'messages', messages: [message(1, 3145728, 'keep this message')] }));
  await service.sender.retry(1, 2097152);
  assert.deepEqual(service.store.listMessages(1).map(value => [value.id, value.state]), [[3145728, 'sent']]);
});

test('live retry success or deletion wins over a stale retry response', async t => {
  const { service, transport } = serviceFixture(t);
  await service.start(); await service.openChat(1);
  const failed = { '@type': 'messageSendingStateFailed', can_retry: true };
  service.store.apply({ '@type': 'updateNewMessage', message: message(1, 1048576, 'retry', failed) });
  transport.handlers.set('getMessage', request => message(1, request.message_id, 'retry', failed));
  const first = service.sender.retry(1, 1048576);
  await delay(0);
  transport.emit({ '@type': 'updateMessageSendSucceeded', old_message_id: 1048576, message: message(1, 2097152, 'retry') });
  transport.respond(transport.calls('resendMessages')[0], { '@type': 'messages', messages: [message(1, 2097152, 'retry', { '@type': 'messageSendingStatePending' })] });
  await first;
  assert.equal(service.store.listMessages(1)[0].state, 'sent');
  service.store.apply({ '@type': 'updateNewMessage', message: message(1, 3145728, 'retry', failed) });
  const second = service.sender.retry(1, 3145728);
  await delay(0);
  transport.emit({ '@type': 'updateDeleteMessages', chat_id: 1, message_ids: [3145728], is_permanent: true });
  transport.respond(transport.calls('resendMessages')[1], { '@type': 'messages', messages: [message(1, 3145728, 'retry')] });
  await second;
  assert.equal(service.store.listMessages(1).some(value => value.id === 3145728), false);
});

test('service initialization and shutdown share flights and a closed service cannot restart', async t => {
  const { service, transport } = serviceFixture(t);
  transport.handlers.delete('getAuthorizationState');
  const first = service.start(); const second = service.start();
  assert.equal(first, second);
  assert.equal(transport.startCount, 1);
  transport.respond(transport.calls('getAuthorizationState')[0], { '@type': 'authorizationStateReady' });
  await first;
  const closing = service.stop();
  assert.equal(closing, service.stop());
  await closing;
  await assert.rejects(service.start(), /会话已关闭/);
  assert.equal(transport.startCount, 1);
});

test('session replacement waits for native close and supersedes an earlier queued connection', async () => {
  const host = new SessionHost(); const close = deferred(); const events = [];
  const session = (name, closing = Promise.resolve()) => ({ start: async () => { events.push(`start ${name}`); }, stop: async () => { events.push(`stop ${name}`); await closing; } });
  const a = session('a', close.promise), b = session('b'), c = session('c');
  await host.connect(a);
  const connectB = host.connect(b); const rejectedB = assert.rejects(connectB, /取消/);
  await delay(0);
  assert.equal(events.includes('start b'), false);
  const connectC = host.connect(c);
  close.resolve();
  await rejectedB; await connectC;
  assert.equal(host.current, c);
  assert.equal(events.includes('start b'), false);
  assert.deepEqual(events.filter(event => event.startsWith('start')), ['start a', 'start c']);
  await host.stop();
});

test('failed native close blocks another start and disposes the unused session', async () => {
  const host = new SessionHost(); let starts = 0, stops = 0;
  await host.connect({ start: async () => {}, stop: async () => { throw new Error('native close failed'); } });
  await assert.rejects(host.stop(), /native close failed/);
  await assert.rejects(host.connect({ start: async () => { starts++; }, stop: async () => { stops++; } }), /关闭失败/);
  assert.equal(starts, 0); assert.equal(stops, 1);
});

test('offline transport saves and restores drafts and retries a real failed-message fixture', async t => {
  const service = new TelegramService(new TdClient(new DemoTransport(), 500), { apiId: 1, apiHash: '0'.repeat(32),
    databaseDirectory: '', filesDirectory: '', databaseEncryptionKey: 'A'.repeat(43) + '=' });
  t.after(() => service.stop());
  await service.start(); await service.loadChats(); await service.openChat(1);
  service.composer.change('per-chat draft'); await service.composer.saveDraft();
  await service.openChat(4);
  const failed = service.store.listMessages(4).find(value => value.state === 'failed');
  assert.ok(failed?.canRetry);
  await service.sender.retry(4, failed.id);
  assert.equal(service.store.listMessages(4).some(value => value.state === 'failed'), false);
  assert.equal(service.store.listMessages(4).filter(value => value.text === failed.text).length, 1);
  await service.openChat(1);
  assert.equal(service.composer.snapshot().text, 'per-chat draft');
});
