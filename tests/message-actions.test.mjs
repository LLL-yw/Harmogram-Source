import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { MessageTextDraft, validateText } from '../entry/src/main/ets/core/MessageActions.ts';
import { decodeMessage, messageRenderFingerprint } from '../entry/src/main/ets/core/Models.ts';

class ControlledDemo extends DemoTransport {
  requests = [];
  handlers = new Map();
  callback;
  start(callback) { this.callback = callback; super.start(callback); }
  send(payload) {
    const request = JSON.parse(payload); this.requests.push(request);
    const handler = this.handlers.get(request['@type']);
    if (!handler) { super.send(payload); return; }
    const response = handler(request);
    if (response) this.respond(request, response);
  }
  emit(value) { this.callback?.(JSON.stringify(value)); }
  respond(request, value) { this.emit({ ...value, '@extra': request['@extra'] }); }
  calls(type) { return this.requests.filter(request => request['@type'] === type); }
}
async function fixture(t) {
  const transport = new ControlledDemo();
  const service = new TelegramService(new TdClient(transport, 1000), { apiId: 1, apiHash: '0'.repeat(32),
    databaseDirectory: '', filesDirectory: '', databaseEncryptionKey: 'A'.repeat(43) + '=' });
  t.after(() => service.stop());
  await service.start(); await service.loadChats(); await service.openChat(1);
  return { transport, service, actions: service.actions, store: service.store };
}
const incomingId = 100 * 1048576;
const outgoingId = 300 * 1048576;
const properties = fields => ({ '@type': 'messageProperties', can_be_replied: true, can_be_edited: true,
  can_be_deleted_only_for_self: true, can_be_deleted_for_all_users: true, can_be_forwarded: true, ...fields });

test('offline reply, edit, forward and confirmed delete persist across history reload', async t => {
  const { service, actions, store, transport } = await fixture(t);
  assert.equal((await actions.inspect(1, incomingId)).canEdit, false);
  await service.sendText('😀 回复原文', [], incomingId);
  const reply = store.listMessages(1).at(-1);
  assert.equal(reply.replyToMessageId, incomingId);
  assert.match(reply.replyPreview, /欢迎/);
  assert.equal(transport.calls('sendMessage').at(-1).reply_to['@type'], 'inputMessageReplyToMessage');
  await actions.edit(1, outgoingId, '编辑后的文字');
  assert.equal(store.listMessages(1).find(message => message.id === outgoingId).text, '编辑后的文字');
  assert.equal(store.listMessages(1).find(message => message.id === outgoingId).edited, true);
  await actions.forward(1, outgoingId, 3);
  await service.openChat(3);
  assert.equal(store.listMessages(3).at(-1).text, '编辑后的文字');
  assert.ok(store.listMessages(3).at(-1).forwardLabel);
  assert.equal(transport.calls('forwardMessages')[0].send_copy, false);
  await actions.remove(1, incomingId, false);
  assert.equal(store.listMessages(1).find(message => message.id === reply.id).replyPreview, '原消息已删除');
  await service.openChat(1);
  assert.equal(store.listMessages(1).some(message => message.id === incomingId), false);
  await assert.rejects(service.sendText('不能回复已删除消息', [], incomingId), /已删除/);
  assert.equal(transport.calls('sendMessage').length, 1);
});

test('permission revocation and invalid targets prevent mutations', async t => {
  const { actions, transport, store } = await fixture(t);
  transport.handlers.set('getMessageProperties', () => properties({ can_be_edited: false, can_be_forwarded: false,
    can_be_deleted_for_all_users: false, can_be_deleted_only_for_self: false }));
  await assert.rejects(actions.edit(1, outgoingId, '无权限'), /不能编辑/);
  await assert.rejects(actions.forward(1, outgoingId, 3), /不允许转发/);
  await assert.rejects(actions.remove(1, outgoingId, true), /权限已变更/);
  assert.equal(transport.calls('editMessageText').length + transport.calls('forwardMessages').length + transport.calls('deleteMessages').length, 0);
  store.mergeChat({ '@type': 'chat', id: 1, title: 'channel', type: { '@type': 'chatTypeSupergroup', supergroup_id: 1, is_channel: true } });
  await assert.rejects(actions.remove(1, outgoingId, false), /所有成员/);
  await assert.rejects(actions.inspect(0, outgoingId), /不可操作/);
});

test('edit success cannot replace a newer live edit or revive deletion', async t => {
  const { actions, store, transport } = await fixture(t);
  let request;
  transport.handlers.set('editMessageText', value => { request = value; });
  const edit = actions.edit(1, outgoingId, '旧 RPC');
  while (!request) await delay(5);
  const text = { '@type': 'messageText', text: { '@type': 'formattedText', text: '较新的实时更新', entities: [] } };
  store.apply({ '@type': 'updateMessageContent', chat_id: 1, message_id: outgoingId, new_content: text });
  transport.respond(request, { '@type': 'message', id: outgoingId, chat_id: 1, content: { ...text, text: { ...text.text, text: '旧 RPC' } } });
  await edit;
  assert.equal(store.listMessages(1).find(message => message.id === outgoingId).text, '较新的实时更新');
  request = undefined;
  const deletedEdit = actions.edit(1, outgoingId, '已被删除');
  while (!request) await delay(5);
  store.apply({ '@type': 'updateDeleteMessages', chat_id: 1, message_ids: [outgoingId], is_permanent: true });
  transport.respond(request, { '@type': 'message', id: outgoingId, chat_id: 1, content: text });
  await deletedEdit;
  assert.equal(store.listMessages(1).some(message => message.id === outgoingId), false);
});

test('confirmed edit replaces older cached content even without a live edit event', async t => {
  const { actions, store, transport } = await fixture(t);
  store.apply({ '@type': 'updateMessageContent', chat_id: 1, message_id: outgoingId,
    new_content: { '@type': 'messageText', text: { '@type': 'formattedText', text: '此前的编辑', entities: [] } } });
  transport.handlers.set('editMessageText', request => ({ '@type': 'message', id: outgoingId, chat_id: 1, is_outgoing: true,
    edit_date: 1, content: { '@type': 'messageText', text: request.input_message_content.text } }));
  await actions.edit(1, outgoingId, '本次的新编辑');
  assert.equal(store.listMessages(1).find(message => message.id === outgoingId).text, '本次的新编辑');
});

test('forward null result and deletion failure never report success or remove locally', async t => {
  const { actions, transport, store } = await fixture(t);
  transport.handlers.set('forwardMessages', () => ({ '@type': 'messages', messages: [null] }));
  await assert.rejects(actions.forward(1, outgoingId, 3), /未完成/);
  transport.handlers.set('deleteMessages', () => ({ '@type': 'error', code: 403, message: '删除失败' }));
  await assert.rejects(actions.remove(1, outgoingId, false), /删除失败/);
  assert.ok(store.listMessages(1).some(message => message.id === outgoingId));
});

test('offline forwarding to a readonly channel fails instead of inventing a sent post', async t => {
  const { actions, store } = await fixture(t);
  await assert.rejects(actions.forward(1, outgoingId, 5), /只读频道/);
  assert.equal(store.listMessages(5).length, 0);
});

test('stopping during inspection prevents follow-up mutations', async t => {
  const { actions, transport, service } = await fixture(t);
  let pending;
  transport.handlers.set('getMessageProperties', request => { pending = request; });
  const edit = actions.edit(1, outgoingId, '晚到操作');
  const rejected = assert.rejects(edit, /关闭|取消/);
  while (!pending) await delay(5);
  await service.stop();
  await rejected;
  assert.equal(transport.calls('editMessageText').length, 0);
});

test('leaving and returning during reply inspection cancels the abandoned send', async t => {
  const { transport, service } = await fixture(t);
  let pending;
  transport.handlers.set('getMessageProperties', request => { pending = request; });
  const sending = service.sendText('旧页面的回复', [], incomingId);
  const rejected = assert.rejects(sending, /会话已切换/);
  while (!pending) await delay(5);
  await service.openChat(3);
  await service.openChat(1);
  transport.respond(pending, properties({}));
  await rejected;
  assert.equal(transport.calls('sendMessage').length, 0);
});

test('UTF-16 text edits preserve unaffected nested formatting and named mentions', () => {
  const draft = new MessageTextDraft();
  const entities = [{ '@type': 'textEntity', offset: 3, length: 3, type: { '@type': 'textEntityTypeBold' } },
    { '@type': 'textEntity', offset: 3, length: 3, type: { '@type': 'textEntityTypeMentionName', user_id: 12 } }];
  draft.reset('😀 @小雨 后文', entities);
  draft.edit('前😀 @小雨 后文');
  assert.deepEqual(draft.entities.map(entity => entity.offset), [4, 4]);
  validateText(draft.text, draft.entities);
  draft.edit('前😀 @小陈 后文');
  assert.equal(draft.entities.length, 0);
  assert.throws(() => validateText('😀', [{ ...entities[0], offset: 2 }]), /位置无效/);
  assert.throws(() => validateText(' '.repeat(3)), /不能为空/);
  assert.throws(() => validateText('😀'.repeat(4097)), /4096/);
});

test('reply and edit metadata refreshes rows while returned entities are isolated', async t => {
  const { store } = await fixture(t);
  const original = decodeMessage({ '@type': 'message', id: 1, chat_id: 1, date: 1, content: { '@type': 'messageText',
    text: { '@type': 'formattedText', text: 'hello', entities: [{ '@type': 'textEntity', offset: 0, length: 5, type: { '@type': 'textEntityTypeBold' } }] } } });
  store.mergeHistory(1, [{ '@type': 'message', id: 1, chat_id: 1, date: 1, content: { '@type': 'messageText',
    text: { '@type': 'formattedText', text: 'hello', entities: original.textEntities } } }], store.currentRevision());
  const returned = store.listMessages(1).find(message => message.id === 1);
  returned.textEntities[0].offset = 99;
  assert.equal(store.listMessages(1).find(message => message.id === 1).textEntities[0].offset, 0);
  assert.notEqual(messageRenderFingerprint(original), messageRenderFingerprint({ ...original, edited: true }));
});

function captionPhoto() {
  return { '@type': 'message', id: outgoingId, chat_id: 1, date: 100, is_outgoing: true, can_be_saved: true,
    content: { '@type': 'messagePhoto', photo: { sizes: [{ width: 10, height: 10, photo: { id: 17 } }] },
      caption: { '@type': 'formattedText', text: '旧说明', entities: [] }, show_caption_above_media: false } };
}
test('changed caption, edit permission, protected content, and replacement media invalidate open caption editors', async t => {
  const { service, actions, transport } = await fixture(t);
  for (const change of [
    (raw) => { raw.content.caption.text = '其他设备的新说明'; },
    (raw) => { raw.content.photo.sizes[0].photo.id++; },
    (raw, props) => { props.can_be_edited = false; },
    (raw, props) => { props.has_protected_content_by_other_user = true; },
    (raw) => { raw.reply_markup = { '@type': 'replyMarkupInlineKeyboard', rows: [] }; }
  ]) {
    const raw = captionPhoto(), props = properties({});
    transport.handlers.set('getMessage', () => raw);
    transport.handlers.set('getMessageProperties', () => props);
    const target = await actions.inspect(1, outgoingId);
    service.composer.edit(target.message, target.captionSource);
    service.composer.change('未提交的改动');
    change(raw, props);
    await assert.rejects(service.composer.submit());
    assert.equal(service.composer.snapshot().text, '未提交的改动');
    service.composer.cancelEdit();
  }
  assert.equal(transport.calls('editMessageCaption').length, 0);
});

test('album members keep original caption placement, limit is 1024 code points, and unrelated receipts keep the editor open', async t => {
  const { service, actions, transport } = await fixture(t);
  const raw = captionPhoto(); raw.media_album_id = '12345678901234';
  transport.handlers.set('getMessage', () => raw);
  transport.handlers.set('getMessageProperties', () => properties({}));
  const target = await actions.inspect(1, outgoingId);
  service.composer.edit(target.message, target.captionSource);
  service.composer.positionCaption(true);
  assert.equal(service.composer.snapshot().canPositionCaption, false);
  assert.equal(service.composer.snapshot().captionAbove, false);
  service.composer.change('😀'.repeat(1025));
  await assert.rejects(service.composer.submit(), /1024/);
  assert.equal(transport.calls('editMessageCaption').length, 0);
  service.composer.change('新说明');
  transport.handlers.set('editMessageCaption', request => ({ ...raw, media_album_id: '8', content: { ...raw.content, caption: request.caption } }));
  await assert.rejects(service.composer.submit());
  assert.equal(service.composer.snapshot().editingId, outgoingId);
  assert.equal(transport.calls('editMessageCaption')[0].show_caption_above_media, false);
});

test('cancelling a caption edit while message rights load prevents dispatch', async t => {
  const { service, actions, transport } = await fixture(t);
  transport.handlers.set('getMessage', captionPhoto);
  transport.handlers.set('getMessageProperties', () => properties({}));
  const target = await actions.inspect(1, outgoingId);
  service.composer.edit(target.message, target.captionSource);
  service.composer.change('修改');
  let request;
  transport.handlers.set('getMessageProperties', value => { request = value; });
  const work = service.composer.submit();
  while (!request) await delay(1);
  service.composer.cancelEdit();
  transport.respond(request, properties({}));
  await assert.rejects(work);
  assert.equal(transport.calls('editMessageCaption').length, 0);
});

test('caption receipts accept server-detected links, retain explicit formatting, and clear via a null TDLib caption', async t => {
  const { service, actions, transport } = await fixture(t);
  const raw = captionPhoto();
  transport.handlers.set('getMessage', () => raw);
  transport.handlers.set('getMessageProperties', () => properties({}));
  const target = await actions.inspect(1, outgoingId);
  service.composer.edit(target.message, target.captionSource);
  service.composer.change('网址 https://example.org');
  service.composer.format(0, 2, 'bold');
  transport.handlers.set('editMessageCaption', request => {
    raw.content.caption = { ...request.caption, entities: [...request.caption.entities,
      { '@type': 'textEntity', offset: 3, length: 19, type: { '@type': 'textEntityTypeUrl' } }] };
    return raw;
  });
  await service.composer.submit();
  const current = await actions.inspect(1, outgoingId);
  service.composer.edit(current.message, current.captionSource);
  service.composer.change('');
  transport.handlers.set('editMessageCaption', request => {
    assert.equal(request.caption, null);
    raw.content.caption = { '@type': 'formattedText', text: '', entities: [] };
    return raw;
  });
  await service.composer.submit();
  assert.equal(transport.calls('editMessageCaption').length, 2);
  assert.equal(transport.calls('sendMessage').length, 0);
});
