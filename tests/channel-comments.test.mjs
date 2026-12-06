import test from 'node:test';
import assert from 'node:assert/strict';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';

const post = 10 * 1048576, root = 500 * 1048576;
class RecordedDemo extends DemoTransport {
  requests = []; overrides = new Map();
  start(callback) { this.callback = callback; super.start(callback); }
  send(payload) {
    const request = JSON.parse(payload); this.requests.push(request);
    if (this.overrides.has(request['@type'])) {
      const override = this.overrides.get(request['@type']);
      const value = typeof override === 'function' ? override(request) : override;
      Promise.resolve(value).then(value => this.callback(JSON.stringify({ ...value, '@extra': request['@extra'] })));
    } else super.send(payload);
  }
  calls(type) { return this.requests.filter(request => request['@type'] === type); }
  update(value) { this.callback(JSON.stringify(value)); }
}
async function fixture(t) {
  const transport = new RecordedDemo(), client = new TdClient(transport, 1000);
  const service = new TelegramService(client, { apiId: 1, apiHash: '0'.repeat(32), databaseDirectory: '/synthetic/db', filesDirectory: '/synthetic/files', databaseEncryptionKey: 'A'.repeat(43) + '=' });
  t.after(() => service.stop()); await service.start(); await service.loadChats();
  return { actor: service.comments, service, transport };
}
function comment(id, thread = root, chat = 3) {
  return { '@type': 'message', id, chat_id: chat, date: 1791691200, is_outgoing: false, sending_state: null, can_be_saved: true,
    sender_id: { '@type': 'messageSenderUser', user_id: 1001 }, topic_id: { '@type': 'messageTopicThread', message_thread_id: thread },
    content: { '@type': 'messageText', text: { '@type': 'formattedText', text: `Comment_${id}`, entities: [] } } };
}

test('normal Service reads, sends and locates channel comments without changing the parent composer', async t => {
  const { actor, service, transport } = await fixture(t);
  await service.openChat(5); service.composer.change('频道之外的主聊天草稿');
  const action = await service.actions.inspect(5, post);
  assert.equal(action.canGetMessageThread, true);
  await actor.open(5, post);
  assert.deepEqual(actor.snapshot().messages.map(row => row.id), [500, 501, 502].map(id => id * 1048576));
  assert.equal(actor.snapshot().canSend, true);
  assert.equal(actor.snapshot().exhausted, true);
  actor.changeText('只发送到这篇帖子的评论'); await actor.send();
  const request = transport.calls('sendMessage').at(-1);
  assert.equal(request.chat_id, 3);
  assert.deepEqual(request.topic_id, { '@type': 'messageTopicThread', message_thread_id: root });
  assert.equal(request.input_message_content.clear_draft, false);
  assert.equal(actor.snapshot().text, '');
  assert.equal(actor.snapshot().messages.at(-1).text, '只发送到这篇帖子的评论');
  assert.equal(service.composer.snapshot().text, '频道之外的主聊天草稿');
  const sent = actor.snapshot().messages.at(-1); await service.openSearchResult(3, sent.id);
  assert.ok(service.store.listMessages(3).some(row => row.id === sent.id));
});

test('comment pages discard an inclusive anchor and keep a connection-local post draft across closes', async t => {
  const { actor, transport } = await fixture(t);
  transport.overrides.set('getMessageThreadHistory', request => ({ '@type': 'messages', total_count: 40,
    messages: request.from_message_id ? [comment(600 * 1048576), comment(599 * 1048576)] : [comment(601 * 1048576), comment(600 * 1048576)] }));
  await actor.open(5, post); actor.changeText('评论草稿');
  assert.equal(actor.snapshot().exhausted, false);
  await actor.refresh(true);
  assert.equal(transport.calls('getMessageThreadHistory').at(-1).from_message_id, 600 * 1048576);
  assert.deepEqual(actor.snapshot().messages.map(row => row.id), [599 * 1048576]);
  assert.equal(actor.snapshot().text, '评论草稿');
  const previous = actor.snapshot().scope; actor.close(previous); await actor.open(5, post);
  assert.equal(actor.snapshot().text, '评论草稿');
  actor.close(previous); assert.equal(actor.snapshot().loaded, true);
});

test('wrong chat, thread, scheduled rows and duplicate ids cannot enter comment history', async t => {
  const { actor, transport } = await fixture(t);
  for (const rows of [[comment(root + 1, root, 4)], [comment(root + 1, root + 2)],
    [{ ...comment(root + 1), scheduling_state: { '@type': 'messageSchedulingStateSendAtDate', send_date: 1900000000 } }],
    [comment(root + 1), comment(root + 1)]]) {
    transport.overrides.set('getMessageThreadHistory', { '@type': 'messages', messages: rows });
    await assert.rejects(actor.open(5, post));
    assert.equal(actor.snapshot().loaded, false); assert.deepEqual(actor.snapshot().messages, []);
  }
});

test('unlinked discussion or source properties revocation prevents comment submission', async t => {
  const { actor, transport } = await fixture(t);
  await actor.open(5, post); actor.changeText('不得发送到错误来源');
  transport.overrides.set('getSupergroupFullInfo', { '@type': 'supergroupFullInfo', linked_chat_id: 0 });
  await assert.rejects(actor.send());
  assert.equal(transport.calls('sendMessage').length, 0);
  transport.overrides.delete('getSupergroupFullInfo');
  transport.overrides.set('getMessageProperties', { '@type': 'messageProperties', can_get_message_thread: false });
  await assert.rejects(actor.open(5, post));
  assert.equal(transport.calls('sendMessage').length, 0);
});

test('background, changed account and changed source revoke previous comment access', async t => {
  const { actor, service, transport } = await fixture(t);
  await actor.open(5, post); actor.changeText('本页草稿');
  transport.update({ '@type': 'updateMessageContent', chat_id: 5, message_id: post, new_content: {} });
  assert.equal(actor.snapshot().stale, true); assert.deepEqual(actor.snapshot().messages, []);
  await assert.rejects(actor.send());
  await actor.refresh();
  service.setVisible(false); service.setVisible(true);
  assert.equal(actor.snapshot().loaded, false); await assert.rejects(actor.send());
  await actor.open(5, post);
  transport.overrides.set('getMe', { '@type': 'user', id: 2000 });
  await assert.rejects(actor.send());
  assert.equal(transport.calls('sendMessage').length, 0);
  assert.deepEqual(actor.snapshot().messages, []);
});

test('late history cannot restore a closed or replaced comment panel', async t => {
  const { actor, transport } = await fixture(t);
  let release, waiting;
  const started = new Promise(resolve => { waiting = resolve; });
  transport.overrides.set('getMessageThreadHistory', () => new Promise(resolve => { release = resolve; waiting(); }));
  const work = actor.open(5, post); await started; actor.close();
  release({ '@type': 'messages', messages: [comment(root)] });
  await assert.rejects(work); assert.equal(actor.snapshot().loaded, false); assert.deepEqual(actor.snapshot().messages, []);
});

test('a wrong-thread send receipt is unconfirmed and preserves the comment draft', async t => {
  const { actor, transport } = await fixture(t);
  await actor.open(5, post); actor.changeText('需核对的评论');
  transport.overrides.set('sendMessage', { ...comment(1001 * 1048576, root + 1), is_outgoing: true });
  await assert.rejects(actor.send());
  assert.equal(transport.calls('sendMessage').length, 1);
  assert.equal(actor.snapshot().text, '需核对的评论'); assert.equal(actor.snapshot().canSend, false);
  await assert.rejects(actor.send()); assert.equal(transport.calls('sendMessage').length, 1);
});

test('discussion comments allow a non-member only when Telegram explicitly permits posting before joining', async t => {
  const { actor, service, transport } = await fixture(t);
  await actor.open(5, post);
  const base = service.store.getGroupBase(3);
  for (const [status, joinRequired, expected] of [
    [{ '@type': 'chatMemberStatusLeft' }, false, true],
    [{ '@type': 'chatMemberStatusLeft' }, true, false],
    [{ '@type': 'chatMemberStatusLeft' }, undefined, false],
    [{ '@type': 'chatMemberStatusBanned', banned_until_date: 0 }, false, false]
  ]) {
    transport.overrides.set('getSupergroup', { ...base, has_linked_chat: true, join_to_send_messages: joinRequired, status });
    await actor.open(5, post); assert.equal(actor.snapshot().canSend, expected);
    actor.changeText('未加入讨论组的评论');
    if (expected) await actor.send(); else await assert.rejects(actor.send());
  }
  assert.equal(transport.calls('sendMessage').length, 1);
  assert.equal(transport.calls('joinChat').length, 0);
});

test('thread and main-chat sends share the same submission lock', async t => {
  const { actor, service, transport } = await fixture(t);
  await actor.open(5, post); actor.changeText('只提交一次');
  let release, waiting;
  const started = new Promise(resolve => { waiting = resolve; });
  transport.overrides.set('sendMessage', () => new Promise(resolve => { release = resolve; waiting(); }));
  const work = actor.send(); await started;
  await assert.rejects(service.sender.sendText(3, '竞争发送', [], 0, () => true), /正在提交/);
  await assert.rejects(actor.send());
  release({ ...comment(1001 * 1048576), is_outgoing: true });
  await work;
  assert.equal(transport.calls('sendMessage').length, 1);
});
