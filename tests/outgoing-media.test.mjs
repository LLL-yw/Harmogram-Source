import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { validateAttachment } from '../entry/src/main/ets/core/OutgoingAttachment.ts';
import { decodeMedia, decodeFile, uploadProgress } from '../entry/src/main/ets/core/Models.ts';

const config = { apiId: 1, apiHash: '0'.repeat(32), databaseDirectory: '', filesDirectory: '', databaseEncryptionKey: 'A'.repeat(43) + '=' };
const attachment = (kind = 'photo', id = 'one') => ({ id, kind, path: `/outgoing/${id}`, fileName: kind === 'photo' ? 'test.jpg' : kind === 'video' ? 'test.mp4' : 'test.txt',
  size: 100, width: 640, height: 400, duration: 8, mimeType: kind === 'photo' ? 'image/jpeg' : kind === 'video' ? 'video/mp4; codecs=avc1' : 'text/plain' });
const rawMessage = (id = 1048576, type = 'messageText', state = null) => ({ '@type': 'message', id, chat_id: 1, date: 1, is_outgoing: true,
  sending_state: state, content: { '@type': type, text: { '@type': 'formattedText', text: 'original', entities: [] } } });
class Transport {
  callback; requests = []; handlers = new Map();
  start(callback) { this.callback = callback; }
  send(payload) { const request = JSON.parse(payload); this.requests.push(request); const response = this.handlers.get(request['@type'])?.(request); if (response) this.reply(request, response); }
  emit(update) { this.callback?.(JSON.stringify(update)); }
  reply(request, response) { this.emit({ ...response, '@extra': request['@extra'] }); }
  calls(type) { return this.requests.filter(request => request['@type'] === type); }
  async stop() { this.callback = undefined; }
}
async function fixture(t) {
  const transport = new Transport(), released = [];
  const drafts = new Map();
  transport.handlers.set('getAuthorizationState', () => ({ '@type': 'authorizationStateReady' }));
  transport.handlers.set('loadChats', () => {
    for (const id of [1, 2]) transport.emit({ '@type': 'updateNewChat', chat: { '@type': 'chat', id, title: `chat ${id}`, type: { '@type': 'chatTypePrivate', user_id: id }, draft_message: null } });
    return { '@type': 'ok' };
  });
  transport.handlers.set('getChat', request => ({ '@type': 'chat', id: request.chat_id, draft_message: drafts.get(request.chat_id) || null }));
  for (const type of ['openChat', 'closeChat']) transport.handlers.set(type, () => ({ '@type': 'ok' }));
  transport.handlers.set('setChatDraftMessage', request => { drafts.set(request.chat_id, request.draft_message); return { '@type': 'ok' }; });
  transport.handlers.set('getMe', () => ({ '@type': 'user', id: 1 }));
  transport.handlers.set('getChatHistory', () => ({ '@type': 'messages', messages: [] }));
  const service = new TelegramService(new TdClient(transport, 1000), config, new ChatStore(), { release: async file => { released.push(file.id); } });
  t.after(() => service.stop());
  await service.start(); await service.openChat(1);
  return { service, transport, released };
}
function group(service, permissions, status = { '@type': 'chatMemberStatusMember' }) {
  service.store.apply({ '@type': 'updateNewChat', chat: { '@type': 'chat', id: 1, title: 'group', type: { '@type': 'chatTypeSupergroup', supergroup_id: 99, is_channel: false }, permissions } });
  service.store.apply({ '@type': 'updateSupergroup', supergroup: { '@type': 'supergroup', id: 99, status } });
}

const voiceAttachment = () => ({...attachment('document','voice'),kind:'voice',fileName:'voice.m4a',duration:2,mimeType:'audio/mp4; codecs=mp4a.40.2',waveform:'IAIAAAA='});
test('voice permission uses can_send_voice_notes independently of text and document restrictions',async t=>{
  const {service}=await fixture(t);group(service,{can_send_basic_messages:false,can_send_documents:false,can_send_voice_notes:true});
  assert.equal(service.social.access(1).canSend,false);assert.equal(service.social.mediaAccess(1,'document').allowed,false);assert.equal(service.social.mediaAccess(1,'voice').allowed,true);
  group(service,{can_send_voice_notes:true},{'@type':'chatMemberStatusRestricted',is_member:true,permissions:{can_send_voice_notes:false}});assert.equal(service.social.mediaAccess(1,'voice').allowed,false);
});
test('voice submissions preserve captions and typed input without releasing a submitted attachment',async t=>{
  const {service,transport,released}=await fixture(t);transport.handlers.set('sendMessage',()=>rawMessage(1048576*20));
  service.composer.change('Voice caption');service.composer.attach(voiceAttachment());await service.composer.submit();const request=transport.calls('sendMessage').at(-1);
  assert.equal(request.input_message_content['@type'],'inputMessageVoiceNote');assert.equal(request.input_message_content.voice_note['@type'],'inputVoiceNote');assert.equal(request.input_message_content.voice_note.waveform,'IAIAAAA=');assert.equal(request.input_message_content.caption.text,'Voice caption');assert.equal(request.input_message_content.self_destruct_type,null);assert.equal(service.composer.snapshot().attachment,undefined);assert.deepEqual(released,[]);
});
test('retrying a voice rechecks voice-specific rights before resending',async t=>{
  const {service,transport}=await fixture(t);group(service,{can_send_basic_messages:true,can_send_documents:true,can_send_voice_notes:false});transport.handlers.set('getMessage',()=>rawMessage(1048576,'messageVoiceNote',{'@type':'messageSendingStateFailed',can_retry:true}));
  await assert.rejects(service.sender.retry(1,1048576),/附件发送/);assert.equal(transport.calls('resendMessages').length,0);
});

test('retrying a failed animation rechecks animation rights even when text and documents remain allowed',async t=>{
  const {service,transport}=await fixture(t);group(service,{can_send_basic_messages:true,can_send_documents:true,can_send_other_messages:false});transport.handlers.set('getMessage',()=>rawMessage(1048576,'messageAnimation',{'@type':'messageSendingStateFailed',can_retry:true}));
  await assert.rejects(service.sender.retry(1,1048576),/附件发送/);assert.equal(transport.calls('resendMessages').length,0);
});
test('the offline transport preserves outgoing voice type, waveform and recipient listening direction',async t=>{
  const service=new TelegramService(new TdClient(new DemoTransport({async describe(){return {size:12000,fileName:'voice.m4a'}}})),config,new ChatStore(),{async release(){},async protect(){}});t.after(()=>service.stop());await service.start();await service.openChat(2);service.composer.attach(voiceAttachment());service.composer.change('Synthetic outgoing voice');await service.composer.submit();
  const sent=service.store.listMessages(2).find(m=>m.media?.caption==='Synthetic outgoing voice');assert.ok(sent);assert.equal(sent.media.kind,'voice');assert.equal(sent.outgoing,true);assert.equal(sent.media.listened,false);assert.deepEqual(sent.media.waveform,[0,6,0,0,0,0,0,0]);assert.equal(sent.media.file.completed,true);
});

test('attachment limits reject unsafe paths, empty files, invalid photos and unverified video codecs', () => {
  for (const change of [{ path: 'https://x' }, { path: '/outgoing/../secret' }, { fileName: '../secret' }, { size: 0 }, { size: 256 * 1024 * 1024 + 1 },
    { size: 10 * 1024 * 1024 + 1 }, { width: 9000, height: 2000 }, { width: 1, height: 100 }, { mimeType: 'image/png' }]) {
    assert.throws(() => validateAttachment({ ...attachment(), ...change }));
  }
  assert.throws(() => validateAttachment({ ...attachment('video'), mimeType: 'video/mp4' }), /H.264/);
  assert.throws(() => validateAttachment({ ...attachment('video'), duration: NaN }), /H.264/);
  validateAttachment({ ...attachment('document'), size: 256 * 1024 * 1024 });
});

test('attachments are chat-scoped, isolated from editing, and removal only releases unsent files', async t => {
  const { service, released } = await fixture(t);
  service.composer.change('keep caption'); service.composer.attach(attachment());
  const snapshot = service.composer.snapshot(); snapshot.attachment.path = '/changed';
  assert.equal(service.composer.snapshot().attachment.path, '/outgoing/one');
  service.composer.edit({ id: 1, chatId: 1, date: 1, outgoing: true, state: 'sent', text: 'editing' });
  assert.equal(service.composer.snapshot().attachment, undefined);
  service.composer.cancelEdit(); assert.equal(service.composer.snapshot().attachment.id, 'one');
  await service.openChat(2); assert.equal(service.composer.snapshot().attachment, undefined);
  service.composer.attach(attachment('document', 'two'));
  await service.openChat(1); assert.equal(service.composer.snapshot().text, 'keep caption');
  service.composer.attach(attachment('photo', 'replacement'));
  assert.deepEqual(released, ['one']); service.composer.removeAttachment();
  assert.deepEqual(released, ['one', 'replacement']); assert.equal(service.composer.snapshot().text, 'keep caption');
});

test('photo, video and document submissions preserve captions and accept empty captions without clearing a newer chat', async t => {
  const { service, transport, released } = await fixture(t);
  for (const kind of ['photo', 'video', 'document']) {
    service.composer.attach(attachment(kind, kind));
    service.composer.change(kind === 'photo' ? 'caption 😀' : '');
    const sending = service.composer.submit();
    await delay(0);
    const request = transport.calls('sendMessage').at(-1);
    assert.equal(request.input_message_content['@type'], kind === 'photo' ? 'inputMessagePhoto' : kind === 'video' ? 'inputMessageVideo' : 'inputMessageDocument');
    assert.equal(request.input_message_content.caption.text, kind === 'photo' ? 'caption 😀' : '');
    assert.equal(request.input_message_content[kind][kind]['@type'], 'inputFileLocal');
    assert.equal(request.input_message_content[kind][kind].path, `/outgoing/${kind}`);
    await assert.rejects(service.sender.sendText(1, 'duplicate', [], 0, () => true), /正在提交/);
    if (kind === 'document') { await service.openChat(2); service.composer.attach(attachment('document', 'new chat')); service.composer.change('keep other chat'); }
    transport.reply(request, rawMessage(1048576 * (transport.calls('sendMessage').length + 10)));
    await sending;
  }
  assert.deepEqual(released, []);
  assert.equal(service.composer.snapshot().attachment.id, 'new chat');
  assert.equal(service.composer.snapshot().text, 'keep other chat');
});

test('media failures and invalid captions retain attachment and input without network mutations', async t => {
  const { service, transport } = await fixture(t);
  service.composer.attach(attachment()); service.composer.change('😀'.repeat(1025));
  await assert.rejects(service.composer.submit(), /1024/);
  assert.equal(transport.calls('sendMessage').length, 0);
  service.composer.change('caption');
  transport.handlers.set('sendMessage', () => ({ '@type': 'error', code: 500, message: 'offline' }));
  await assert.rejects(service.composer.submit(), /offline/);
  assert.equal(service.composer.snapshot().attachment.id, 'one'); assert.equal(service.composer.snapshot().text, 'caption');
});

test('media permissions are independent from text and cannot bypass member-specific restrictions', async t => {
  const { service, transport } = await fixture(t);
  group(service, { can_send_basic_messages: false, can_send_photos: true, can_send_videos: false, can_send_documents: true });
  assert.equal(service.social.access(1).canSend, false);
  assert.equal(service.social.mediaAccess(1, 'photo').allowed, true);
  assert.equal(service.social.mediaAccess(1, 'video').allowed, false);
  service.composer.attach(attachment('video'));
  await assert.rejects(service.composer.submit(), /附件发送/);
  group(service, { can_send_photos: true }, { '@type': 'chatMemberStatusRestricted', is_member: true, permissions: { can_send_photos: false } });
  assert.equal(service.social.mediaAccess(1, 'photo').allowed, false);
  assert.equal(transport.calls('sendMessage').length, 0);
});

test('permission revocation during reply validation blocks attachment submission and keeps the draft', async t => {
  const { service, transport } = await fixture(t);
  group(service, { can_send_basic_messages: true, can_send_photos: true });
  transport.handlers.set('getMessage', () => rawMessage());
  transport.handlers.set('getMessageProperties', () => { group(service, { can_send_photos: false }); return { '@type': 'messageProperties', can_be_replied: true }; });
  service.composer.attach(attachment()); service.composer.reply({ id: 1048576, chatId: 1, date: 1, state: 'sent', outgoing: true, text: 'original' });
  await assert.rejects(service.composer.submit(), /附件发送/);
  assert.equal(transport.calls('sendMessage').length, 0); assert.equal(service.composer.snapshot().replyId, 1048576);
});

test('switching chat during reply lookup cancels a media send before TDLib submission', async t => {
  const { service, transport } = await fixture(t);
  service.composer.attach(attachment()); service.composer.reply({ id: 1048576, chatId: 1, date: 1, state: 'sent', outgoing: true, text: 'original' });
  const sending = service.composer.submit(); const rejected = assert.rejects(sending, /会话已切换/);
  await delay(0); await service.openChat(2);
  transport.reply(transport.calls('getMessage')[0], rawMessage());
  transport.reply(transport.calls('getMessageProperties')[0], { '@type': 'messageProperties', can_be_replied: true });
  await rejected; assert.equal(transport.calls('sendMessage').length, 0);
  await service.openChat(1); assert.equal(service.composer.snapshot().attachment.id, 'one');
});

test('shutdown does not remove a file whose media send outcome is still uncertain', async t => {
  const { service, transport, released } = await fixture(t);
  service.composer.attach(attachment());
  const sending = service.composer.submit(), rejected = assert.rejects(sending);
  await delay(0); assert.equal(transport.calls('sendMessage').length, 1);
  await service.stop(); await rejected; assert.deepEqual(released, []);
});

test('document decoding and upload progress distinguish local availability from remote completion', () => {
  const raw = { '@type': 'file', id: 9, size: 100, local: { path: '/outgoing/a', is_downloading_completed: true },
    remote: { uploaded_size: 100, is_uploading_active: true, is_uploading_completed: false } };
  const decoded = decodeFile(raw); assert.equal(decoded.completed, true); assert.equal(uploadProgress(decoded), 99);
  raw.remote.is_uploading_completed = true; assert.equal(uploadProgress(decodeFile(raw)), 100);
  const doc = decodeMedia({ '@type': 'messageDocument', document: { document: raw, file_name: 'report.txt' }, caption: { text: 'caption' } });
  assert.equal(doc.kind, 'document'); assert.equal(doc.fileName, 'report.txt'); assert.equal(doc.caption, 'caption');
});

test('offline media uses local files, reports simulated upload progress and replaces pending identities once', async t => {
  const source = { download: async () => '/unused', describe: async path => ({ size: 100, fileName: path.split('/').at(-1) }) };
  const service = new TelegramService(new TdClient(new DemoTransport(source), 1000), config);
  t.after(() => service.stop()); await service.start(); await service.loadChats(); await service.openChat(1);
  const ids = [];
  for (const kind of ['photo', 'video', 'document']) {
    service.composer.attach(attachment(kind, kind)); await service.composer.submit();
    const media = service.store.listMessages(1).find(value => value.media?.kind === kind && value.outgoing);
    assert.equal(media.state, 'pending'); assert.equal(media.media.file.uploading, true); ids.push(media.id);
  }
  await delay(3100);
  const sent = service.store.listMessages(1).filter(value => value.outgoing && value.media);
  assert.equal(sent.length, 3); assert.ok(sent.every(value => value.state === 'sent' && value.media.file.uploadCompleted));
  assert.ok(sent.every(value => !ids.includes(value.id)));
});

test('deleting a pending offline upload cancels its simulation and does not retain an active orphan file', async t => {
  const source = { download: async () => '/unused', describe: async () => ({ size: 100, fileName: 'test.jpg' }) };
  const service = new TelegramService(new TdClient(new DemoTransport(source), 1000), config);
  t.after(() => service.stop()); await service.start(); await service.loadChats(); await service.openChat(1);
  service.composer.attach(attachment()); await service.composer.submit();
  const pending = service.store.listMessages(1).find(value => value.media?.kind === 'photo' && value.outgoing);
  await service.actions.remove(1, pending.id, false);
  await delay(3100);
  assert.equal(service.store.getFile(pending.media.file.id), undefined);
  assert.equal(service.store.listMessages(1).some(value => value.media?.file.id === pending.media.file.id), false);
});

test('offline photo caption edit moves formatted text above media, restores normal draft, and supports clearing and reloading', async t => {
  const service = new TelegramService(new TdClient(new DemoTransport({ async describe() { return { size: 100, fileName: 'test.jpg' }; } })), config, new ChatStore(), { async release() {}, async protect() {} });
  t.after(() => service.stop());
  await service.start(); await service.openChat(2);
  service.composer.attach(attachment());
  await service.composer.submit();
  const deadline = Date.now() + 4000;
  let message;
  do {
    message = service.store.listMessages(2).find(row => row.outgoing && row.media?.kind === 'photo' && row.state === 'sent');
    if (!message) await delay(20);
  } while (!message && Date.now() < deadline);
  assert.ok(message);
  service.composer.change('普通草稿');
  let target = await service.actions.inspect(2, message.id);
  assert.ok(target.captionSource);
  service.composer.edit(target.message, target.captionSource);
  assert.equal(service.composer.snapshot().text, '');
  service.composer.change('图片 😀');
  service.composer.format(0, 2, 'bold');
  service.composer.positionCaption(true);
  await service.composer.submit();
  assert.equal(service.composer.snapshot().text, '普通草稿');
  target = await service.actions.inspect(2, message.id);
  assert.equal(target.message.media.caption, '图片 😀');
  assert.equal(target.message.media.captionAbove, true);
  assert.equal(target.message.textEntities[0].type['@type'], 'textEntityTypeBold');
  service.composer.edit(target.message, target.captionSource);
  service.composer.change('');
  await service.composer.submit();
  await service.openChat(1); await service.openChat(2);
  const restored = service.store.listMessages(2).find(row => row.id === message.id);
  assert.equal(restored.media.caption, '');
  assert.equal(restored.media.file.id, message.media.file.id);
});
