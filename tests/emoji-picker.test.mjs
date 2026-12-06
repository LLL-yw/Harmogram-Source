import test from 'node:test';
import assert from 'node:assert/strict';
import { localEmojis, isPickerEmoji, searchEmojiKeywords, emojiGroups } from '../entry/src/main/ets/core/EmojiPicker.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';

async function fixture(t) {
  const service = new TelegramService(new TdClient(new DemoTransport(), 1000), { apiId: 1, apiHash: '0'.repeat(32), databaseDirectory: '', filesDirectory: '', databaseEncryptionKey: 'A'.repeat(43) + '=' });
  t.after(() => service.stop());
  await service.start(); await service.openChat(1);
  return service;
}

test('local categories and bilingual search contain labeled single emoji sequences', () => {
  const all = emojiGroups.flatMap((name, group) => localEmojis('', group));
  assert.equal(all.length, 48);
  assert.equal(new Set(all.map(item => item.emoji)).size, all.length);
  assert.ok(all.every(item => item.label && isPickerEmoji(item.emoji)));
  for (const query of ['猫', ' CAT ', '🐱']) assert.equal(localEmojis(query)[0].emoji, '🐱');
  for (const value of ['🇨🇳', '1️⃣', '👨‍👩‍👧', '👋🏿']) assert.ok(isPickerEmoji(value));
  for (const value of ['', 'abc', '5', '👋🏿\n', '😀😀', '😀\u202E', '👨‍']) assert.equal(isPickerEmoji(value), false);
});

test('TDLib keyword search de-duplicates Unicode sequences and ignores malformed entries', async () => {
  const client = { async request(type, fields) {
    assert.equal(type, 'searchEmojis');
    assert.deepEqual(fields, { text: 'cat', input_language_codes: ['zh', 'en'] });
    return { '@type': 'emojiKeywords', emoji_keywords: ['🐱', '😺', '😺', 'invalid'].map(emoji => ({ '@type': 'emojiKeyword', emoji, keyword: 'cat' })) };
  } };
  assert.deepEqual((await searchEmojiKeywords(client, ' cat ')).map(item => item.emoji), ['🐱', '😺']);
  await assert.rejects(searchEmojiKeywords(client, ' '));
  await assert.rejects(searchEmojiKeywords({ request: async () => ({ '@type': 'unknown' }) }, 'cat'));
});

test('offline service inserts at a UTF-16 selection, preserves formatting and reply, and sends only on submit', async t => {
  const service = await fixture(t), composer = service.composer;
  const originalLast = service.store.listMessages(1).at(-1);
  const choices = await searchEmojiKeywords(service.client, 'hello');
  composer.change('A😀BC');
  composer.format(0, 5, 'bold');
  composer.reply(originalLast);
  assert.throws(() => composer.insertEmoji(choices[0].emoji, 2, 3));
  assert.equal(composer.insertEmoji(choices[0].emoji, 1, 3), 3);
  const state = composer.snapshot();
  assert.equal(state.text, 'A👋BC');
  assert.equal(state.entities[0].length, 5);
  assert.equal(state.replyId, originalLast.id);
  assert.equal(service.store.listMessages(1).at(-1).id, originalLast.id);
  await composer.submit();
  assert.equal(service.store.listMessages(1).at(-1).text, 'A👋BC');
});

test('emoji insertion distinguishes identical adjacent text and keeps the ordinary draft while editing', async t => {
  const service = await fixture(t), composer = service.composer;
  composer.change('普通草稿');
  composer.edit(service.store.listMessages(1).at(-1));
  composer.change('😀😀');
  composer.format(2, 4, 'italic');
  assert.equal(composer.insertEmoji('😀', 0, 0), 2);
  assert.equal(composer.snapshot().entities[0].offset, 4);
  composer.change('a'.repeat(4096));
  assert.throws(() => composer.insertEmoji('😀', 0, 0), /4096/);
  composer.cancelEdit();
  assert.equal(composer.snapshot().text, '普通草稿');
});
