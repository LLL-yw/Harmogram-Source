// Pure descriptions shared by history, live updates, search and reference navigation.
export interface ServiceMessageDescription { kind: string; text: string; targetUserId?: number; pinnedMessageId?: number; supergroupId?: number; basicGroupId?: number; }
export function serviceMessageLabel(description: ServiceMessageDescription, actorName: string = ''): string {
  const actor = title(actorName);
  return actor && !['expired', 'upgraded', 'autoDelete'].includes(description.kind) ? `${actor} · ${description.text}` : description.text;
}
function positive(value: unknown): number | undefined { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined; }
function title(value: unknown): string {
  if (typeof value !== 'string') return '';
  const points = Array.from(value.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim());
  return points.slice(0, 128).join('') + (points.length > 128 ? '…' : '');
}
function memberCount(value: unknown): number | undefined {
  if (!Array.isArray(value) || value.length > 1000 || !value.length || value.some(id => !positive(id))) return undefined;
  return new Set(value).size;
}
export function serviceMessageDescription(value: unknown, senderUserId: number = 0): ServiceMessageDescription | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const content = value as { [key: string]: unknown }, type = content['@type'], name = title(content.title);
  if (type === 'messageBasicGroupChatCreate' || type === 'messageSupergroupChatCreate') return { kind: 'created', text: name ? `创建了群聊“${name}”` : '创建了群聊' };
  if (type === 'messageChatChangeTitle') return { kind: 'title', text: name ? `群名称改为“${name}”` : '群名称已更新' };
  if (type === 'messageChatChangePhoto') return { kind: 'photo', text: '更新了群头像' };
  if (type === 'messageChatDeletePhoto') return { kind: 'photo', text: '移除了群头像' };
  if (type === 'messageChatAddMembers') {
    const count = memberCount(content.member_user_ids);
    if (count === 1 && positive(senderUserId) && Array.isArray(content.member_user_ids) && content.member_user_ids.every(id => id === senderUserId)) return { kind: 'joined', text: '加入了群聊' };
    return { kind: 'members', text: count ? `添加了 ${count} 位成员` : '群成员已更新' };
  }
  if (type === 'messageChatJoinByLink') return { kind: 'joined', text: '通过邀请链接加入群聊' };
  if (type === 'messageChatJoinByRequest') return { kind: 'joined', text: '入群申请获批，已加入群聊' };
  if (type === 'messageChatDeleteMember') {
    const targetUserId = positive(content.user_id);
    return { kind: 'memberRemoved', targetUserId,
      text: targetUserId && positive(senderUserId) ? targetUserId === senderUserId ? '退出了群聊' : '移除了一位成员' : '群成员已减少' };
  }
  if (type === 'messageChatUpgradeTo') return { kind: 'upgraded', text: '群聊已升级为超级群', supergroupId: positive(content.supergroup_id) };
  if (type === 'messageChatUpgradeFrom') return { kind: 'upgraded', text: name ? `由普通群升级为“${name}”` : '从普通群升级而来', basicGroupId: positive(content.basic_group_id) };
  if (type === 'messagePinMessage') {
    const pinnedMessageId = positive(content.message_id);
    return { kind: 'pinned', text: pinnedMessageId ? '置顶了一条消息' : '置顶消息已更新', pinnedMessageId };
  }
  if (type === 'messageChatSetMessageAutoDeleteTime') {
    const seconds = content.message_auto_delete_time;
    if (typeof seconds !== 'number' || !Number.isInteger(seconds) || seconds < 0 || seconds > 2147483647) return { kind: 'autoDelete', text: '消息自动删除设置已更新' };
    if (!seconds) return { kind: 'autoDelete', text: '消息自动删除已关闭' };
    const duration = seconds % 86400 === 0 ? `${seconds / 86400} 天` : seconds % 3600 === 0 ? `${seconds / 3600} 小时` : seconds % 60 === 0 ? `${seconds / 60} 分钟` : `${seconds} 秒`;
    return { kind: 'autoDelete', text: `新消息将在 ${duration}后自动删除` };
  }
  if (type === 'messageChatSetTheme') return { kind: 'theme', text: '聊天主题已更新' };
  if (type === 'messageScreenshotTaken') return { kind: 'screenshot', text: '截屏通知' };
  if (type === 'messageContactRegistered') return { kind: 'registered', text: '加入了 Telegram' };
  if (type === 'messageExpiredPhoto') return { kind: 'expired', text: '图片已过期' };
  if (type === 'messageExpiredVideo') return { kind: 'expired', text: '视频已过期' };
  if (type === 'messageExpiredVideoNote') return { kind: 'expired', text: '视频消息已过期' };
  return undefined;
}
