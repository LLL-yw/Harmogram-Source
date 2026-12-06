import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { ChatStore } from '../entry/src/main/ets/core/ChatStore.ts';
import { groupAccess, MentionDraft, normalizeTelegramLink } from '../entry/src/main/ets/core/SocialModels.ts';
import { messageRenderFingerprint } from '../entry/src/main/ets/core/Models.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';

class RecordedDemo extends DemoTransport {
  requests = [];
  special = new Map();
  onEvent;
  start(callback) { this.onEvent = callback; super.start(callback); }
  send(payload) {
    const request = JSON.parse(payload); this.requests.push(request);
    const special = this.special.get(request['@type']);
    if (special) {
      const value = typeof special === 'function' ? special(request) : special;
      setTimeout(() => this.onEvent?.(JSON.stringify({ ...value, '@extra': request['@extra'] })), 5);
    } else super.send(payload);
  }
  calls(type) { return this.requests.filter(request => request['@type'] === type); }
}
async function fixture(t) {
  const transport = new RecordedDemo();
  const service = new TelegramService(new TdClient(transport, 1000), { apiId: 1, apiHash: '0'.repeat(32),
    databaseDirectory: '', filesDirectory: '', databaseEncryptionKey: 'A'.repeat(43) + '=' });
  t.after(() => service.stop());
  await service.start(); await service.loadChats(); await service.social.me();
  return { service, social: service.social, store: service.store, transport };
}
const status = type => ({ '@type': `chatMemberStatus${type}`, is_member: true });
const permissions = send => ({ '@type': 'chatPermissions', can_send_basic_messages: send, can_invite_users: false });

test('offline forum approves one request and declines another, with membership reflecting approval only', async t => {
  const { social, transport } = await fixture(t);
  const page = await social.joinRequests(11);
  assert.equal(page.total, 2);
  await social.reviewJoinRequest(page, page.rows[0], true, () => true);
  const remaining = await social.joinRequests(11);
  assert.deepEqual(remaining.rows.map(row => row.userId), [1004]);
  await social.reviewJoinRequest(remaining, remaining.rows[0], false, () => true);
  assert.equal((await social.joinRequests(11)).total, 0);
  const members = await social.members(11);
  assert.ok(members.members.some(member => member.user.id === 1003));
  assert.ok(!members.members.some(member => member.user.id === 1004));
  assert.deepEqual(transport.calls('processChatJoinRequest').map(call => [call.user_id, call.approve]), [[1003, true], [1004, false]]);
});

test('ordinary invite permission cannot read or write the administrator review queue', async t => {
  const { social, transport } = await fixture(t);
  await assert.rejects(social.joinRequests(3), /审核入群申请的权限/);
  assert.equal(transport.calls('getChatJoinRequests').length, 0);
  assert.equal(transport.calls('processChatJoinRequest').length, 0);
});

test('changed request, switched account and departed page all block pending review writes', async t => {
  const { social, transport } = await fixture(t);
  const page = await social.joinRequests(11);
  transport.special.set('getChatJoinRequests', { '@type': 'chatJoinRequests', total_count: 1, requests: [
    { '@type': 'chatJoinRequest', user_id: page.rows[0].userId, date: page.rows[0].date + 1, bio: page.rows[0].bio }
  ] });
  await assert.rejects(social.reviewJoinRequest(page, page.rows[0], true, () => true), /申请已变化/);
  const lookups = transport.calls('getChatJoinRequests').length;
  transport.special.set('getMe', { '@type': 'user', id: 2000 });
  await assert.rejects(social.reviewJoinRequest(page, page.rows[0], true, () => true), /账号已切换/);
  assert.equal(transport.calls('getChatJoinRequests').length, lookups);
  transport.special.delete('getMe'); transport.special.delete('getChatJoinRequests');
  let current = true;
  const outcome = social.reviewJoinRequest(page, page.rows[0], true, () => current);
  current = false;
  await assert.rejects(outcome, /申请已变化/);
  assert.equal(transport.calls('processChatJoinRequest').length, 0);
});

test('pagination uses the last request as a typed cursor and revalidates the same page before writing', async t => {
  const { social, transport } = await fixture(t);
  const rows = Array.from({ length: 21 }, (_, index) => ({ '@type': 'chatJoinRequest', user_id: 2000 + index, date: 1792000000 - index, bio: '' }));
  transport.special.set('getChatJoinRequests', request => ({ '@type': 'chatJoinRequests', total_count: rows.length,
    requests: request.offset_request ? rows.slice(20) : rows.slice(0, 20) }));
  transport.special.set('processChatJoinRequest', { '@type': 'ok' });
  const first = await social.joinRequests(11);
  const second = await social.joinRequests(11, first.next, first.ownerId);
  await social.reviewJoinRequest(second, second.rows[0], false, () => true);
  assert.deepEqual(transport.calls('getChatJoinRequests').slice(-2).map(request => request.offset_request), [rows[19], rows[19]]);
  assert.equal(transport.calls('processChatJoinRequest').at(-1).user_id, 2020);
});

test('offline administrator promotion, per-right edit and revocation preserve membership', async t => {
  const { social, transport } = await fixture(t);
  const member = await social.administratorEditor(11, 1002);
  await social.changeAdministrator(member, ['can_invite_users', 'can_manage_topics'], () => true);
  const administrator = await social.administratorEditor(11, 1002);
  assert.equal(administrator.administrator, true);
  assert.ok(administrator.permissions.find(item => item.key === 'can_manage_topics' && item.enabled));
  await social.changeAdministrator(administrator, ['can_delete_messages'], () => true);
  const edited = await social.administratorEditor(11, 1002);
  assert.ok(edited.permissions.find(item => item.key === 'can_invite_users' && !item.enabled));
  await social.changeAdministrator(edited, null, () => true);
  assert.equal((await social.administratorEditor(11, 1002)).administrator, false);
  assert.equal(transport.calls('setChatMemberStatus').length, 3);
  assert.ok((await social.members(11)).members.some(item => item.user.id === 1002));
});

test('basic group owner grants the complete applicable administrator role and can revoke it', async t => {
  const { social, transport } = await fixture(t);
  const editor = await social.administratorEditor(2, 1002);
  assert.equal(editor.basicGroup, true);
  await social.changeAdministrator(editor, [], () => true);
  const admin = await social.administratorEditor(2, 1002);
  assert.equal(admin.administrator, true);
  const rights = transport.calls('setChatMemberStatus').at(-1).status.rights;
  assert.equal(rights.can_delete_messages, true);
  assert.equal(rights.can_pin_messages, true);
  assert.equal(rights.can_promote_members, false);
  assert.equal(rights.is_anonymous, false);
  await social.changeAdministrator(admin, null, () => true);
  assert.equal((await social.administratorEditor(2, 1002)).administrator, false);
});

test('delegated administrator can grant only shared rights and stale operator rights prevent submission', async t => {
  const { social, transport } = await fixture(t);
  let canPromote = true;
  transport.special.set('getSupergroup', { '@type': 'supergroup', id: 110, is_forum: true,
    status: { '@type': 'chatMemberStatusAdministrator', rights: { '@type': 'chatAdministratorRights', can_promote_members: true, can_invite_users: true } } });
  const editor = await social.administratorEditor(11, 1002);
  await assert.rejects(social.changeAdministrator(editor, ['can_delete_messages'], () => true), /无法授予/);
  transport.special.set('getSupergroup', () => ({ '@type': 'supergroup', id: 110, is_forum: true,
    status: { '@type': 'chatMemberStatusAdministrator', rights: { '@type': 'chatAdministratorRights', can_promote_members: canPromote } } }));
  canPromote = false;
  await assert.rejects(social.changeAdministrator(editor, ['can_invite_users'], () => true), /没有管理管理员的权限/);
  assert.equal(transport.calls('setChatMemberStatus').length, 0);
});

test('administrator editor rejects non-editable administrators and self before any status request', async t => {
  const { social, transport } = await fixture(t);
  await assert.rejects(social.administratorEditor(11, 1000), /身份已变化/);
  assert.equal(transport.calls('getChatMember').length, 0);
  transport.special.set('getChatMember', { '@type': 'chatMember', member_id: { '@type': 'messageSenderUser', user_id: 1002 },
    status: { '@type': 'chatMemberStatusAdministrator', can_be_edited: false } });
  await assert.rejects(social.administratorEditor(11, 1002), /无法编辑/);
  assert.equal(transport.calls('setChatMemberStatus').length, 0);
});

test('management history records offline moderation and keeps exact event IDs and private payloads out of summaries', async t => {
  const { social, transport } = await fixture(t);
  const page = await social.joinRequests(11);
  await social.reviewJoinRequest(page, page.rows[0], true, () => true);
  const log = await social.groupEvents(11);
  assert.deepEqual(log.rows.map(row => row.action), ['申请获批后加入', '修改名称']);
  assert.equal(log.rows[0].id, '9007199254741002');
  const events = Array.from({ length: 20 }, (_, index) => ({ '@type': 'chatEvent', id: (9007199254741050n - BigInt(index)).toString(), date: 1792000000,
    member_id: { '@type': 'messageSenderUser', user_id: 1000 }, action: { '@type': 'chatEventMessageDeleted', message: { text: 'PRIVATE_DELETED_BODY' } } }));
  transport.special.set('getChatEventLog', () => ({ '@type': 'chatEvents', events }));
  const first = await social.groupEvents(11);
  assert.equal(first.next, events.at(-1).id);
  assert.doesNotMatch(JSON.stringify(first), /PRIVATE_DELETED_BODY/);
  await assert.rejects(social.groupEvents(11, first.next, first.ownerId), /分页结果/);
  assert.equal(transport.calls('getChatEventLog').at(-1).from_event_id, first.next);
  await assert.rejects(social.groupEvents(3), /查看管理日志的权限/);
  assert.equal(transport.calls('getChatEventLog').length, 3);
});

test('offline channel creation can set and remove a public username and link and unlink a discussion group', async t => {
  const { social, transport } = await fixture(t);
  const chat = await social.createChannel(' 频道样例 ', '简介', () => true);
  assert.equal(chat.kind, 'channel');
  assert.equal(chat.title, '频道样例');
  let settings = await social.channelSettings(chat.id);
  settings = await social.changeChannelUsername(settings, '@channel_demo', () => true);
  assert.equal(settings.username, 'channel_demo');
  assert.deepEqual((await social.discussionCandidates(settings)).map(candidate => candidate.id), [11]);
  settings = await social.changeChannelDiscussion(settings, 11, () => true);
  assert.equal(settings.linkedChatId, 11);
  settings = await social.changeChannelDiscussion(settings, 0, () => true);
  assert.equal(settings.linkedChatId, 0);
  settings = await social.changeChannelUsername(settings, '', () => true);
  assert.equal(settings.username, '');
  assert.deepEqual(transport.calls('setChatDiscussionGroup').map(call => call.discussion_chat_id), [11, 0]);
  assert.equal(transport.calls('createNewSupergroupChat').length, 1);
});

test('channel setters refuse stale settings, occupied usernames and non-candidate discussion groups', async t => {
  const { social, transport } = await fixture(t);
  const chat = await social.createChannel('验证频道', '', () => true);
  const before = await social.channelSettings(chat.id);
  transport.special.set('checkChatUsername', { '@type': 'checkChatUsernameResultUsernameOccupied' });
  await assert.rejects(social.changeChannelUsername(before, 'occupied', () => true), /未允许/);
  assert.equal(transport.calls('setSupergroupUsername').length, 0);
  await assert.rejects(social.changeChannelDiscussion(before, 2, () => true), /未允许/);
  assert.equal(transport.calls('setChatDiscussionGroup').length, 0);
  transport.special.delete('checkChatUsername');
  await social.changeChannelUsername(before, 'available', () => true);
  await assert.rejects(social.changeChannelDiscussion(before, 11, () => true), /设置已变化/);
  assert.equal(transport.calls('setChatDiscussionGroup').length, 0);
});

test('group rights distinguish unknown, member, restricted, administrator, creator and channel', () => {
  assert.equal(groupAccess('group', permissions(true), null).canSend, false);
  assert.equal(groupAccess('group', permissions(true), status('Member')).canSend, true);
  assert.equal(groupAccess('group', permissions(false), status('Member')).canSend, false);
  assert.equal(groupAccess('group', permissions(true), { ...status('Restricted'), permissions: permissions(false) }).canSend, false);
  assert.equal(groupAccess('group', permissions(true), status('Banned')).canSend, false);
  assert.equal(groupAccess('group', permissions(true), status('Left')).canSend, false);
  assert.equal(groupAccess('group', permissions(false), status('Creator')).canSend, true);
  assert.equal(groupAccess('group', permissions(true), { ...status('Creator'), is_member: false }).canSend, false);
  const admin = { ...status('Administrator'), rights: { '@type': 'chatAdministratorRights', can_restrict_members: true, can_change_info: false } };
  assert.equal(groupAccess('group', permissions(false), admin).canSend, true);
  assert.equal(groupAccess('group', permissions(false), admin).canRestrict, true);
  assert.equal(groupAccess('group', permissions(false), admin).canEdit, false);
  assert.equal(groupAccess('channel', permissions(true), status('Member')).canSend, false);
  assert.equal(groupAccess('channel', permissions(true), admin).canSend, false);
});

test('late group, permissions and user snapshots cannot roll back live revocation or identity', (t) => {
  const store = new ChatStore(); t.after(() => store.clear());
  const chat = { '@type': 'chat', id: 2, type: { '@type': 'chatTypeBasicGroup', basic_group_id: 20 }, title: 'group', permissions: permissions(true) };
  store.mergeChat(chat);
  const revision = store.currentRevision();
  store.apply({ '@type': 'updateBasicGroup', basic_group: { '@type': 'basicGroup', id: 20, status: status('Member') } });
  store.apply({ '@type': 'updateChatPermissions', chat_id: 2, permissions: permissions(false) });
  store.apply({ '@type': 'updateUser', user: { '@type': 'user', id: 7, first_name: '新名称' } });
  store.applySocialSnapshot({ '@type': 'updateBasicGroup', basic_group: { '@type': 'basicGroup', id: 20, status: status('Creator') } }, revision);
  store.applySocialSnapshot({ '@type': 'updateNewChat', chat }, revision);
  store.applySocialSnapshot({ '@type': 'updateUser', user: { '@type': 'user', id: 7, first_name: '旧名称' } }, revision);
  assert.equal(store.getGroup(2).status['@type'], 'chatMemberStatusMember');
  assert.equal(store.getChat(2).permissions.can_send_basic_messages, false);
  assert.equal(store.getUser(7).name, '新名称');
  const copy = store.getGroup(2); copy.status['@type'] = 'chatMemberStatusCreator';
  const chatCopy = store.listChats();
  assert.equal(store.getGroup(2).status['@type'], 'chatMemberStatusMember');
  assert.deepEqual(chatCopy, []);
});

test('sender identities arrive after history and cause a new render fingerprint without changing IDs', (t) => {
  const store = new ChatStore(); t.after(() => store.clear()); store.touchWindow(2);
  store.mergeHistory(2, [{ '@type': 'message', id: 1048576, chat_id: 2, sender_id: { '@type': 'messageSenderUser', user_id: 7 },
    content: { '@type': 'messageText', text: { '@type': 'formattedText', text: 'hi' } } }], 0);
  const before = store.listMessages(2)[0];
  store.apply({ '@type': 'updateUser', user: { '@type': 'user', id: 7, first_name: 'Alice',
    usernames: { '@type': 'usernames', active_usernames: ['alice'] } } });
  const after = store.listMessages(2)[0];
  assert.equal(after.senderName, 'Alice'); assert.equal(after.senderUsername, 'alice'); assert.equal(before.id, after.id);
  assert.notEqual(messageRenderFingerprint(before), messageRenderFingerprint(after));
});

test('mention ranges use UTF-16, shift on edits before them, and disappear if their text is edited', () => {
  const draft = new MentionDraft(); draft.edit('🙂 你好 ');
  draft.add({ id: 7, username: '', name: '小雨' });
  assert.deepEqual(draft.ranges, [{ userId: 7, offset: 6, length: 3 }]);
  draft.edit(`前缀 ${draft.text}`); assert.equal(draft.ranges[0].offset, 9);
  draft.edit(draft.text.replace('小雨', '小')); assert.deepEqual(draft.ranges, []);
  draft.clear(); assert.equal(draft.text, '');
});

test('scanner accepts official Telegram hosts and rejects spoofing, userinfo, scripts and control characters', () => {
  for (const link of ['https://t.me/alice', 'http://telegram.me/alice', 't.me/contact/token', 'tg://resolve?domain=alice', 'tg:contact?token=abc']) {
    assert.ok(normalizeTelegramLink(link));
  }
  for (const link of ['https://t.me.evil.test/alice', 'https://t.me@evil.test/alice', 'javascript:alert(1)', 'file:///a',
    'https://evil.test/t.me/alice', 'https://t.me/alice\nother', 'https://t.me:443/alice', 'https://t.me\\@evil.test/a']) {
    assert.throws(() => normalizeTelegramLink(link));
  }
});

test('contact QR resolution opens a preview; only explicit add sends addContact without sharing phone', async (t) => {
  const { social, transport } = await fixture(t);
  const preview = await social.resolve('https://t.me/contact/demo-alice');
  assert.equal(preview.kind, 'user'); assert.equal(preview.user.id, 1001); assert.equal(preview.user.isContact, false);
  assert.equal(transport.calls('addContact').length, 0);
  assert.equal(transport.calls('joinChatByInviteLink').length, 0);
  const added = await social.addContact(preview.user.id, '小雨', '林');
  assert.equal(added.isContact, true);
  const request = transport.calls('addContact')[0];
  assert.equal(request.user_id, 1001); assert.equal(request.share_phone_number, false); assert.equal(request.contact.phone_number, '');
  assert.equal(request.contact.first_name, '小雨');
});

test('public username and phone links resolve to a user, while login and expired contact codes never add contacts', async (t) => {
  const { social, transport } = await fixture(t);
  assert.equal((await social.resolve('https://t.me/alice_demo')).user.id, 1001);
  assert.equal((await social.resolve('https://t.me/+8613800000000')).user.id, 1001);
  await assert.rejects(social.resolve('tg://login?token=abc'), /登录/);
  await assert.rejects(social.resolve('https://t.me/contact/expired'), /过期/);
  assert.equal(transport.calls('addContact').length, 0);
  assert.equal(transport.calls('confirmQrCodeAuthentication').length, 0);
});

test('invite QR resolves details without joining; confirmation opens the returned group', async (t) => {
  const { social, transport } = await fixture(t);
  const preview = await social.resolve('https://t.me/+harmogram-demo');
  assert.equal(preview.kind, 'invite'); assert.equal(preview.count, 3);
  assert.equal(transport.calls('joinChatByInviteLink').length, 0);
  const result = await social.join(preview); assert.equal(result.chat.id, 2);
  assert.equal(transport.calls('joinChatByInviteLink').length, 1);
});

test('readonly channel and revoked group rights prevent sendMessage from leaving the client', async (t) => {
  const { service, social, store, transport } = await fixture(t);
  await service.openChat(5); await social.group(5);
  await assert.rejects(service.sendText('blocked'), /仅管理员/);
  assert.equal(transport.calls('sendMessage').length, 0);
  await service.openChat(2); await social.group(2);
  store.apply({ '@type': 'updateBasicGroup', basic_group: { '@type': 'basicGroup', id: 20, status: status('Member') } });
  store.apply({ '@type': 'updateChatPermissions', chat_id: 2, permissions: permissions(false) });
  await assert.rejects(service.sendText('blocked'), /限制/);
  assert.equal(transport.calls('sendMessage').length, 0);
});

test('group sends retain named mention entities and reject overlaps or out-of-bounds ranges', async (t) => {
  const { service, social, transport, store } = await fixture(t);
  await service.openChat(2); await social.group(2);
  await service.sendText('🙂 @小雨', [{ userId: 1001, offset: 3, length: 3 }]);
  const formatted = transport.calls('sendMessage')[0].input_message_content.text;
  assert.equal(formatted.entities[0].offset, 3); assert.equal(formatted.entities[0].type.user_id, 1001);
  assert.equal(store.listMessages(2).at(-1).text, '🙂 @小雨');
  await assert.rejects(service.sendText('x', [{ userId: 7, offset: 2, length: 2 }]), /位置/);
  await assert.rejects(service.sendText('abcdef', [{ userId: 7, offset: 1, length: 3 }, { userId: 8, offset: 2, length: 2 }]), /位置/);
  assert.equal(transport.calls('sendMessage').length, 1);
});

test('members show sender names, pagination and self protection; non-admins cannot mutate group info', async (t) => {
  const { social, transport } = await fixture(t);
  const members = await social.members(2);
  assert.equal(members.total, 3); assert.equal(members.members.find(member => member.user.id === 1000).removable, false);
  assert.equal(members.members.find(member => member.user.id === 1001).user.username, 'alice_demo');
  assert.equal((await social.members(2, 0, 'alice')).members.length, 1);
  await assert.rejects(social.editGroup(3, 'wrong', ''), /权限/);
  await assert.rejects(social.setTextPermission(3, false), /权限/);
  assert.equal(transport.calls('setChatTitle').length, 0); assert.equal(transport.calls('setChatPermissions').length, 0);
});

test('admin edits and permission changes preserve unrelated flags; self and owner removal is blocked', async (t) => {
  const { social, transport } = await fixture(t);
  await social.editGroup(2, '新的演示群', '新的群简介');
  const profile = await social.group(2); assert.equal(profile.title, '新的演示群'); assert.equal(profile.description, '新的群简介');
  await social.setTextPermission(2, false);
  const permissions = transport.calls('setChatPermissions')[0].permissions;
  assert.equal(permissions.can_send_basic_messages, false); assert.equal(permissions.can_send_photos, true); assert.equal(permissions.can_invite_users, true);
  await assert.rejects(social.removeMember(2, 1000), /权限/);
  await social.removeMember(2, 1001); assert.equal((await social.members(2)).total, 2);
});

test('creating a group and inviting contacts retain partial privacy failure notices', async (t) => {
  const { social, transport } = await fixture(t);
  const result = await social.createGroup('新群', [1002, 1003, 1002]);
  assert.equal(result.chat.title, '新群'); assert.match(result.notice, /1 位联系人/);
  assert.equal((await social.members(result.chat.id)).total, 2);
  assert.match(await social.inviteMembers(2, [1003]), /1 位联系人/);
  assert.equal(transport.calls('addChatMembers').length, 0);
  assert.equal(transport.calls('addChatMember')[0].forward_limit, 0);
  assert.equal((await social.contacts()).users.some(user => user.id === 1000), false);
});

test('join requests remain pending and never pretend the group was joined', async (t) => {
  const { social, transport } = await fixture(t);
  const preview = await social.resolve('https://t.me/+harmogram-demo');
  transport.special.set('joinChatByInviteLink', { '@type': 'chatJoinResultRequestSent' });
  const before = transport.calls('getChat').length;
  const result = await social.join(preview);
  assert.equal(result.chat, undefined); assert.match(result.notice, /等待管理员/);
  assert.equal(transport.calls('getChat').length, before);
});

test('hidden members and non-admin invite link creation remain unavailable', async (t) => {
  const { social, transport } = await fixture(t);
  transport.special.set('getSupergroupFullInfo', { '@type': 'supergroupFullInfo', can_get_members: false, member_count: 3 });
  await assert.rejects(social.members(3), /未开放/);
  await assert.rejects(social.inviteLink(3), /管理员/);
  assert.equal(transport.calls('getSupergroupMembers').length, 0);
  assert.equal(transport.calls('createChatInviteLink').length, 0);
});

test('basic and supergroup full info with the same numeric peer ID never cross-contaminate', (t) => {
  const store = new ChatStore(); t.after(() => store.clear());
  store.mergeChat({ '@type': 'chat', id: 2, type: { '@type': 'chatTypeBasicGroup', basic_group_id: 20 } });
  store.mergeChat({ '@type': 'chat', id: 3, type: { '@type': 'chatTypeSupergroup', supergroup_id: 20 } });
  store.apply({ '@type': 'updateBasicGroupFullInfo', basic_group_id: 20, basic_group_full_info: { '@type': 'basicGroupFullInfo', description: 'basic' } });
  store.apply({ '@type': 'updateSupergroupFullInfo', supergroup_id: 20, supergroup_full_info: { '@type': 'supergroupFullInfo', description: 'super' } });
  assert.equal(store.getGroup(2).description, 'basic'); assert.equal(store.getGroup(3).description, 'super');
});

test('group creation permits an empty initial contact selection', async (t) => {
  const { social } = await fixture(t);
  const result = await social.createGroup('稍后邀请', []);
  assert.equal((await social.members(result.chat.id)).total, 1);
});

test('negative anonymous sender chat IDs hydrate the channel identity without becoming a user', async (t) => {
  const { service, social, store, transport } = await fixture(t);
  await service.openChat(2);
  await social.hydrateMessages(store.listMessages(2));
  const anonymous = store.listMessages(2).find(message => message.senderKind === 'chat');
  assert.equal(anonymous.senderId, -99); assert.equal(anonymous.senderName, '频道管理员 · 演示');
  assert.ok(transport.calls('getChat').some(request => request.chat_id === -99));
  assert.equal(transport.calls('getUser').some(request => request.user_id === -99), false);
  assert.equal(store.listChats().some(chat => chat.id === -99), false);
});

test('administrators cannot be removed via the member removal action', async (t) => {
  const { social, transport } = await fixture(t);
  transport.special.set('getChatMember', { '@type': 'chatMember', member_id: { '@type': 'messageSenderUser', user_id: 1002 },
    status: { '@type': 'chatMemberStatusAdministrator', rights: {} } });
  await assert.rejects(social.removeMember(2, 1002), /管理员/);
  assert.equal(transport.calls('setChatMemberStatus').length, 0);
});

test('stop invalidates a late social response without restoring any cached profile', async (t) => {
  const { social, store } = await fixture(t);
  const lookup = social.user(1001, true);
  social.stop();
  await assert.rejects(lookup, /关闭/);
  store.clear(); await delay(20); assert.equal(store.getUser(1001), undefined);
});
