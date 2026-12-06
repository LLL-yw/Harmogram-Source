import test from 'node:test';
import assert from 'node:assert/strict';
import { unsupportedContent } from '../entry/src/main/ets/core/UnsupportedContent.ts';
import { decodeMessage, applyMessageContent, messageRenderFingerprint } from '../entry/src/main/ets/core/Models.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
const raw = content => ({ '@type': 'message', id: 1048576, chat_id: 4, date: 100, is_outgoing: false, can_be_saved: true, sender_id: { '@type': 'messageSenderUser', user_id: 1002 }, content });
const photo = () => ({ '@type': 'messagePhoto', photo: { sizes: [{ width: 640, height: 400, photo: { '@type': 'file', id: 100, size: 100, local: { path: '/owned/photo.jpg', is_downloading_completed: true } } }] }, caption: { text: 'caption' } });
test('unsupported cards use bounded static guidance without extracting phone numbers, coordinates, invoice URLs or source paths', () => {
  for (const type of ['messageContact', 'messageLocation', 'messageVenue', 'messageInvoice', 'messagePaidMedia', 'messageSticker', 'messageStory', 'messageGame', 'messageChecklist']) {
    const result = unsupportedContent({ '@type': type, phone_number: '+123456789', longitude: 114.123456, url: 'https://example.org/payment-secret', path: '/private/account/path', token: 'private-token' });
    assert.ok(result.title.length < 40); assert.ok(result.description.length < 100); assert.doesNotMatch(JSON.stringify(result), /123456789|114\.123456|payment-secret|private-token|account\/path/);
    const message = decodeMessage(raw({ '@type': type })); assert.equal(message.media, undefined); assert.equal(message.unsupported.title, result.title);
  }
});
test('restricted and malformed supported media are distinguished, while ordinary valid media never receives an unsupported marker', () => {
  const unavailable = decodeMessage(raw({ '@type': 'messagePhoto' })); assert.match(unavailable.unsupported.title, /资料暂不可用/); assert.equal(unavailable.unsupported.restricted, false);
  const once = decodeMessage({ ...raw(photo()), can_be_saved: false, self_destruct_type: { '@type': 'messageSelfDestructTypeImmediately' }, self_destruct_in: 0 });
  assert.equal(once.media, undefined); assert.equal(once.unsupported.restricted, true); assert.match(once.unsupported.hint, /消息菜单/);
  assert.equal(decodeMessage(raw(photo())).unsupported, undefined); assert.equal(decodeMessage(raw({ '@type': 'messageText', text: { text: 'normal' } })).unsupported, undefined);
});
test('unknown or hostile constructor keys receive plain generic guidance and captions remain separate from diagnostic metadata', () => {
  for (const type of ['__proto__', 'constructor', '', 'messageFutureType']) { const value = unsupportedContent({ '@type': type, caption: { text: 'retain original caption' } }); assert.equal(typeof value.title, 'string'); assert.equal(value.hasCaption, true); assert.doesNotMatch(JSON.stringify(value), /retain original caption/); }
  assert.equal(unsupportedContent({ '@type': 'messageExpiredVideo' }, true).title, '内容已过期');
  assert.equal(unsupportedContent({ '@type': 'messageSticker', caption: [] }).hasCaption, false);
});
test('content changes clear old fallback state, retain text captions and invalidate render identity without restoring restricted media', () => {
  const value = decodeMessage(raw({ '@type': 'messageSticker', caption: { text: 'caption stays', entities: [] } })), before = messageRenderFingerprint(value);
  assert.equal(value.text, 'caption stays'); assert.equal(value.unsupported.hasCaption, true);
  applyMessageContent(value, photo()); assert.equal(value.unsupported, undefined); assert.ok(value.media); assert.notEqual(messageRenderFingerprint(value), before);
  const restricted = decodeMessage({ ...raw(photo()), self_destruct_in: 5 }); applyMessageContent(restricted, photo()); assert.equal(restricted.media, undefined); assert.equal(restricted.unsupported.restricted, true);
});
test('live store changes replace unsupported cards with current message content without registering arbitrary contact or invoice files', () => {
  const store = new ChatStore(); store.touchWindow(4); store.mergeHistory(4, [raw({ '@type': 'messageInvoice', file: { '@type': 'file', id: 999, local: { path: '/not-a-media-source' } } })], 0);
  assert.equal(store.listMessages(4)[0].unsupported.title, '付款请求'); assert.equal(store.getFile(999), undefined);
  store.apply({ '@type': 'updateMessageContent', chat_id: 4, message_id: 1048576, new_content: { '@type': 'messageText', text: { text: 'updated normal message', entities: [] } } });
  assert.equal(store.listMessages(4)[0].unsupported, undefined); assert.equal(store.listMessages(4)[0].text, 'updated normal message'); store.clear();
});
