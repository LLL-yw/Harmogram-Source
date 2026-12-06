import { asObject } from './Models';
import type { TdObject } from './Models';
import { displayUserText } from './UserIdentity';

export interface EventSearch { query: string; categories: string[]; userIds: number[]; }
export interface EventCategory { key: string; label: string; }
const categories: EventCategory[] = [
  { key: 'messages', label: '消息' }, { key: 'members', label: '成员与权限' }, { key: 'info', label: '资料' },
  { key: 'settings', label: '设置' }, { key: 'links', label: '邀请链接' }, { key: 'calls', label: '群通话' }, { key: 'topics', label: '话题' }
];
export function eventCategories(): EventCategory[] { return categories.map(row => ({ ...row })); }
export function normalizeEventSearch(value: EventSearch): EventSearch {
  if (!value || typeof value.query !== 'string' || value.query.length > 128 || /[\u0000-\u001f\u007f]/.test(value.query) ||
    !Array.isArray(value.categories) || value.categories.length > categories.length || new Set(value.categories).size !== value.categories.length ||
    value.categories.some(key => !categories.some(row => row.key === key)) || !Array.isArray(value.userIds) || value.userIds.length > 100 ||
    value.userIds.some(id => !Number.isSafeInteger(id) || id <= 0) || new Set(value.userIds).size !== value.userIds.length) throw new Error('管理日志筛选无效');
  return { query: value.query.trim(), categories: value.categories.slice().sort(), userIds: value.userIds.slice().sort((a, b) => a - b) };
}
export function eventFilters(search: EventSearch): TdObject | null {
  const keys = normalizeEventSearch(search).categories;
  if (!keys.length) return null;
  return { '@type': 'chatEventLogFilters', message_edits: keys.includes('messages'), message_deletions: keys.includes('messages'), message_pins: keys.includes('messages'),
    member_joins: keys.includes('members'), member_leaves: keys.includes('members'), member_invites: keys.includes('members'), member_promotions: keys.includes('members'),
    member_restrictions: keys.includes('members'), member_tag_changes: keys.includes('members'), subscription_extensions: keys.includes('members'),
    info_changes: keys.includes('info'), setting_changes: keys.includes('settings'), invite_link_changes: keys.includes('links'), video_chat_changes: keys.includes('calls'), forum_changes: keys.includes('topics') };
}
export function groupEventCategory(type: string): string {
  if (/^chatEvent(MessageEdited|MessageDeleted|MessagePinned|MessageUnpinned|PollStopped)$/.test(type)) return 'messages';
  if (/^chatEventMember(Joined|JoinedByInviteLink|JoinedByRequest|Invited|Left|Promoted|Restricted|TagChanged|SubscriptionExtended)$/.test(type)) return 'members';
  if (/^chatEvent(DescriptionChanged|TitleChanged|PhotoChanged|UsernameChanged|ActiveUsernamesChanged|LocationChanged|AccentColorChanged|ProfileAccentColorChanged|EmojiStatusChanged|BackgroundChanged)$/.test(type)) return 'info';
  if (/^chatEvent(InviteLinkEdited|InviteLinkRevoked|InviteLinkDeleted)$/.test(type)) return 'links';
  if (/^chatEventVideoChat/.test(type)) return 'calls';
  if (/^chatEvent(ForumTopic|IsForumToggled)/.test(type)) return 'topics';
  if (/^chatEvent(AvailableReactionsChanged|LinkedChatChanged|MessageAutoDeleteTimeChanged|PermissionsChanged|SlowModeDelayChanged|StickerSetChanged|CustomEmojiStickerSetChanged|HasProtectedContentToggled|InvitesToggled|IsAllHistoryAvailableToggled|HasAggressiveAntiSpamEnabledToggled|SignMessagesToggled|ShowMessageSenderToggled|AutomaticTranslationToggled)$/.test(type)) return 'settings';
  return 'other';
}

export function groupEventLabel(type: string): string {
  switch (type) {
    case 'chatEventMemberJoined': return '加入会话';
    case 'chatEventMemberJoinedByInviteLink': return '通过邀请加入';
    case 'chatEventMemberJoinedByRequest': return '申请获批后加入';
    case 'chatEventMemberLeft': return '退出会话';
    case 'chatEventMemberInvited': return '邀请成员';
    case 'chatEventMemberPromoted': return '变更管理员权限';
    case 'chatEventMemberRestricted': return '变更成员限制';
    case 'chatEventMemberTagChanged': return '修改成员标签';
    case 'chatEventMessageEdited': return '编辑消息';
    case 'chatEventMessageDeleted': return '删除消息';
    case 'chatEventMessagePinned': return '置顶消息';
    case 'chatEventMessageUnpinned': return '取消消息置顶';
    case 'chatEventPollStopped': return '结束投票';
    case 'chatEventPermissionsChanged': return '修改会话权限';
    case 'chatEventTitleChanged': return '修改名称';
    case 'chatEventDescriptionChanged': return '修改简介';
    case 'chatEventPhotoChanged': return '修改头像';
    case 'chatEventUsernameChanged':
    case 'chatEventActiveUsernamesChanged': return '修改公开用户名';
    case 'chatEventInviteLinkEdited': return '修改邀请链接';
    case 'chatEventInviteLinkRevoked': return '撤销邀请链接';
    case 'chatEventInviteLinkDeleted': return '删除邀请链接';
    case 'chatEventForumTopicCreated': return '创建话题';
    case 'chatEventForumTopicEdited': return '编辑话题';
    case 'chatEventForumTopicDeleted': return '删除话题';
    case 'chatEventForumTopicToggleIsClosed': return '变更话题关闭状态';
    case 'chatEventForumTopicToggleIsHidden': return '变更话题隐藏状态';
    case 'chatEventForumTopicPinned': return '变更话题置顶';
    case 'chatEventLinkedChatChanged': return '变更关联讨论组';
    case 'chatEventMessageAutoDeleteTimeChanged': return '修改自动删除时间';
    case 'chatEventHasProtectedContentToggled': return '变更内容保护';
    case 'chatEventSlowModeDelayChanged': return '修改慢速模式';
    case 'chatEventMemberSubscriptionExtended': return '延长成员订阅';
    case 'chatEventIsAllHistoryAvailableToggled': return '变更历史可见性';
    case 'chatEventInvitesToggled': return '变更成员邀请权限';
    case 'chatEventHasAggressiveAntiSpamEnabledToggled': return '变更增强反垃圾';
    case 'chatEventSignMessagesToggled': return '变更频道签名';
    case 'chatEventShowMessageSenderToggled': return '变更发件人显示';
    case 'chatEventAutomaticTranslationToggled': return '变更自动翻译';
    case 'chatEventAvailableReactionsChanged': return '修改可用回应';
    case 'chatEventStickerSetChanged': return '更换群贴纸包';
    case 'chatEventCustomEmojiStickerSetChanged': return '更换群表情包';
    case 'chatEventLocationChanged': return '修改群位置';
    case 'chatEventBackgroundChanged': return '修改背景';
    case 'chatEventEmojiStatusChanged': return '修改表情状态';
    case 'chatEventAccentColorChanged': return '修改强调色';
    case 'chatEventProfileAccentColorChanged': return '修改资料颜色';
    case 'chatEventIsForumToggled': return '变更论坛模式';
    case 'chatEventVideoChatCreated': return '开始群通话';
    case 'chatEventVideoChatEnded': return '结束群通话';
    case 'chatEventVideoChatMuteNewParticipantsToggled': return '变更新成员通话静音';
    case 'chatEventVideoChatParticipantIsMutedToggled': return '变更通话成员静音';
    case 'chatEventVideoChatParticipantVolumeLevelChanged': return '变更通话成员音量';
    default: return '其他管理操作';
  }
}

const adminRights: string[][] = [ ['can_manage_chat', '查看管理日志'], ['can_change_info', '修改资料'], ['can_delete_messages', '删除消息'],
  ['can_invite_users', '邀请与审核'], ['can_restrict_members', '限制成员'], ['can_promote_members', '任免管理员'], ['can_manage_video_chats', '管理群通话'],
  ['can_post_stories', '发布故事'], ['can_edit_stories', '编辑故事'], ['can_delete_stories', '删除故事'], ['can_send_welcome_messages', '欢迎消息'],
  ['can_pin_messages', '置顶消息'], ['can_manage_tags', '成员标签'], ['is_anonymous', '匿名管理'], ['can_post_messages', '频道发文'],
  ['can_edit_messages', '编辑频道消息'], ['can_manage_direct_messages', '频道私信'], ['can_manage_topics', '管理话题'] ];
const memberRights: string[][] = [['can_send_basic_messages', '文字消息'], ['can_send_audios', '音乐'], ['can_send_documents', '文件'], ['can_send_photos', '图片'],
  ['can_send_videos', '视频'], ['can_send_video_notes', '圆形视频'], ['can_send_voice_notes', '语音'], ['can_send_polls', '投票'], ['can_send_other_messages', '贴纸与动图'],
  ['can_add_link_previews', '链接预览'], ['can_change_info', '修改资料'], ['can_invite_users', '邀请成员'], ['can_pin_messages', '置顶消息'], ['can_create_topics', '创建话题'],
  ['can_edit_tag', '修改成员标签'], ['can_react_to_messages', '消息回应']];
const empty = '（空）';
function text(value: unknown): string { return typeof value === 'string' ? displayUserText(value, 512) || empty : '未提供'; }
function bool(value: unknown): string { return value === true ? '允许' : value === false ? '禁止' : '未提供'; }
function number(value: unknown): string { return typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : '未提供'; }
function until(value: unknown): string { return value === 0 ? '永久' : typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 2147483647 ? new Date(value * 1000).toLocaleString() : '未提供'; }
function status(value: TdObject): string {
  switch (value['@type']) {
    case 'chatMemberStatusCreator': return '所有者'; case 'chatMemberStatusAdministrator': return '管理员'; case 'chatMemberStatusMember': return '成员';
    case 'chatMemberStatusRestricted': return value.is_member === true ? '受限成员' : '受限，未加入'; case 'chatMemberStatusLeft': return '已退出'; case 'chatMemberStatusBanned': return '已移出';
    default: return '身份未提供';
  }
}
// Retain bounded display fields only. Never keep message bodies, invite tokens, file paths or precise location payloads in the log summary.
export function groupEventDetails(action: TdObject, name: (kind: string, id: number) => string): string[] {
  const type = action['@type'], result: string[] = [];
  const pair = (label: string, before: string, after: string): void => { if (before !== after) result.push(`${label}：${before} → ${after}`); };
  const target = (value: unknown, kind: string = 'user'): string => typeof value === 'number' && Number.isSafeInteger(value) && value !== 0 ? text(name(kind, value)) : '身份未提供';
  if (typeof action.user_id === 'number') result.push(`成员：${target(action.user_id)}`);
  if (action.member_id) { const member = asObject(action.member_id); result.push(`成员：${member['@type'] === 'messageSenderUser' ? target(member.user_id) : target(member.chat_id, 'chat')}`); }
  if (type === 'chatEventTitleChanged') pair('名称', text(action.old_title), text(action.new_title));
  if (type === 'chatEventDescriptionChanged') pair('简介', text(action.old_description), text(action.new_description));
  if (type === 'chatEventUsernameChanged') pair('用户名', text(action.old_username), text(action.new_username));
  if (type === 'chatEventMemberTagChanged') pair('标签', text(action.old_tag), text(action.new_tag));
  if (type === 'chatEventActiveUsernamesChanged') {
    const names = (value: unknown): string => Array.isArray(value) ? value.slice(0, 10).map(item => text(item)).join('、') || empty : '未提供';
    pair('公开用户名', names(action.old_usernames), names(action.new_usernames));
  }
  if (type === 'chatEventMemberPromoted' || type === 'chatEventMemberRestricted' || type === 'chatEventMemberSubscriptionExtended') {
    const old = asObject(action.old_status), next = asObject(action.new_status);
    pair('身份', status(old), status(next));
    pair('自定义称号', text(old.custom_title), text(next.custom_title));
    const permissions = type === 'chatEventMemberPromoted' ? adminRights : memberRights;
    const before = asObject(type === 'chatEventMemberPromoted' ? old.rights : old.permissions), after = asObject(type === 'chatEventMemberPromoted' ? next.rights : next.permissions);
    for (const entry of permissions) if (typeof before[entry[0]] === 'boolean' || typeof after[entry[0]] === 'boolean') pair(entry[1], bool(before[entry[0]]), bool(after[entry[0]]));
    for (const field of ['restricted_until_date', 'banned_until_date', 'member_until_date']) {
      if (typeof old[field] === 'number' || typeof next[field] === 'number') pair('期限', until(old[field]), until(next[field]));
    }
  }
  if (type === 'chatEventPermissionsChanged') for (const entry of memberRights) pair(entry[1], bool(asObject(action.old_permissions)[entry[0]]), bool(asObject(action.new_permissions)[entry[0]]));
  if (type === 'chatEventLinkedChatChanged') pair('关联会话', action.old_linked_chat_id === 0 ? '未关联' : target(action.old_linked_chat_id, 'chat'), action.new_linked_chat_id === 0 ? '未关联' : target(action.new_linked_chat_id, 'chat'));
  if (type === 'chatEventMessageAutoDeleteTimeChanged') pair('自动删除（秒，0 为关闭）', number(action.old_message_auto_delete_time), number(action.new_message_auto_delete_time));
  if (type === 'chatEventSlowModeDelayChanged') pair('慢速间隔（秒）', number(action.old_slow_mode_delay), number(action.new_slow_mode_delay));
  const toggles: string[][] = [['chatEventHasProtectedContentToggled', 'has_protected_content'], ['chatEventInvitesToggled', 'can_invite_users'],
    ['chatEventIsAllHistoryAvailableToggled', 'is_all_history_available'], ['chatEventHasAggressiveAntiSpamEnabledToggled', 'has_aggressive_anti_spam_enabled'],
    ['chatEventSignMessagesToggled', 'sign_messages'], ['chatEventShowMessageSenderToggled', 'show_message_sender'], ['chatEventAutomaticTranslationToggled', 'has_automatic_translation'],
    ['chatEventIsForumToggled', 'is_forum'], ['chatEventVideoChatMuteNewParticipantsToggled', 'mute_new_participants'], ['chatEventVideoChatParticipantIsMutedToggled', 'is_muted']];
  for (const entry of toggles) if (type === entry[0]) result.push(action[entry[1]] === true ? '现为开启' : action[entry[1]] === false ? '现为关闭' : '新状态未提供');
  if (type === 'chatEventPhotoChanged') result.push('头像已变更，可返回资料页查看当前头像');
  if (type === 'chatEventMemberJoinedByRequest') result.push(`审核者：${target(action.approver_user_id)}`);
  if (groupEventCategory(type) === 'messages') result.push('此处不保留消息正文；可在会话中查看仍存在的原消息');
  if (groupEventCategory(type) === 'links') result.push('邀请凭据不在日志页展示，可在邀请管理中核对');
  if (groupEventCategory(type) === 'topics') {
    const before = asObject(action.old_topic_info), after = asObject(action.new_topic_info), topic = asObject(action.topic_info);
    if (before.name !== undefined || after.name !== undefined) pair('话题名称', text(before.name), text(after.name));
    else if (topic.name !== undefined) result.push(`话题：${text(topic.name)}`);
    if (typeof topic.is_closed === 'boolean') result.push(topic.is_closed ? '话题已关闭' : '话题已打开');
    if (typeof topic.is_hidden === 'boolean') result.push(topic.is_hidden ? '话题已隐藏' : '话题已显示');
  }
  return result.slice(0, 32);
}
