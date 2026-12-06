import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeMessageWebPreview } from '../entry/src/main/ets/core/MessageWebPreview.ts';
import { normalizeWebMessageUrl } from '../entry/src/main/ets/core/MessageUrl.ts';
import { normalizeMessageLink, messageLinks } from '../entry/src/main/ets/core/MessageLinks.ts';
import { decodeMessage, applyMessageContent, messageRenderFingerprint } from '../entry/src/main/ets/core/Models.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { MessageSearch } from '../entry/src/main/ets/core/MessageSearch.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
const preview = (extra = {}) => ({ '@type': 'linkPreview', url: 'https://EXAMPLE.org:443/article', display_url: 'trusted.example', site_name: 'Example', title: 'Article', author: 'Author',
  description: { '@type': 'formattedText', text: 'Description', entities: [] }, type: { '@type': 'linkPreviewTypeArticle' }, ...extra });
const content = value => ({ '@type': 'messageText', text: { '@type': 'formattedText', text: 'Body', entities: [] }, link_preview: value });
const raw = (value = preview()) => ({ '@type': 'message', chat_id: 9, id: 100, date: 1, is_outgoing: false, content: content(value) });
test('preview identity uses actual normalized URL rather than provider display URL or skip-confirmation flags', () => {
  const value = decodeMessageWebPreview(preview({ skip_confirmation: true }));
  assert.equal(value.url, 'https://example.org/article'); assert.equal(value.host, 'example.org'); assert.equal(value.title, 'Article');
  assert.equal('skip_confirmation' in value, false); assert.equal(JSON.stringify(value).includes('trusted.example'), false);
});
test('only fully qualified HTTP previews become cards, including valid ports and explicit punycode', () => {
  assert.equal(decodeMessageWebPreview(preview({ url: 'http://127.0.0.1:8080/a' })).host, '127.0.0.1:8080');
  assert.equal(decodeMessageWebPreview(preview({ url: 'https://xn--e1afmkfd.xn--p1ai/a' })).host, 'xn--e1afmkfd.xn--p1ai');
  for (const url of ['www.example.org', 't.me/alice', '/relative', 'tg://resolve?domain=a', 'javascript:alert(1)', 'file:///a', 'data:text/plain,a', 'https://user:pass@example.org',
    'https://example.org\\@evil.test', 'https://ex\u202eample.org', 'https://a..org', 'https://example.org:0', 'https://example.org:65536', 'https://example.org/%GG', 'https://01.2.3.4', 'https://example.org/' + 'a'.repeat(2048)]) {
    assert.equal(decodeMessageWebPreview(preview({ url })), undefined, url);
  }
});
test('malformed or absent preview objects clear the card without fabricating a placeholder', () => {
  for (const value of [null, [], {}, { '@type': 'futurePreview', url: 'https://example.org' }, preview({ url: 1 }), preview({ url: '' })]) assert.equal(decodeMessageWebPreview(value), undefined);
});
test('preview labels are bounded Unicode text with control and bidi override removal', () => {
  const value = decodeMessageWebPreview(preview({ title: '😀'.repeat(300) + '\u202e', site_name: 'A\nB', author: '\u0000Author', description: { '@type': 'formattedText', text: '😀'.repeat(900) } }));
  assert.equal(Array.from(value.title).length, 192); assert.equal(Array.from(value.description).length, 512);
  assert.equal(value.siteName, 'A B'); assert.equal(value.author, 'Author'); assert.equal(/[\uFFFD\u202e\u0000]/.test(JSON.stringify(value)), false);
});
test('only typed formatted descriptions and true placement flags are interpreted', () => {
  const value = decodeMessageWebPreview(preview({ description: { text: 'untyped' }, site_name: 1, author: true, show_above_text: 'true' }));
  assert.equal(value.description, ''); assert.equal(value.siteName, ''); assert.equal(value.author, ''); assert.equal(value.aboveText, false);
  assert.equal(decodeMessageWebPreview(preview({ show_above_text: true })).aboveText, true);
});
test('unknown preview media types remain text metadata and cannot provide an embedded player target', () => {
  const value = decodeMessageWebPreview(preview({ type: { '@type': 'futurePlayer', url: 'https://other.example/private-player' }, title: '<script>literal</script>' }));
  assert.equal(value.kind, ''); assert.equal(value.title, '<script>literal</script>'); assert.equal(JSON.stringify(value).includes('private-player'), false);
});
test('shared web policy retains original link labels and Telegram routing while normalizing destinations', () => {
  const value = normalizeWebMessageUrl('HTTPS://Example.org:443?x=1'); assert.equal(value.url, 'https://example.org/?x=1'); assert.equal(value.label, 'HTTPS://Example.org:443?x=1');
  assert.equal(normalizeMessageLink('t.me/alice_demo').kind, 'telegram'); assert.equal(normalizeMessageLink('t.me/alice_demo').label, 'https://t.me/alice_demo');
  assert.equal(normalizeMessageLink('https://t.me:444/alice_demo').kind, 'unsupported'); assert.throws(() => normalizeWebMessageUrl('example.org', false));
});
test('link choices include forced preview URLs when body has no URL or is empty', () => {
  const message = decodeMessage(raw()); assert.equal(messageLinks(message)[0].url, 'https://example.org/article');
  message.text = ''; assert.equal(messageLinks(message).length, 1); message.webPreview = undefined; assert.deepEqual(messageLinks(message), []);
});
test('body entities and preview metadata deduplicate by actual destination without trusting the visible domain', () => {
  const item = raw(); item.content.text = { text: 'trusted.example', entities: [{ offset: 0, length: 15, type: { '@type': 'textEntityTypeTextUrl', url: 'https://example.org/article' } }] };
  const links = messageLinks(decodeMessage(item)); assert.equal(links.length, 1); assert.equal(links[0].host, 'example.org');
});
test('preview-only edits change rendering fingerprint and removing a preview removes its target', () => {
  const message = decodeMessage(raw()), before = messageRenderFingerprint(message);
  applyMessageContent(message, content(preview({ title: 'Updated', show_above_text: true }))); assert.notEqual(messageRenderFingerprint(message), before); assert.equal(message.webPreview.aboveText, true);
  applyMessageContent(message, content(null)); assert.equal(message.webPreview, undefined); assert.deepEqual(messageLinks(message), []);
});
test('a content-type change discards old preview metadata rather than attaching it to media or service events', () => {
  const message = decodeMessage(raw()); applyMessageContent(message, { '@type': 'messagePhoto', link_preview: preview(), caption: { text: 'Photo' } }); assert.equal(message.webPreview, undefined);
  applyMessageContent(message, { '@type': 'messageChatChangeTitle', title: 'Group' }); assert.equal(message.webPreview, undefined);
});
test('store snapshots isolate preview mutation and ingest no preview media into download state', () => {
  const store = new ChatStore(), item = raw(preview({ type: { '@type': 'linkPreviewTypeVideo', video: { video: { id: 999, local: { path: '/private' } } } } }));
  store.touchWindow(9); store.mergeSent(item); const value = store.listMessages(9)[0]; value.webPreview.url = 'https://changed.example/';
  assert.equal(store.listMessages(9)[0].webPreview.url, 'https://example.org/article'); assert.equal(store.getFile(999), undefined); store.flush();
});
test('live preview changes and removal survive late history responses', () => {
  const store = new ChatStore(), item = raw(); store.touchWindow(9); store.mergeSent(item); const revision = store.currentRevision();
  store.apply({ '@type': 'updateMessageContent', chat_id: 9, message_id: 100, new_content: content(preview({ title: 'Fresh' })) });
  store.mergeHistory(9, [item], revision); assert.equal(store.listMessages(9)[0].webPreview.title, 'Fresh');
  store.apply({ '@type': 'updateMessageContent', chat_id: 9, message_id: 100, new_content: content(null) });
  store.mergeHistory(9, [item], store.currentRevision()); assert.equal(store.listMessages(9)[0].webPreview, undefined); store.flush();
});
test('search results preserve isolated previews and apply live preview-only updates and removal', async t => {
  const transport = { callback: undefined, start(cb) { this.callback = cb; }, send(payload) { const r = JSON.parse(payload); this.callback(JSON.stringify({ '@type': 'foundChatMessages', messages: [raw()], total_count: 1, next_from_message_id: 0, '@extra': r['@extra'] })); }, async stop() {} };
  const client = new TdClient(transport), search = new MessageSearch(client); client.start(); t.after(async () => { search.stop(); await client.stop(); });
  await search.search('Body', 9); const value = search.snapshot().results[0]; value.webPreview.title = 'Changed'; assert.equal(search.snapshot().results[0].webPreview.title, 'Article');
  transport.callback(JSON.stringify({ '@type': 'updateMessageContent', chat_id: 9, message_id: 100, new_content: content(preview({ title: 'Live' })) })); assert.equal(search.snapshot().results[0].webPreview.title, 'Live');
  transport.callback(JSON.stringify({ '@type': 'updateMessageContent', chat_id: 9, message_id: 100, new_content: content(null) })); assert.equal(search.snapshot().results[0].webPreview, undefined);
});
test('preview URLs use the same unsupported Telegram restrictions as ordinary body links', () => {
  const message = decodeMessage(raw(preview({ url: 'https://t.me/login?token=synthetic' })));
  assert.equal(messageLinks(message)[0].kind, 'unsupported'); assert.equal(messageLinks(message)[0].host, 't.me');
});
test('dedicated offline fixture preserves both preview placements and rejects its invalid URL without fetching media', async t => {
  const client = new TdClient(new DemoTransport()); client.start(); t.after(() => client.stop());
  const response = await client.request('getChatHistory', { chat_id: 9, from_message_id: 0, offset: 0, limit: 40, only_local: false });
  const messages = response.messages.map(decodeMessage).sort((a, b) => a.id - b.id); assert.equal(messages.length, 3);
  assert.equal(messages[0].webPreview.host, 'example.org'); assert.equal(messages[0].webPreview.aboveText, false);
  assert.equal(messages[1].webPreview.aboveText, true); assert.equal(messages[2].webPreview, undefined);
});
