import test from 'node:test';
import assert from 'node:assert/strict';
import { IncomingLinks, incomingLinkKind } from '../entry/src/main/ets/core/IncomingLinks.ts';
import { DEMO_SOCKS_LINK } from '../entry/src/main/ets/core/ProxyLinks.ts';

test('incoming links classify official profile, contact and invite forms', () => {
  for (const uri of ['https://t.me/alice', 'http://telegram.me/alice?profile', 'telegram.dog/alice',
    'tg://resolve?domain=alice&profile', 'tg:resolve?phone=%2B8613800000000',
    'https://t.me/contact/demo-alice', 'tg://contact?token=demo-alice',
    'https://t.me/+harmogram-demo', 'https://t.me/joinchat/harmogram-demo', 'tg://join?invite=harmogram-demo']) {
    assert.equal(incomingLinkKind(uri), 'social', uri);
  }
  assert.equal(incomingLinkKind(DEMO_SOCKS_LINK), 'proxy');
});
test('incoming links reject forged authorities and unsupported actions before connection', () => {
  for (const uri of ['https://t.me.evil.test/alice', 'https://t.me@evil.test/alice', 'https://t.me:443/alice',
    'file:///alice', 'tg://login?token=secret', 'tg://oauth?token=secret', 'https://t.me/oauth?startapp=secret',
    'https://t.me/invoice/secret', 'https://t.me/alice?start=secret',
    'tg://resolve?domain=alice&text=draft', 'tg://resolve?domain=oauth']) {
    assert.throws(() => incomingLinkKind(uri), /暂不支持/);
  }
});
test('incoming parser rejects ambiguous, encoded control and malformed input without echoing it', () => {
  for (const suffix of ['domain=alice&domain=bob', 'domain=alice&%64omain=bob', 'domain=%ZZ', 'domain=alice%00',
    'domain=alice&profile=1', 'domain=alice&', 'domain=alice#other', 'domain=alice&phone=1234567']) {
    assert.throws(() => incomingLinkKind(`tg://resolve?${suffix}`), /暂不支持/);
  }
  for (const uri of ['https://t.me/ali\nce', 'https://t.me/ali\\ce', ' '.repeat(2049),
    'tg://socks?server=private.example&port=0&pass=do-not-echo']) {
    assert.throws(() => incomingLinkKind(uri), error => !error.message.includes('do-not-echo') && !error.message.includes('private.example'));
  }
});
test('cold launch is retained until a connected and authorized session is available', () => {
  const inbox = new IncomingLinks(); inbox.receive('tg://contact?token=demo-alice');
  assert.equal(inbox.snapshot().count, 1);
  assert.equal(inbox.take(false, false), undefined);
  assert.equal(inbox.take(true, false), undefined);
  const link = inbox.take(true, true);
  assert.equal(link.uri, 'tg://contact?token=demo-alice'); assert.equal(inbox.snapshot().count, 0);
  assert.equal(inbox.snapshot().active, true);
});
test('proxy preview is available before account authorization but requires a started client', () => {
  const inbox = new IncomingLinks(); inbox.receive(DEMO_SOCKS_LINK);
  assert.equal(inbox.take(false, true), undefined);
  const link = inbox.take(true, false); assert.equal(link.kind, 'proxy');
  inbox.finish(link.id); assert.equal(inbox.take(true, true), undefined);
});
test('warm requests cannot overwrite an active confirmation or take a second link', () => {
  const inbox = new IncomingLinks(); inbox.receive(DEMO_SOCKS_LINK);
  const first = inbox.take(true, false);
  inbox.receive('https://t.me/+harmogram-demo');
  assert.equal(inbox.take(true, true), undefined); assert.equal(inbox.snapshot().count, 1);
  inbox.finish(first.id + 1); assert.equal(inbox.snapshot().active, true);
  inbox.finish(first.id); assert.equal(inbox.take(true, true).uri, 'https://t.me/+harmogram-demo');
});
test('exact duplicate wants are coalesced while pending and active, never replayed automatically', () => {
  const inbox = new IncomingLinks(); inbox.receive(DEMO_SOCKS_LINK); inbox.receive(DEMO_SOCKS_LINK);
  assert.equal(inbox.snapshot().count, 1); const link = inbox.take(true, true);
  inbox.receive(DEMO_SOCKS_LINK); assert.equal(inbox.snapshot().count, 0);
  inbox.finish(link.id); assert.equal(inbox.take(true, true), undefined);
  inbox.receive(DEMO_SOCKS_LINK); assert.equal(inbox.snapshot().count, 1);
});
test('bounded FIFO keeps four pending wants and leaves existing links intact on overflow', () => {
  const inbox = new IncomingLinks();
  for (let i = 0; i < 5; i++) inbox.receive(`https://t.me/contact/token${i}`);
  assert.equal(inbox.snapshot().count, 4); assert.match(inbox.snapshot().notice, /已满/);
  for (let i = 0; i < 4; i++) {
    const link = inbox.take(true, true); assert.equal(link.uri, `https://t.me/contact/token${i}`); inbox.finish(link.id);
  }
  assert.equal(inbox.take(true, true), undefined);
});
test('rejecting a bad want preserves pending input and emits only a generic notice', () => {
  const inbox = new IncomingLinks(); let events = 0; const off = inbox.subscribe(() => events++);
  inbox.receive(DEMO_SOCKS_LINK); inbox.receive('tg://login?token=private-token');
  assert.equal(inbox.snapshot().count, 1); assert.match(inbox.snapshot().notice, /暂不支持/);
  assert.equal(JSON.stringify(inbox.snapshot()).includes('private-token'), false);
  inbox.dismissNotice(); assert.equal(inbox.snapshot().notice, ''); assert.equal(events, 3);
  off(); inbox.receive('https://t.me/alice'); assert.equal(events, 3);
});
test('snapshots omit credentials and claimed values cannot mutate stored deduplication', () => {
  const uri = `${DEMO_SOCKS_LINK}&user=private-user&pass=private-pass`;
  const inbox = new IncomingLinks(); inbox.receive(uri);
  assert.doesNotMatch(JSON.stringify(inbox.snapshot()), /private-|proxy.example|uri/);
  const link = inbox.take(true, true); link.uri = 'changed';
  inbox.receive(uri); assert.equal(inbox.snapshot().count, 0);
});
test('ignore removes only the first pending link and clear releases active and pending links', () => {
  const inbox = new IncomingLinks(); inbox.receive(DEMO_SOCKS_LINK);
  const first = inbox.take(true, true);
  inbox.receive('https://t.me/alice'); inbox.receive('https://t.me/bob'); inbox.discardNext();
  assert.equal(inbox.snapshot().active, true); assert.equal(inbox.snapshot().count, 1);
  inbox.clear(); assert.deepEqual(inbox.snapshot(), { count: 0, nextKind: '', active: false, notice: '' });
  inbox.finish(first.id); assert.equal(inbox.take(true, true), undefined);
});
