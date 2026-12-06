import { asObject } from './Models';
import type { TdObject } from './Models';

export interface AdministratorPermission { key: string; label: string; enabled: boolean; editable: boolean; }
export interface AdministratorEditor {
  chatId: number; userId: number; ownerId: number; generation: number;
  administrator: boolean; basicGroup: boolean; permissions: AdministratorPermission[]; revision: string;
}

const ordinary = [ ['can_manage_chat', '查看管理日志'], ['can_change_info', '修改资料'],
  ['can_delete_messages', '删除消息'], ['can_invite_users', '邀请与审核申请'], ['can_restrict_members', '限制成员'],
  ['can_promote_members', '管理管理员'], ['can_manage_video_chats', '管理语音与视频聊天'],
  ['can_post_stories', '发布故事'], ['can_edit_stories', '编辑故事'], ['can_delete_stories', '删除故事'],
  ['can_send_welcome_messages', '管理欢迎消息'] ];
const group = [['can_pin_messages', '置顶消息'], ['can_manage_tags', '管理成员标签'], ['is_anonymous', '匿名管理']];
const channel = [['can_post_messages', '发布频道消息'], ['can_edit_messages', '编辑频道消息'], ['can_manage_direct_messages', '管理频道私信']];
const topic = [['can_manage_topics', '管理论坛话题']];
const allPermissions = ordinary.concat(group, channel, topic);
const basicPermissions = ['can_manage_chat', 'can_change_info', 'can_delete_messages', 'can_invite_users',
  'can_restrict_members', 'can_pin_messages', 'can_manage_video_chats', 'can_manage_tags', 'can_send_welcome_messages'];

export function administratorPermissions(kind: string, forum: boolean, operator: TdObject, target: TdObject): AdministratorPermission[] {
  if (!['group', 'supergroup', 'channel'].includes(kind)) return [];
  const owner = operator['@type'] === 'chatMemberStatusCreator' && operator.is_member === true;
  const operatorRights = asObject(operator.rights);
  if (kind === 'group' && !owner) return [];
  if (!owner && (operator['@type'] !== 'chatMemberStatusAdministrator' || operatorRights.can_promote_members !== true)) return [];
  const admin = target['@type'] === 'chatMemberStatusAdministrator';
  if (admin ? target.can_be_edited !== true : target['@type'] !== 'chatMemberStatusMember') return [];
  const targetRights = asObject(target.rights);
  if (admin && (targetRights['@type'] !== 'chatAdministratorRights' || allPermissions.some(item => typeof targetRights[item[0]] !== 'boolean'))) return [];
  if (kind === 'group') return allPermissions.map(item => ({ key: item[0], label: item[1], enabled: targetRights[item[0]] === true, editable: false }));
  const applicable = ordinary.concat(kind === 'channel' ? channel : group, forum && kind === 'supergroup' ? topic : []);
  // Keep existing rights outside this chat type's editor untouched on update.
  return allPermissions.map(item => ({ key: item[0], label: item[1], enabled: targetRights[item[0]] === true,
    editable: applicable.includes(item) && (owner || operatorRights[item[0]] === true) }));
}

export function administratorStatus(permissions: AdministratorPermission[], enabledKeys: string[], basicGroup: boolean = false): TdObject {
  if (basicGroup) {
    if (enabledKeys.length) throw new Error('普通群使用完整管理员权限');
    const rights: TdObject = { '@type': 'chatAdministratorRights' };
    for (const item of allPermissions) rights[item[0]] = basicPermissions.includes(item[0]);
    return { '@type': 'chatMemberStatusAdministrator', can_be_edited: true, rights };
  }
  const chosen = new Set<string>(enabledKeys);
  if (permissions.length !== allPermissions.length || chosen.size !== enabledKeys.length ||
    enabledKeys.some(key => !permissions.some(item => item.key === key && item.editable))) throw new Error('选择了无法授予的管理员权限');
  const rights: TdObject = { '@type': 'chatAdministratorRights' };
  for (const item of permissions) rights[item.key] = item.editable ? chosen.has(item.key) : item.enabled;
  if (!permissions.some(item => item.key !== 'is_anonymous' && rights[item.key] === true)) throw new Error('请至少选择一项管理员权限');
  rights.can_manage_chat = true;
  return { '@type': 'chatMemberStatusAdministrator', can_be_edited: true, rights };
}
