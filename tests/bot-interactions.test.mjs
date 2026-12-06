import test from 'node:test';
import assert from 'node:assert/strict';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { validCallbackData } from '../entry/src/main/ets/core/BotInteractions.ts';
const id = 850 * 1048576;
class RecordedDemo extends DemoTransport {
  requests = []; overrides = new Map();
  start(callback) { this.callback = callback; super.start(callback); }
  send(payload) { const request = JSON.parse(payload); this.requests.push(request);
    if (this.overrides.has(request['@type'])) { const handler = this.overrides.get(request['@type']); Promise.resolve(typeof handler === 'function' ? handler(request) : handler).then(result => this.callback(JSON.stringify({ ...result, '@extra': request['@extra'] }))); }
    else super.send(payload);
  }
  calls(type) { return this.requests.filter(request => request['@type'] === type); }
}
async function fixture(t) {
  const transport = new RecordedDemo(), service = new TelegramService(new TdClient(transport, 1000), { apiId: 1, apiHash: '0'.repeat(32), databaseDirectory: '/synthetic/db', filesDirectory: '/synthetic/media', databaseEncryptionKey: 'A'.repeat(43) + '=' });
  t.after(() => service.stop()); await service.start();
  const chat = await service.client.request('searchPublicChat', { username: 'bot_panel_demo' }); await service.social.chat(chat.id); await service.openChat(chat.id);
  return { service, actor: service.bots, transport, chatId: chat.id };
}
test('callback data accepts only canonical base64 for 1–64 bytes and never guesses malformed payloads', () => {
  for (let size = 1; size <= 64; size++) assert.equal(validCallbackData(Buffer.alloc(size, 7).toString('base64')), true);
  for (const value of ['', 'A', 'AB==', 'AAF=', 'bmV4dA', 'bmV4dA==\n', Buffer.alloc(65).toString('base64'), [], null]) assert.equal(validCallbackData(value), false);
});
test('normal Service reads bot commands and fills a typed UTF-16 command entity without sending or replacing existing draft text', async t => {
  const { service, actor, transport, chatId } = await fixture(t); service.composer.change('原有😀草稿'); await actor.open(chatId);
  assert.equal(actor.snapshot().commands.length, 3); assert.equal(actor.snapshot().commands[2].supported, false); await assert.rejects(actor.command(2));
  const command = await actor.command(1); service.composer.appendBotCommand(command); const draft = service.composer.snapshot();
  assert.equal(draft.text, '原有😀草稿\n/help'); const entity = draft.entities.at(-1); assert.equal(entity.type['@type'], 'textEntityTypeBotCommand'); assert.equal(draft.text.slice(entity.offset, entity.offset + entity.length), '/help');
  assert.equal(transport.calls('sendMessage').length, 0); assert.equal(transport.calls('getCallbackQueryAnswer').length, 0);
});
test('button selection is read-only, callback needs explicit confirmation, password buttons stay disabled and payloads never enter snapshots', async t => {
  const { service, actor, transport, chatId } = await fixture(t); const target = await service.actions.inspect(chatId, id); assert.equal(target.canViewBotButtons, true);
  await actor.open(chatId, id); assert.equal(actor.snapshot().buttons[1].supported, false); assert.throws(() => actor.choose(1));
  actor.choose(0); assert.equal(actor.snapshot().phase, 'confirm'); assert.equal(transport.calls('getCallbackQueryAnswer').length, 0);
  assert.doesNotMatch(JSON.stringify(actor.snapshot()), /bmV4dA|cHc=/); actor.cancel(); assert.equal(actor.snapshot().phase, 'ready');
  actor.choose(0); await actor.confirm(); assert.equal(transport.calls('getCallbackQueryAnswer').length, 1); assert.match(actor.snapshot().answer, /离线合成/);
  assert.equal(transport.calls('sendMessage').length, 0);
});
test('a fresh markup change or live message update revokes the old button confirmation before a callback is sent', async t => {
  const { actor, transport, service, chatId } = await fixture(t); await actor.open(chatId, id); actor.choose(0);
  const raw = await service.client.request('getMessage', { chat_id: chatId, message_id: id }); raw.reply_markup.rows[0][0].type.data = 'Y2hhbmdlZA=='; transport.overrides.set('getMessage', raw);
  await assert.rejects(actor.confirm()); assert.equal(transport.calls('getCallbackQueryAnswer').length, 0);
  transport.overrides.delete('getMessage'); await actor.open(chatId, id); actor.choose(0);
  transport.callback(JSON.stringify({ '@type': 'updateMessageReplyMarkup', chat_id: chatId, message_id: id, reply_markup: null }));
  await assert.rejects(actor.confirm()); assert.equal(actor.snapshot().phase, 'changed');
});
test('a changed account cannot execute a callback and unknown replies block the same payload across manual refreshes', async t => {
  const { actor, transport, chatId } = await fixture(t); await actor.open(chatId, id); actor.choose(0);
  transport.overrides.set('getMe', { '@type': 'user', id: 2000 }); await assert.rejects(actor.confirm()); assert.equal(transport.calls('getCallbackQueryAnswer').length, 0);
  transport.overrides.delete('getMe'); await actor.open(chatId, id); actor.choose(0); transport.overrides.set('getCallbackQueryAnswer', { '@type': 'error', code: 500, message: 'synthetic unknown callback' });
  await assert.rejects(actor.confirm()); await actor.open(chatId, id); actor.choose(0); await assert.rejects(actor.confirm()); assert.equal(transport.calls('getCallbackQueryAnswer').length, 1);
});
test('late callback answers after background or close never restore the old answer or expose an external URL', async t => {
  const { actor, service, transport, chatId } = await fixture(t); await actor.open(chatId, id); actor.choose(0); let release, entered;
  const waiting = new Promise(resolve => { entered = resolve; }); transport.overrides.set('getCallbackQueryAnswer', () => new Promise(resolve => { release = resolve; entered(); }));
  const operation = actor.confirm(); await waiting; service.setVisible(false); service.setVisible(true);
  release({ '@type': 'callbackQueryAnswer', text: 'late answer', show_alert: true, url: 'https://example.org/should-not-open' }); await assert.rejects(operation);
  assert.equal(actor.snapshot().answer, ''); assert.doesNotMatch(JSON.stringify(actor.snapshot()), /should-not-open/);
});
test('normal callback URLs are reduced to a manual-review flag and ordinary users or forwarded sources cannot become bot action authority', async t => {
  const { actor, transport, chatId, service } = await fixture(t); await actor.open(chatId, id); actor.choose(0);
  transport.overrides.set('getCallbackQueryAnswer', { '@type': 'callbackQueryAnswer', text: 'review link', show_alert: true, url: 'https://example.org/private-path' }); await actor.confirm();
  assert.equal(actor.snapshot().externalLink, true); assert.equal(actor.snapshot().alert, true); assert.doesNotMatch(JSON.stringify(actor.snapshot()), /private-path/);
  await assert.rejects(actor.open(4));
  const raw = await service.client.request('getMessage', { chat_id: chatId, message_id: id }); raw.forward_info = {}; transport.overrides.set('getMessage', raw); await assert.rejects(actor.open(chatId, id));
});

const keyboardId = 851 * 1048576;

test('active reply keyboard keeps formatted draft, reply target, and Unicode while filling; sensitive buttons cannot dispatch', async t => {
  const { actor, service, transport, chatId } = await fixture(t);
  const target = await service.actions.inspect(chatId, keyboardId);
  assert.equal(target.canViewBotButtons, true);
  service.composer.change('原文😀');
  service.composer.format(0, 2, 'bold');
  service.composer.reply(target.message);
  const before = service.composer.snapshot();
  await actor.open(chatId, 0, true);
  const keyboard = actor.snapshot();
  assert.equal(keyboard.messageId, keyboardId);
  assert.deepEqual(keyboard.buttons.map(b => b.kind), ['text', 'unsupported', 'unsupported']);
  for (const key of [1, 2]) await assert.rejects(actor.keyboardText(key));
  assert.throws(() => actor.choose(0));
  service.composer.appendBotKeyboardText(await actor.keyboardText(0));
  const after = service.composer.snapshot();
  assert.equal(after.text, before.text + '\n继续演示 😀');
  assert.deepEqual(after.entities, before.entities);
  assert.equal(after.replyId, keyboardId);
  assert.equal(transport.calls('sendMessage').length + transport.calls('getCallbackQueryAnswer').length, 0);
});

test('an absent active keyboard opens an empty panel without falling back to commands or an old keyboard', async t => {
  const { actor, service, transport, chatId } = await fixture(t);
  const chat = await service.client.request('getChat', { chat_id: chatId });
  transport.overrides.set('getChat', { ...chat, reply_markup_message_id: 0 });
  const count = transport.calls('getUserFullInfo').length;
  await actor.open(chatId, 0, true);
  assert.equal(actor.snapshot().phase, 'ready');
  assert.equal(actor.snapshot().keyboard, true);
  assert.deepEqual(actor.snapshot().buttons, []);
  assert.equal(transport.calls('getUserFullInfo').length, count);
  await assert.rejects(actor.open(chatId, keyboardId));
});

test('active keyboard changing during read or after selection revokes the old action', async t => {
  const { actor, service, transport, chatId } = await fixture(t);
  const chat = await service.client.request('getChat', { chat_id: chatId });
  let reads = 0;
  transport.overrides.set('getChat', () => ({ ...chat, reply_markup_message_id: ++reads === 1 ? keyboardId : 0 }));
  await assert.rejects(actor.open(chatId, 0, true));
  transport.overrides.delete('getChat');
  await actor.open(chatId, keyboardId);
  transport.callback(JSON.stringify({ '@type': 'updateChatReplyMarkup', chat_id: chatId, reply_markup_message: null }));
  await assert.rejects(actor.keyboardText(0));
  assert.equal(actor.snapshot().buttons.length, 0);
  await actor.open(chatId, id);
  await assert.rejects(actor.keyboardText(0));
});

test('forced replies, unsafe text, and text changed after presentation cannot populate a draft', async t => {
  const { actor, service, transport, chatId } = await fixture(t);
  const raw = await service.client.request('getMessage', { chat_id: chatId, message_id: keyboardId });
  transport.overrides.set('getMessage', raw);
  raw.reply_markup.force_reply = true;
  await actor.open(chatId, keyboardId);
  assert.equal(actor.snapshot().buttons[0].supported, false);
  raw.reply_markup.force_reply = false;
  raw.reply_markup.rows[0][0].text = '隐藏\u202e';
  await actor.open(chatId, keyboardId);
  await assert.rejects(actor.keyboardText(0));
  assert.throws(() => service.composer.appendBotKeyboardText('隐藏\u202e'));
  raw.reply_markup.rows[0][0].text = '原按钮';
  await actor.open(chatId, keyboardId);
  raw.reply_markup.rows[0][0].text = '新按钮';
  await assert.rejects(actor.keyboardText(0));
  assert.equal(actor.snapshot().phase, 'changed');
  assert.equal(service.composer.snapshot().text, '');
});

test('close during a dispatched callback keeps pending status and prevents duplicate submission after re-entry', async t => {
  const { actor, transport, chatId } = await fixture(t);
  await actor.open(chatId, id);
  actor.choose(0);
  let release, entered;
  const waiting = new Promise(resolve => { entered = resolve; });
  transport.overrides.set('getCallbackQueryAnswer', () => new Promise(resolve => { release = resolve; entered(); }));
  const operation = actor.confirm();
  await waiting;
  actor.close();
  assert.equal(actor.snapshot().phase, 'closed');
  assert.equal(actor.snapshot().busy, true);
  await assert.rejects(actor.open(chatId, id));
  release({ '@type': 'callbackQueryAnswer', text: '迟到', show_alert: false, url: '' });
  await assert.rejects(operation);
  assert.equal(actor.snapshot().answer, '');
  assert.equal(actor.snapshot().busy, false);
  await actor.open(chatId, id);
  actor.choose(0);
  await assert.rejects(actor.confirm());
  assert.equal(transport.calls('getCallbackQueryAnswer').length, 1);
});
