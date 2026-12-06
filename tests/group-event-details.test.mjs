import test from 'node:test';
import assert from 'node:assert/strict';
import { eventFilters, normalizeEventSearch, groupEventDetails, groupEventLabel } from '../entry/src/main/ets/core/GroupEventLog.ts';
import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';

class RecordedDemo extends DemoTransport {
  requests = []; overrides = new Map();
  start(callback) { this.callback = callback; super.start(callback); }
  send(payload) {
    const request = JSON.parse(payload); this.requests.push(request);
    if (this.overrides.has(request['@type'])) {
      const override = this.overrides.get(request['@type']);
      Promise.resolve(typeof override === 'function' ? override(request) : override).then(value => this.callback(JSON.stringify({ ...value, '@extra': request['@extra'] })));
    } else super.send(payload);
  }
  calls(type) { return this.requests.filter(row => row['@type'] === type); }
}
async function fixture(t) {
  const transport = new RecordedDemo(), service = new TelegramService(new TdClient(transport, 1000), {
    apiId: 1, apiHash: '0'.repeat(32), databaseDirectory: '/synthetic/db', filesDirectory: '/synthetic/files', databaseEncryptionKey: 'A'.repeat(43) + '='
  });
  t.after(() => service.stop()); await service.start(); await service.loadChats();
  return { service, social: service.social, transport };
}
const all = () => ({ query: '', categories: [], userIds: [] });
function event(id, action = { '@type': 'chatEventTitleChanged', old_title: '原名称', new_title: '新名称' }, actor = 1000) {
  return { '@type': 'chatEvent', id, date: 1792000000, member_id: { '@type': 'messageSenderUser', user_id: actor }, action };
}

test('normal Service searches offline event details and applies category and actor filters on the server request', async t => {
  const { social, transport } = await fixture(t);
  const first = await social.groupEvents(11, '0', undefined, { query: '  论坛  ', categories: ['info'], userIds: [1000] });
  assert.equal(first.rows.length, 1);
  assert.ok(first.rows[0].details.some(line => line.includes('界面讨论') && line.includes('论坛话题')));
  assert.equal(first.rows[0].actorUserId, 1000);
  const request = transport.calls('getChatEventLog').at(-1);
  assert.equal(request.query, '论坛'); assert.equal(request.filters.info_changes, true); assert.equal(request.filters.message_edits, false);
  assert.deepEqual(request.user_ids, [1000]);
  assert.equal((await social.groupEvents(11, '0', undefined, { query: '', categories: ['messages'], userIds: [] })).rows.length, 0);
  const pending = await social.joinRequests(11); await social.reviewJoinRequest(pending, pending.rows[0], true, () => true);
  const members = await social.groupEvents(11, '0', undefined, { query: '', categories: ['members'], userIds: [pending.rows[0].userId] });
  assert.equal(members.rows.length, 1); assert.equal(members.rows[0].action, '申请获批后加入');
  assert.ok(members.rows[0].details.some(line => line.startsWith('审核者：')));
});

test('invalid filters are rejected before account lookup or event RPC and search snapshots do not alias input', async t => {
  const { social, transport } = await fixture(t);
  const before = transport.requests.length;
  for (const search of [{ ...all(), query: 'x'.repeat(129) }, { ...all(), query: 'a\nb' }, { ...all(), categories: ['unknown'] },
    { ...all(), categories: ['messages', 'messages'] }, { ...all(), userIds: [0] }, { ...all(), userIds: [NaN] }, { ...all(), userIds: [1000, 1000] }]) {
    await assert.rejects(social.groupEvents(11, '0', undefined, search), /筛选无效/);
  }
  assert.equal(transport.requests.length, before);
  const input = { query: '  论坛  ', categories: ['info'], userIds: [1000] }, output = normalizeEventSearch(input);
  input.categories.push('members'); input.userIds.push(1001);
  assert.deepEqual(output, { query: '论坛', categories: ['info'], userIds: [1000] });
  assert.equal(eventFilters(all()), null);
});

test('event details show changed administrator and member rights without inventing missing old permissions', () => {
  const details = groupEventDetails({ '@type': 'chatEventMemberPromoted', user_id: 1001,
    old_status: { '@type': 'chatMemberStatusAdministrator', custom_title: '', rights: { can_invite_users: false, can_delete_messages: true } },
    new_status: { '@type': 'chatMemberStatusAdministrator', custom_title: '维护者', rights: { can_invite_users: true, can_delete_messages: false } }
  }, (_kind, id) => `成员${id}`);
  assert.ok(details.includes('成员：成员1001'));
  assert.ok(details.includes('邀请与审核：禁止 → 允许'));
  assert.ok(details.includes('删除消息：允许 → 禁止'));
  assert.ok(details.some(line => line.includes('自定义称号') && line.includes('维护者')));
  const limits = groupEventDetails({ '@type': 'chatEventMemberRestricted', member_id: { '@type': 'messageSenderUser', user_id: 1001 },
    old_status: { '@type': 'chatMemberStatusMember' }, new_status: { '@type': 'chatMemberStatusRestricted', is_member: true, restricted_until_date: 0, permissions: { can_send_basic_messages: false } }
  }, () => '目标');
  assert.ok(limits.includes('文字消息：未提供 → 禁止'));
  assert.ok(limits.some(line => line.includes('永久')));
});

test('only bounded display fields survive log summaries; private messages and invite credentials stay absent', () => {
  const cases = [
    { '@type': 'chatEventMessageDeleted', message: { content: { text: 'PRIVATE_BODY' }, file: { path: '/PRIVATE_FILE' } } },
    { '@type': 'chatEventMessageEdited', old_message: { text: 'PRIVATE_BODY' }, new_message: { text: 'PRIVATE_BODY' } },
    { '@type': 'chatEventInviteLinkEdited', old_invite_link: { invite_link: 'https://t.me/+PRIVATE_TOKEN' }, new_invite_link: { invite_link: 'https://t.me/+PRIVATE_TOKEN' } }
  ];
  for (const action of cases) assert.doesNotMatch(JSON.stringify(groupEventDetails(action, () => '目标')), /PRIVATE_/);
  const title = groupEventDetails({ '@type': 'chatEventTitleChanged', old_title: '安全\u202e名称\u0000', new_title: 'x'.repeat(5000) }, () => '目标');
  assert.equal(title.length, 1); assert.ok(title[0].length < 600); assert.doesNotMatch(title[0], /[\u202e\u0000]/);
  assert.equal(groupEventLabel('chatEventFutureUnknown'), '其他管理操作');
  assert.deepEqual(groupEventDetails({ '@type': 'chatEventFutureUnknown', hidden: 'PRIVATE_BODY' }, () => '目标'), []);
});

test('a page keeps its exact int64 cursor and refuses paging under changed filters or a different chat', async t => {
  const { social, transport } = await fixture(t);
  const events = Array.from({ length: 20 }, (_, index) => event((9007199254741099n - BigInt(index)).toString()));
  transport.overrides.set('getChatEventLog', { '@type': 'chatEvents', events });
  const page = await social.groupEvents(11);
  assert.equal(page.next, '9007199254741080');
  const count = transport.calls('getChatEventLog').length;
  await assert.rejects(social.groupEvents(11, page.next, page.ownerId, { ...all(), query: 'changed' }, page), /来源已变化/);
  await assert.rejects(social.groupEvents(3, page.next, page.ownerId, page.search, page), /来源已变化/);
  assert.equal(transport.calls('getChatEventLog').length, count);
  transport.overrides.set('getChatEventLog', { '@type': 'chatEvents', events: [event('9007199254741079')] });
  const next = await social.groupEvents(11, page.next, page.ownerId, page.search, page);
  assert.equal(next.rows[0].id, '9007199254741079');
  assert.equal(transport.calls('getChatEventLog').at(-1).from_event_id, page.next);
});

test('a closed page, switched account, revoked administrator role or mismatched actor discards the result', async t => {
  const { social, service, transport } = await fixture(t);
  await social.groupEvents(11);
  let visible = true;
  transport.overrides.set('getChatEventLog', () => { visible = false; return { '@type': 'chatEvents', events: [event('100')] }; });
  await assert.rejects(social.groupEvents(11, '0', undefined, all(), undefined, () => visible));
  transport.overrides.set('getChatEventLog', { '@type': 'chatEvents', events: [event('100', undefined, 1001)] });
  await assert.rejects(social.groupEvents(11, '0', undefined, { ...all(), userIds: [1000] }), /操作者/);
  const base = service.store.getGroupBase(11);
  transport.overrides.set('getChatEventLog', () => {
    transport.overrides.set('getSupergroup', { ...base, status: { '@type': 'chatMemberStatusMember' } });
    return { '@type': 'chatEvents', events: [event('100')] };
  });
  await assert.rejects(social.groupEvents(11), /查看权限已变化/);
  transport.overrides.delete('getSupergroup');
  transport.overrides.set('getChatEventLog', () => {
    transport.overrides.set('getMe', { '@type': 'user', id: 2000 });
    return { '@type': 'chatEvents', events: [event('100')] };
  });
  await assert.rejects(social.groupEvents(11), /权限已变化/);
});
