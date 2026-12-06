import { asObject, decodeFile, numberValue, textValue } from './Models';
import type { TdObject } from './Models';
import { decodeUserIdentity, displayUserText } from './UserIdentity';
import type { GroupIdentity } from './GroupIdentity';
import type { EventSearch } from './GroupEventLog';

export interface UserSummary {
  id: number; name: string; firstName: string; lastName: string; username: string;
  isContact: boolean; isBot: boolean; deleted: boolean; avatarFileId: number; avatarPath: string;
  verified?: boolean; scam?: boolean; fake?: boolean; thirdParty?: boolean; premium?: boolean; support?: boolean; unavailable?: boolean;
}
export interface ChatAccess {
  role: string; canSend: boolean; canEdit: boolean; canInvite: boolean; canRestrict: boolean;
  canSetPermissions: boolean; reason: string;
  canCreateInvite?: boolean;
}
export interface MemberSummary { user: UserSummary; role: string; removable: boolean; }
export interface GroupProfile {
  chatId: number; title: string; kind: string; count: number; description: string; inviteLink: string;
  access: ChatAccess; membersVisible: boolean; isForum: boolean;
  identity?: GroupIdentity;
}
export interface MemberPage { members: MemberSummary[]; total: number; nextOffset: number; }
export interface JoinRequestCursor { userId: number; date: number; bio: string; }
export interface JoinRequestRow extends JoinRequestCursor { name: string; }
export interface JoinRequestPage { chatId: number; ownerId: number; generation: number; total: number; rows: JoinRequestRow[]; cursor?: JoinRequestCursor; next?: JoinRequestCursor; }
export interface GroupEventRow { id: string; date: number; actor: string; actorUserId: number; action: string; category: string; details: string[]; }
export interface GroupEventPage { chatId: number; ownerId: number; generation: number; rows: GroupEventRow[]; next: string; search: EventSearch; }
export interface ChannelSettings {
  chatId: number; ownerId: number; generation: number; peerId: number;
  username: string; canSetUsername: boolean; canLinkDiscussion: boolean; linkedChatId: number;
}
export interface ContactPage { users: UserSummary[]; total: number; nextOffset: number; }
export interface LinkPreview {
  kind: string; user?: UserSummary; chatId: number; title: string; description: string; count: number;
  inviteLink: string; requestNeeded: boolean;
}
export interface MentionRange { userId: number; offset: number; length: number; }

export function decodeUser(value: unknown): UserSummary {
  const user = asObject(value);
  const firstName = textValue(user.first_name);
  const lastName = textValue(user.last_name);
  const usernames = asObject(user.usernames).active_usernames;
  const photo = decodeFile(asObject(user.profile_photo).small);
  const type = asObject(user.type)['@type'], identity = decodeUserIdentity(value);
  return { id: numberValue(user.id), name: displayUserText(`${firstName} ${lastName}`) || (type === 'userTypeDeleted' ? '已注销账号' : identity.unavailable ? '资料暂不可用' : `用户 ${numberValue(user.id)}`), firstName, lastName,
    username: Array.isArray(usernames) ? textValue(usernames[0]) : '', isContact: user.is_contact === true,
    isBot: asObject(user.type)['@type'] === 'userTypeBot', deleted: asObject(user.type)['@type'] === 'userTypeDeleted',
    avatarFileId: photo.id, avatarPath: photo.completed ? photo.path : '', ...identity };
}
export function roleName(status: unknown): string {
  const type = asObject(status)['@type'];
  return type === 'chatMemberStatusCreator' ? '群主' : type === 'chatMemberStatusAdministrator' ? '管理员' :
    type === 'chatMemberStatusRestricted' ? '受限成员' : type === 'chatMemberStatusLeft' ? '未加入' :
    type === 'chatMemberStatusBanned' ? '已移出' : type === 'chatMemberStatusMember' ? '成员' : '读取中';
}
export function groupAccess(kind: string, permissions: TdObject | undefined, status: unknown): ChatAccess {
  const member = asObject(status);
  const type = member['@type'];
  const rights = asObject(member.rights);
  const creator = type === 'chatMemberStatusCreator' && member.is_member !== false;
  const admin = type === 'chatMemberStatusAdministrator';
  const joined = creator || admin || type === 'chatMemberStatusMember' ||
    (type === 'chatMemberStatusRestricted' && member.is_member === true);
  const canSend = joined && (kind === 'channel' ? creator || (admin && rights.can_post_messages === true) :
    creator || admin || (permissions?.can_send_basic_messages === true &&
      (type !== 'chatMemberStatusRestricted' || asObject(member.permissions).can_send_basic_messages === true)));
  return { role: roleName(status), canSend,
    canEdit: creator || (admin && rights.can_change_info === true) || (joined && permissions?.can_change_info === true),
    canInvite: creator || (admin && rights.can_invite_users === true) || (joined && permissions?.can_invite_users === true),
    canCreateInvite: creator || (admin && rights.can_invite_users === true),
    canRestrict: creator || (admin && rights.can_restrict_members === true),
    canSetPermissions: creator || (admin && rights.can_restrict_members === true),
    reason: canSend ? '' : !type ? '正在读取群权限' : !joined ? '尚未加入或已被移出' :
      kind === 'channel' ? '该频道仅管理员可发消息' : '群权限限制了文本发送' };
}

// Keep the scanner as a link reader; do not treat arbitrary QR content as navigation or login authorization.
export function normalizeTelegramLink(input: string): string {
  let link = input.trim();
  if (link.length > 2048 || /[\u0000-\u0020\u007f\\]/.test(link)) throw new Error('二维码内容不是有效的 Telegram 链接');
  if (/^(t\.me|telegram\.me|telegram\.dog)\//i.test(link)) link = `https://${link}`;
  if (/^https?:\/\/(t\.me|telegram\.me|telegram\.dog)\//i.test(link) || /^tg:(\/\/)?[a-z]+[?]/i.test(link)) return link;
  throw new Error('仅支持 Telegram 用户资料或群邀请二维码');
}

export function directoryContacts(users: UserSummary[], query: string): UserSummary[] {
  const needle = query.trim().toLocaleLowerCase();
  return users.filter(user => !user.deleted && !user.unavailable && !user.isBot && (!needle || `${user.name} @${user.username}`.toLocaleLowerCase().includes(needle)))
    .map(user => ({ ...user })).sort((left, right) => left.name.localeCompare(right.name) || left.id - right.id);
}

export class MentionDraft {
  text: string = '';
  ranges: MentionRange[] = [];
  edit(next: string): void {
    let prefix = 0;
    while (prefix < this.text.length && prefix < next.length && this.text[prefix] === next[prefix]) prefix++;
    let suffix = 0;
    while (suffix < this.text.length - prefix && suffix < next.length - prefix &&
      this.text[this.text.length - 1 - suffix] === next[next.length - 1 - suffix]) suffix++;
    const oldEnd = this.text.length - suffix;
    const delta = next.length - this.text.length;
    this.ranges = this.ranges.filter(r => r.offset + r.length <= prefix || r.offset >= oldEnd)
      .map(r => ({ ...r, offset: r.offset >= oldEnd ? r.offset + delta : r.offset }));
    this.text = next;
  }
  add(user: UserSummary): string {
    const prefix = this.text && !/\s$/.test(this.text) ? ' ' : '';
    const label = `@${user.username || user.name}`;
    const offset = this.text.length + prefix.length;
    this.text += `${prefix}${label} `;
    this.ranges.push({ userId: user.id, offset, length: label.length });
    return this.text;
  }
  clear(): void { this.text = ''; this.ranges = []; }
}
