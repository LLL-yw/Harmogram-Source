import { asObject, numberValue, textValue } from './Models';
import type { ChatSummary, MessageSummary, TdObject } from './Models';
import { groupAccess, normalizeTelegramLink, roleName } from './SocialModels';
import { decodeGroupIdentity } from './GroupIdentity';
import type { ChannelSettings, ChatAccess, ContactPage, GroupEventPage, GroupEventRow, GroupProfile, JoinRequestCursor, JoinRequestPage, JoinRequestRow, LinkPreview, MemberPage, MemberSummary, UserSummary } from './SocialModels';
import { TdClient } from './TdClient';
import { ChatStore } from './ChatStore';
import { administratorPermissions, administratorStatus } from './GroupAdministrator';
import type { AdministratorEditor } from './GroupAdministrator';
import { groupEventLabel, groupEventCategory, groupEventDetails, normalizeEventSearch, eventFilters } from './GroupEventLog';
import type { EventSearch } from './GroupEventLog';
import { int64 } from './Int64';
import { displayUserText } from './UserIdentity';

export class SocialService {
  private client: TdClient;
  private store: ChatStore;
  private generation = 0;
  private userFlights = new Map<number, Promise<UserSummary>>();
  private reviewingJoinRequest = false;
  private changingAdministrator = false;
  private changingChannel = false;
  private secretAllowed: (chatId: number) => boolean;
  private secretVerify: (chatId: number) => Promise<void>;
  meId = 0;
  constructor(client: TdClient, store: ChatStore, secretAllowed: (chatId: number) => boolean = () => false, secretVerify: (chatId: number) => Promise<void> = async () => { throw new Error('秘密聊天未启用'); }) {
    this.client = client; this.store = store; this.secretAllowed = secretAllowed; this.secretVerify = secretVerify;
  }
  async verifyTextTarget(chatId: number, expectedSecret: boolean = false): Promise<void> { if (expectedSecret || this.store.getChat(chatId)?.kind === 'secret') await this.secretVerify(chatId); }
  private async request(type: string, parameters: { [key: string]: unknown } = {}): Promise<TdObject> {
    const generation = this.generation;
    const result = await this.client.request(type, parameters);
    if (generation !== this.generation) throw new Error('连接已关闭');
    return result;
  }
  async me(): Promise<UserSummary> {
    const revision = this.store.currentRevision();
    const value = await this.request('getMe');
    this.store.applySocialSnapshot({ '@type': 'updateUser', user: value }, revision);
    this.meId = numberValue(value.id);
    const user = this.store.getUser(this.meId);
    if (!user) throw new Error('当前账号资料不可用');
    return user;
  }
  async user(id: number, fresh = false): Promise<UserSummary> {
    if (!id) throw new Error('用户资料不可用');
    const cached = this.store.getUser(id);
    if (cached && !fresh) return cached;
    const existing = this.userFlights.get(id);
    if (existing) return existing;
    const revision = this.store.currentRevision();
    const flight = this.request('getUser', { user_id: id }).then(value => {
      this.store.applySocialSnapshot({ '@type': 'updateUser', user: value }, revision);
      const user = this.store.getUser(id);
      if (!user) throw new Error('用户资料不可用');
      return user;
    }).finally(() => { if (this.userFlights.get(id) === flight) this.userFlights.delete(id); });
    this.userFlights.set(id, flight);
    return flight;
  }
  async chat(id: number): Promise<ChatSummary> {
    const revision = this.store.currentRevision();
    const value = await this.request('getChat', { chat_id: id });
    if (value['@type'] !== 'chat' || value.id !== id) throw new Error('无法核对会话身份');
    this.store.applySocialSnapshot({ '@type': 'updateNewChat', chat: value }, revision);
    const chat = this.store.getChat(numberValue(value.id));
    if (!chat) throw new Error('会话不可用');
    return chat;
  }
  access(chatId: number): ChatAccess {
    const chat = this.store.getChat(chatId);
    if (!chat) return { role: '', canSend: false, canEdit: false, canInvite: false, canRestrict: false, canSetPermissions: false, reason: '请先打开会话' };
    if (chat.kind === 'private' && chat.blockList === 'main') return { role: '', canSend: false, canEdit: false, canInvite: false, canRestrict: false, canSetPermissions: false, reason: '已屏蔽此发送者，请先取消屏蔽后再发送' };
    if (!chat.kind || chat.kind === 'private') return { role: '', canSend: true, canEdit: false, canInvite: false, canRestrict: false, canSetPermissions: false, reason: '' };
    if (chat.kind === 'secret') return { role: '', canSend: this.secretAllowed(chatId), canEdit: false, canInvite: false, canRestrict: false, canSetPermissions: false, reason: '等待秘密聊天握手，或打开密钥页刷新状态' };
    const group = this.store.getGroup(chatId);
    const access = groupAccess(chat.kind, chat.permissions, group.status);
    if (chat.kind === 'group' && group.is_active === false) return { ...access, canSend: false, canEdit: false, canInvite: false,
      canRestrict: false, canSetPermissions: false, reason: '该群已停用或升级为超级群' };
    return access;
  }
  canComment(chatId: number): boolean {
    if (this.access(chatId).canSend) return true;
    const chat = this.store.getChat(chatId), group = this.store.getGroupBase(chatId), full = this.store.getGroup(chatId);
    return chat?.kind === 'supergroup' && group.is_forum === false && group.is_channel === false &&
      group.is_direct_messages_group !== true && group.has_linked_chat === true && group.join_to_send_messages === false &&
      asObject(group.status)['@type'] === 'chatMemberStatusLeft' && chat.permissions?.can_send_basic_messages === true &&
      typeof full.linked_chat_id === 'number' && Number.isSafeInteger(full.linked_chat_id) && full.linked_chat_id !== 0;
  }
  mediaAccess(chatId: number, kind: string): { allowed: boolean; reason: string } {
    if (!['photo', 'video', 'voice', 'document', 'animation'].includes(kind)) return { allowed: false, reason: '此类媒体暂不支持发送' };
    const chat = this.store.getChat(chatId);
    if (!chat) return { allowed: false, reason: '请先打开支持的会话' };
    if (chat.kind === 'secret') return { allowed: kind !== 'animation' && this.secretAllowed(chatId), reason: kind === 'animation' ? '秘密聊天暂不支持发送收藏动图' : '等待秘密聊天握手，或打开密钥页刷新状态' };
    if (chat.kind === 'private' && chat.blockList === 'main') return { allowed: false, reason: '已屏蔽此发送者，请先取消屏蔽后再发送' };
    if (!chat.kind || chat.kind === 'private') return { allowed: true, reason: '' };
    const group = this.store.getGroup(chatId);
    if (chat.kind === 'group' && group.is_active === false) return { allowed: false, reason: '该群已停用或升级' };
    const status = asObject(group.status), rights = asObject(status.rights);
    const owner = status['@type'] === 'chatMemberStatusCreator' && status.is_member !== false;
    const admin = status['@type'] === 'chatMemberStatusAdministrator';
    if (chat.kind === 'channel') return { allowed: owner || (admin && rights.can_post_messages === true), reason: '该频道仅管理员可发消息' };
    if (owner || admin) return { allowed: true, reason: '' };
    const joined = status['@type'] === 'chatMemberStatusMember' || (status['@type'] === 'chatMemberStatusRestricted' && status.is_member === true);
    const field = kind === 'photo' ? 'can_send_photos' : kind === 'video' ? 'can_send_videos' : kind === 'voice' ? 'can_send_voice_notes' : kind === 'animation' ? 'can_send_other_messages' : 'can_send_documents';
    const allowed = joined && chat.permissions?.[field] === true &&
      (status['@type'] !== 'chatMemberStatusRestricted' || asObject(status.permissions)[field] === true);
    return { allowed, reason: allowed ? '' : !status['@type'] ? '正在读取群权限' : !joined ? '尚未加入或已被移出' : '群权限限制了此类附件发送' };
  }
  async group(chatId: number): Promise<GroupProfile> {
    const chat = await this.chat(chatId);
    if (chat.kind === 'group') {
      const revision = this.store.currentRevision();
      const value = await this.request('getBasicGroup', { basic_group_id: chat.peerId });
      this.store.applySocialSnapshot({ '@type': 'updateBasicGroup', basic_group: value }, revision);
      const fullRevision = this.store.currentRevision();
      const full = await this.request('getBasicGroupFullInfo', { basic_group_id: chat.peerId });
      this.store.applySocialSnapshot({ '@type': 'updateBasicGroupFullInfo', basic_group_id: chat.peerId, basic_group_full_info: full }, fullRevision);
    } else if (chat.kind === 'supergroup' || chat.kind === 'channel') {
      const revision = this.store.currentRevision();
      const value = await this.request('getSupergroup', { supergroup_id: chat.peerId });
      this.store.applySocialSnapshot({ '@type': 'updateSupergroup', supergroup: value }, revision);
      const fullRevision = this.store.currentRevision();
      const full = await this.request('getSupergroupFullInfo', { supergroup_id: chat.peerId });
      this.store.applySocialSnapshot({ '@type': 'updateSupergroupFullInfo', supergroup_id: chat.peerId, supergroup_full_info: full }, fullRevision);
    } else throw new Error('这不是群或频道');
    return this.cachedGroup(chatId);
  }
  cachedGroup(chatId: number): GroupProfile {
    const chat = this.store.getChat(chatId);
    const group = this.store.getGroup(chatId);
    return { chatId, title: chat?.title || '群资料', kind: chat?.kind || 'group', count: numberValue(group.member_count),
      description: textValue(group.description), inviteLink: textValue(asObject(group.invite_link).invite_link), access: this.access(chatId),
      membersVisible: chat?.kind === 'group' || group.can_get_members === true, isForum: group.is_forum === true,
      identity: decodeGroupIdentity(this.store.getGroupBase(chatId), chat?.peerId || 0, chat?.kind || '') };
  }
  async members(chatId: number, offset = 0, query = ''): Promise<MemberPage> {
    if (!this.meId) await this.me();
    const chat = this.store.getChat(chatId);
    const profile = await this.group(chatId);
    if (!profile.membersVisible) throw new Error('Telegram 未开放该群的成员列表');
    let values: unknown[] = [];
    let total = 0;
    if (chat?.kind === 'group') {
      const raw = this.store.getGroup(chatId).members;
      values = Array.isArray(raw) ? raw : [];
      const members = await this.decodeMembers(values, profile.access);
      const filtered = members.filter(m => !query || `${m.user.name} ${m.user.username}`.toLowerCase().includes(query.toLowerCase()));
      return { members: filtered.slice(offset, offset + 40), total: filtered.length, nextOffset: Math.min(offset + 40, filtered.length) };
    }
    const response = await this.request('getSupergroupMembers', { supergroup_id: chat?.peerId,
      filter: query ? { '@type': 'supergroupMembersFilterSearch', query } : { '@type': 'supergroupMembersFilterRecent' }, offset, limit: 40 });
    values = Array.isArray(response.members) ? response.members : [];
    total = numberValue(response.total_count);
    return { members: await this.decodeMembers(values, profile.access), total,
      nextOffset: values.length ? offset + values.length : total };
  }
  private async decodeMembers(values: unknown[], access: ChatAccess): Promise<MemberSummary[]> {
    const result: MemberSummary[] = [];
    for (const item of values) {
      const member = asObject(item);
      const id = numberValue(asObject(member.member_id).user_id);
      if (!id) continue;
      const user = await this.user(id);
      const role = roleName(member.status);
      result.push({ user, role, removable: access.canRestrict && id !== this.meId && (role === '成员' || role === '受限成员') });
    }
    return result;
  }
  async hydrateMessages(messages: MessageSummary[]): Promise<void> {
    const ids = [...new Set(messages.filter(m => m.senderKind !== 'chat').map(m => m.senderId || 0))].filter(id => id > 0);
    for (let index = 0; index < Math.min(ids.length, 60); index += 4) {
      await Promise.all(ids.slice(index, index + 4).map(id => this.user(id).catch(() => undefined)));
    }
    const chats = [...new Set(messages.filter(m => m.senderKind === 'chat').map(m => m.senderId || 0))].filter(id => id !== 0);
    for (const id of chats.slice(0, 10)) if (!this.store.getChat(id)) await this.chat(id).catch(() => undefined);
  }
  async contacts(offset = 0): Promise<ContactPage> {
    if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('联系人分页位置无效');
    if (!this.meId) await this.me();
    const response = await this.request('getContacts');
    if (response['@type'] !== 'users' || !Array.isArray(response.user_ids)) throw new Error('联系人列表格式无效');
    const ids = Array.from(new Set(response.user_ids.map(id => numberValue(id)).filter(id => id > 0 && Number.isSafeInteger(id))));
    const users: UserSummary[] = [];
    const page = ids.slice(offset, offset + 40);
    for (let index = 0; index < page.length; index += 4) {
      const batch = await Promise.all(page.slice(index, index + 4).map(id => this.user(id)));
      batch.forEach(user => { if (!user.deleted && !user.isBot && user.id !== this.meId) users.push(user); });
    }
    return { users, total: ids.length, nextOffset: Math.min(ids.length, offset + 40) };
  }
  async resolve(input: string): Promise<LinkPreview> {
    const link = normalizeTelegramLink(input);
    const type = await this.request('getInternalLinkType', { link });
    let user: UserSummary | undefined;
    if (type['@type'] === 'internalLinkTypeUserToken') {
      const value = await this.request('searchUserByToken', { token: textValue(type.token) });
      this.store.apply({ '@type': 'updateUser', user: value });
      user = this.store.getUser(numberValue(value.id));
    } else if (type['@type'] === 'internalLinkTypeUserPhoneNumber') {
      const value = await this.request('searchUserByPhoneNumber', { phone_number: textValue(type.phone_number), only_local: false });
      this.store.apply({ '@type': 'updateUser', user: value });
      user = this.store.getUser(numberValue(value.id));
    } else if (type['@type'] === 'internalLinkTypePublicChat') {
      const value = await this.request('searchPublicChat', { username: textValue(type.chat_username) });
      this.store.mergeChat(value);
      const chat = this.store.getChat(numberValue(value.id));
      if (chat?.kind === 'private') user = await this.user(chat.peerId || 0);
      else if (chat) return { kind: 'publicGroup', chatId: chat.id, title: chat.title, description: '', count: 0, inviteLink: '', requestNeeded: false };
    } else if (type['@type'] === 'internalLinkTypeChatInvite') {
      const inviteLink = textValue(type.invite_link);
      const value = await this.request('checkChatInviteLink', { invite_link: inviteLink });
      if (value.subscription_info) throw new Error('当前版本尚不支持付费订阅邀请');
      return { kind: 'invite', chatId: numberValue(value.chat_id), title: textValue(value.title), description: textValue(value.description),
        count: numberValue(value.member_count), inviteLink, requestNeeded: value.creates_join_request === true };
    } else throw new Error('该二维码不是用户资料或群邀请码；登录、支付和代理码不会在此执行');
    if (!user || user.deleted) throw new Error('联系人资料不存在或已经失效');
    return { kind: 'user', user, chatId: 0, title: user.name, description: user.username ? `@${user.username}` : '无公开用户名',
      count: 0, inviteLink: '', requestNeeded: false };
  }
  async previewChat(chatId: number): Promise<LinkPreview> {
    const chat = await this.chat(chatId);
    if (chat.kind === 'private') {
      const user = await this.user(chat.peerId || 0);
      if (user.deleted) throw new Error('用户资料已经失效');
      return { kind: 'user', user, chatId, title: user.name, description: user.username ? `@${user.username}` : '无公开用户名',
        count: 0, inviteLink: '', requestNeeded: false };
    }
    if (chat.kind !== 'group' && chat.kind !== 'supergroup' && chat.kind !== 'channel') throw new Error('此聊天类型暂不支持预览');
    const profile = await this.group(chatId);
    return { kind: 'publicGroup', chatId, title: profile.title, description: profile.description, count: profile.count,
      inviteLink: '', requestNeeded: false };
  }
  async addContact(userId: number, firstName: string, lastName = ''): Promise<UserSummary> {
    if (!this.meId) await this.me();
    const user = await this.user(userId, true);
    if (user.deleted || user.unavailable || user.isBot || user.id === this.meId) throw new Error('该用户不能添加为联系人');
    if (!firstName.trim() || firstName.length + lastName.length > 128) throw new Error('请填写有效的联系人姓名');
    await this.request('addContact', { user_id: userId,
      contact: { '@type': 'importedContact', phone_number: '', first_name: firstName.trim(), last_name: lastName.trim(), note: null }, share_phone_number: false });
    return this.user(userId, true);
  }
  async privateChat(userId: number): Promise<ChatSummary> {
    const user = await this.user(userId, true);
    if (user.deleted || user.unavailable) throw new Error('此用户资料不可用，当前无法创建聊天');
    const value = await this.request('createPrivateChat', { user_id: userId, force: true });
    this.store.mergeChat(value);
    return this.store.getChat(numberValue(value.id))!;
  }
  async join(preview: LinkPreview): Promise<{ chat?: ChatSummary; notice: string }> {
    const value = preview.kind === 'invite' ? await this.request('joinChatByInviteLink', { invite_link: preview.inviteLink }) :
      await this.request('joinChat', { chat_id: preview.chatId });
    if (value['@type'] === 'chatJoinResultRequestSent') return { notice: '入群申请已提交，等待管理员批准' };
    if (value['@type'] !== 'chatJoinResultSuccess') throw new Error('未能加入；该群可能需要额外的验证或已拒绝申请');
    return { chat: await this.chat(numberValue(value.chat_id)), notice: '已加入' };
  }
  async createGroup(title: string, userIds: number[]): Promise<{ chat: ChatSummary; notice: string }> {
    if (!this.meId) await this.me();
    const ids = [...new Set(userIds)].filter(id => Number.isSafeInteger(id) && id > 0 && id !== this.meId);
    if (!title.trim() || title.trim().length > 128 || ids.length > 199) throw new Error('请填写群名，最多选择 199 位联系人');
    const value = await this.request('createNewBasicGroupChat', { user_ids: ids, title: title.trim(), message_auto_delete_time: 0 });
    const failed = asObject(value.failed_to_add_members).failed_to_add_members;
    return { chat: await this.chat(numberValue(value.chat_id)), notice: Array.isArray(failed) && failed.length ?
      `群已创建，${failed.length} 位联系人因隐私或其他限制未能加入` : '群已创建' };
  }
  async editGroup(chatId: number, title: string, description: string): Promise<void> {
    const profile = await this.group(chatId);
    if (!profile.access.canEdit) throw new Error('你没有修改群资料的权限');
    if (!title.trim() || title.trim().length > 128 || description.length > 255) throw new Error('群名需为 1–128 字符，简介最多 255 字符');
    if (title.trim() !== profile.title) await this.request('setChatTitle', { chat_id: chatId, title: title.trim() });
    if (description !== profile.description) await this.request('setChatDescription', { chat_id: chatId, description });
    await this.group(chatId);
  }
  async inviteMembers(chatId: number, ids: number[]): Promise<string> {
    const profile = await this.group(chatId);
    if (!profile.access.canInvite) throw new Error('你没有邀请成员的权限');
    const userIds = [...new Set(ids)].filter(id => id > 0 && Number.isSafeInteger(id) && id !== this.meId);
    if (!userIds.length || userIds.length > 50) throw new Error('请选择 1–50 位联系人');
    let failures = 0;
    if (profile.kind === 'group') {
      for (const id of userIds) {
        try {
          const result = await this.request('addChatMember', { chat_id: chatId, user_id: id, forward_limit: 0 });
          if (Array.isArray(result.failed_to_add_members)) failures += result.failed_to_add_members.length;
        } catch (error) {
          // A failed request must not erase successful invitations already sent.
          failures++;
          if (failures === userIds.length) throw error;
        }
      }
    } else {
      const batchSize = profile.kind === 'channel' ? 50 : 20;
      for (let offset = 0; offset < userIds.length; offset += batchSize) {
        const result = await this.request('addChatMembers', { chat_id: chatId, user_ids: userIds.slice(offset, offset + batchSize) });
        if (Array.isArray(result.failed_to_add_members)) failures += result.failed_to_add_members.length;
      }
    }
    return failures ? `${failures} 位联系人因隐私或其他限制未能加入` : '邀请已发送';
  }
  async inviteLink(chatId: number): Promise<string> {
    if (!(await this.group(chatId)).access.canCreateInvite) throw new Error('创建邀请链接需要管理员邀请权限');
    const value = await this.request('createChatInviteLink', { chat_id: chatId, name: 'Harmogram', expiration_date: 0,
      member_limit: 0, creates_join_request: false });
    return textValue(value.invite_link);
  }
  async setTextPermission(chatId: number, allowed: boolean): Promise<void> {
    const profile = await this.group(chatId);
    if (!profile.access.canSetPermissions || profile.kind === 'channel') throw new Error('你没有修改群权限的权限');
    const current = this.store.getChat(chatId)?.permissions;
    if (!current || current['@type'] !== 'chatPermissions') throw new Error('群权限尚未就绪');
    await this.request('setChatPermissions', { chat_id: chatId, permissions: { ...current, can_send_basic_messages: allowed } });
    await this.group(chatId);
  }
  async removeMember(chatId: number, userId: number): Promise<void> {
    if (!this.meId) await this.me();
    if (!(await this.group(chatId)).access.canRestrict || userId === this.meId) throw new Error('你没有移出该成员的权限');
    const member = await this.request('getChatMember', { chat_id: chatId, member_id: { '@type': 'messageSenderUser', user_id: userId } });
    const role = roleName(member.status);
    if (role !== '成员' && role !== '受限成员') throw new Error('当前不能移出该成员或管理员');
    await this.request('setChatMemberStatus', { chat_id: chatId, member_id: { '@type': 'messageSenderUser', user_id: userId },
      status: { '@type': 'chatMemberStatusBanned', banned_until_date: 0 } });
  }
  private async joinRequestOwner(): Promise<number> {
    const user = await this.request('getMe');
    if (user['@type'] !== 'user' || typeof user.id !== 'number' || !Number.isSafeInteger(user.id) || user.id <= 0) throw new Error('无法确认当前账号');
    return user.id;
  }
  private async requireJoinReview(chatId: number): Promise<void> {
    if (!Number.isSafeInteger(chatId) || chatId === 0) throw new Error('群或频道不可用');
    await this.group(chatId);
    if (!this.canReviewJoinRequests(chatId)) throw new Error('当前账号没有审核入群申请的权限');
  }
  canReviewJoinRequests(chatId: number): boolean {
    const chat = this.store.getChat(chatId);
    if (!chat || !['group', 'supergroup', 'channel'].includes(chat.kind || '')) return false;
    const base = this.store.getGroupBase(chatId);
    if (chat.kind === 'group' && base.is_active !== true) return false;
    const status = asObject(base.status);
    return status['@type'] === 'chatMemberStatusCreator' && status.is_member === true ||
      status['@type'] === 'chatMemberStatusAdministrator' && asObject(status.rights).can_invite_users === true;
  }
  private async readJoinRequestPage(chatId: number, ownerId: number, cursor?: JoinRequestCursor): Promise<JoinRequestPage> {
    const offset = cursor ? { '@type': 'chatJoinRequest', user_id: cursor.userId, date: cursor.date, bio: cursor.bio } : null;
    const result = await this.request('getChatJoinRequests', { chat_id: chatId, invite_link: '', query: '', offset_request: offset, limit: 20 });
    if (result['@type'] !== 'chatJoinRequests' || typeof result.total_count !== 'number' || !Number.isSafeInteger(result.total_count) ||
      !Array.isArray(result.requests) || result.requests.length > 20 || result.total_count < result.requests.length) throw new Error('Telegram 返回了无效的申请列表');
    const rows: JoinRequestRow[] = [];
    const ids = new Set<number>();
    for (const value of result.requests as unknown[]) {
      const item = asObject(value);
      if (item['@type'] !== 'chatJoinRequest' || typeof item.user_id !== 'number' || !Number.isSafeInteger(item.user_id) || item.user_id <= 0 ||
        item.user_id === ownerId || ids.has(item.user_id) || cursor?.userId === item.user_id || typeof item.date !== 'number' ||
        !Number.isInteger(item.date) || item.date <= 0 || item.date > 2147483647 || typeof item.bio !== 'string' || item.bio.length > 4096) {
        throw new Error('Telegram 返回了无法核对的入群申请');
      }
      ids.add(item.user_id);
      rows.push({ userId: item.user_id, date: item.date, bio: item.bio, name: this.store.getUser(item.user_id)?.name || `用户 ${item.user_id}` });
    }
    const last = rows[rows.length - 1];
    const next = rows.length === 20 && result.total_count > 20 ? { userId: last.userId, date: last.date, bio: last.bio } : undefined;
    return { chatId, ownerId, generation: this.client.connectionGeneration, total: result.total_count, rows, cursor, next };
  }
  async joinRequests(chatId: number, cursor?: JoinRequestCursor, expectedOwner?: number): Promise<JoinRequestPage> {
    const generation = this.client.connectionGeneration;
    const owner = await this.joinRequestOwner();
    if (expectedOwner !== undefined && owner !== expectedOwner) throw new Error('账号已切换，请重新打开申请列表');
    await this.requireJoinReview(chatId);
    if (await this.joinRequestOwner() !== owner || !this.canReviewJoinRequests(chatId)) throw new Error('账号或审核权限已变化');
    const page = await this.readJoinRequestPage(chatId, owner, cursor);
    if (await this.joinRequestOwner() !== owner || generation !== this.client.connectionGeneration) throw new Error('账号或连接已切换，请重新打开申请列表');
    return page;
  }
  async reviewJoinRequest(page: JoinRequestPage, row: JoinRequestRow, approve: boolean, current: () => boolean): Promise<void> {
    if (this.reviewingJoinRequest || !current() || typeof approve !== 'boolean' || !page.rows.includes(row) ||
      page.generation !== this.client.connectionGeneration) throw new Error('请重新选择待审核申请');
    this.reviewingJoinRequest = true;
    try {
      const fresh = await this.joinRequests(page.chatId, page.cursor, page.ownerId);
      if (!current() || !fresh.rows.some(item => item.userId === row.userId && item.date === row.date && item.bio === row.bio)) {
        throw new Error('申请已变化，请刷新列表后核对');
      }
      if (!this.canReviewJoinRequests(page.chatId)) throw new Error('审核权限已变化，请刷新列表');
      try {
        const result = await this.request('processChatJoinRequest', { chat_id: page.chatId, user_id: row.userId, approve });
        if (result['@type'] !== 'ok') throw new Error();
      } catch (_) { throw new Error('无法确认审核结果，请刷新列表核对'); }
    } finally { this.reviewingJoinRequest = false; }
  }
  canManageAdministrators(chatId: number): boolean {
    const chat = this.store.getChat(chatId);
    if (!chat || !['group', 'supergroup', 'channel'].includes(chat.kind || '')) return false;
    const base = this.store.getGroupBase(chatId), status = asObject(base.status);
    if (chat.kind === 'group') return base.is_active === true && status['@type'] === 'chatMemberStatusCreator' && status.is_member === true;
    return status['@type'] === 'chatMemberStatusCreator' && status.is_member === true ||
      status['@type'] === 'chatMemberStatusAdministrator' && asObject(status.rights).can_promote_members === true;
  }
  canReadGroupEvents(chatId: number): boolean {
    const chat = this.store.getChat(chatId);
    if (chat?.kind !== 'supergroup' && chat?.kind !== 'channel') return false;
    const status = asObject(this.store.getGroupBase(chatId).status);
    return status['@type'] === 'chatMemberStatusCreator' && status.is_member === true || status['@type'] === 'chatMemberStatusAdministrator';
  }
  async groupEvents(chatId: number, from: string = '0', expectedOwner?: number, options: EventSearch = { query: '', categories: [], userIds: [] },
    previous?: GroupEventPage, current: () => boolean = () => true): Promise<GroupEventPage> {
    if (!Number.isSafeInteger(chatId) || chatId === 0 || int64(from) !== from || from.startsWith('-')) throw new Error('管理日志位置无效');
    const search = normalizeEventSearch(options);
    if (!current() || previous && (previous.chatId !== chatId || previous.next !== from || previous.ownerId !== expectedOwner ||
      previous.generation !== this.client.connectionGeneration || JSON.stringify(previous.search) !== JSON.stringify(search))) throw new Error('日志筛选或分页来源已变化');
    const generation = this.client.connectionGeneration, ownerId = await this.joinRequestOwner();
    if (expectedOwner !== undefined && expectedOwner !== ownerId) throw new Error('账号已切换，请重新打开管理日志');
    await this.group(chatId);
    if (await this.joinRequestOwner() !== ownerId || !this.canReadGroupEvents(chatId) || !current()) throw new Error('当前账号没有查看管理日志的权限');
    const result = await this.request('getChatEventLog', { chat_id: chatId, query: search.query, from_event_id: from, limit: 20, filters: eventFilters(search), user_ids: search.userIds });
    if (!current() || generation !== this.client.connectionGeneration) throw new Error('日志页面或连接已变化');
    await this.group(chatId);
    if (await this.joinRequestOwner() !== ownerId || generation !== this.client.connectionGeneration || !this.canReadGroupEvents(chatId) || !current()) {
      throw new Error('连接或查看权限已变化');
    }
    if (result['@type'] !== 'chatEvents' || !Array.isArray(result.events) || result.events.length > 20) throw new Error('管理日志格式无效');
    const rows: GroupEventRow[] = [];
    let prior = from;
    for (const value of result.events as unknown[]) {
      const event = asObject(value), id = int64(event.id), action = asObject(event.action), sender = asObject(event.member_id);
      if (event['@type'] !== 'chatEvent' || !id || id === '0' || id.startsWith('-') || prior !== '0' &&
        (id.length > prior.length || id.length === prior.length && id >= prior) || typeof event.date !== 'number' ||
        !Number.isInteger(event.date) || event.date <= 0 || event.date > 2147483647 || typeof action['@type'] !== 'string') throw new Error('管理日志分页结果无效');
      const actor = sender['@type'] === 'messageSenderUser' && typeof sender.user_id === 'number' ?
        this.store.getUser(sender.user_id)?.name || '群成员' : sender['@type'] === 'messageSenderChat' && typeof sender.chat_id === 'number' ?
          this.store.getChat(sender.chat_id)?.title || '会话身份' : '未知操作者';
      const actorUserId = sender['@type'] === 'messageSenderUser' && typeof sender.user_id === 'number' && Number.isSafeInteger(sender.user_id) && sender.user_id > 0 ? sender.user_id : 0;
      if (search.userIds.length && !search.userIds.includes(actorUserId)) throw new Error('日志操作者与筛选不符');
      rows.push({ id, date: event.date, actor: displayUserText(actor) || '未知操作者', actorUserId, action: groupEventLabel(action['@type']),
        category: groupEventCategory(action['@type']), details: groupEventDetails(action, (kind, id) => kind === 'chat' ? this.store.getChat(id)?.title || `会话 ${id}` : this.store.getUser(id)?.name || `用户 ${id}`) });
      prior = id;
    }
    return { chatId, ownerId, generation, rows, next: rows.length === 20 ? prior : '', search };
  }
  async createChannel(title: string, description: string, current: () => boolean): Promise<ChatSummary> {
    const name = title.trim(), about = description.trim();
    if (!name || name.length > 128 || about.length > 255 || this.changingChannel || !current()) throw new Error('请填写有效的频道名称与简介');
    this.changingChannel = true;
    try {
      const owner = await this.joinRequestOwner(), generation = this.client.connectionGeneration;
      if (!current()) throw new Error('创建页面已关闭');
      try {
        const result = await this.request('createNewSupergroupChat', { title: name, is_forum: false, is_channel: true, description: about,
          location: null, message_auto_delete_time: 0, for_import: false });
        const kind = asObject(result.type);
        if (result['@type'] !== 'chat' || kind['@type'] !== 'chatTypeSupergroup' || kind.is_channel !== true ||
          typeof result.id !== 'number' || !Number.isSafeInteger(result.id) || result.id === 0 ||
          await this.joinRequestOwner() !== owner || generation !== this.client.connectionGeneration) throw new Error();
        return await this.chat(result.id);
      } catch (_) { throw new Error('无法确认频道创建结果，请检查会话列表再决定是否重试'); }
    } finally { this.changingChannel = false; }
  }
  async channelSettings(chatId: number, expectedOwner?: number): Promise<ChannelSettings> {
    if (!Number.isSafeInteger(chatId) || chatId === 0) throw new Error('频道标识无效');
    const generation = this.client.connectionGeneration, ownerId = await this.joinRequestOwner();
    if (expectedOwner !== undefined && ownerId !== expectedOwner) throw new Error('账号已切换');
    const profile = await this.group(chatId);
    if (await this.joinRequestOwner() !== ownerId || generation !== this.client.connectionGeneration) throw new Error('连接已切换');
    const chat = this.store.getChat(chatId), base = this.store.getGroupBase(chatId), status = asObject(base.status);
    const owner = status['@type'] === 'chatMemberStatusCreator' && status.is_member === true;
    const canLinkDiscussion = owner || status['@type'] === 'chatMemberStatusAdministrator' && asObject(status.rights).can_change_info === true;
    if (profile.kind !== 'channel' || !chat?.peerId || !canLinkDiscussion || base.id !== chat.peerId || base.is_channel !== true) throw new Error('当前账号没有管理频道设置的权限');
    const linked = this.store.getGroup(chatId).linked_chat_id;
    if (typeof linked !== 'number' || !Number.isSafeInteger(linked)) throw new Error('无法核对频道讨论组');
    return { chatId, ownerId, generation, peerId: chat.peerId, username: textValue(asObject(base.usernames).editable_username),
      canSetUsername: owner, canLinkDiscussion, linkedChatId: linked };
  }
  private async sameChannelSettings(state: ChannelSettings): Promise<ChannelSettings> {
    const fresh = await this.channelSettings(state.chatId, state.ownerId);
    if (fresh.generation !== state.generation || fresh.peerId !== state.peerId || fresh.username !== state.username ||
      fresh.linkedChatId !== state.linkedChatId) throw new Error('频道设置已变化，请刷新后再修改');
    return fresh;
  }
  async changeChannelUsername(state: ChannelSettings, value: string, current: () => boolean): Promise<ChannelSettings> {
    const username = value.trim().replace(/^@/, '');
    if (username && !/^[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(username)) throw new Error('用户名需以字母开头，包含 5–32 个字母、数字或下划线');
    if (this.changingChannel || !current()) throw new Error('频道设置页面已变化');
    this.changingChannel = true;
    try {
      const fresh = await this.sameChannelSettings(state);
      if (!fresh.canSetUsername) throw new Error('仅频道所有者可修改公开用户名');
      if (fresh.username === username) return fresh;
      if (username) {
        const check = await this.request('checkChatUsername', { chat_id: state.chatId, username });
        if (check['@type'] !== 'checkChatUsernameResultOk') throw new Error('Telegram 未允许使用此用户名');
      }
      if (!current() || !(await this.sameChannelSettings(state)).canSetUsername || !current()) throw new Error('频道设置已变化');
      try {
        const result = await this.request('setSupergroupUsername', { supergroup_id: state.peerId, username });
        if (result['@type'] !== 'ok') throw new Error();
        const updated = await this.channelSettings(state.chatId, state.ownerId);
        if (updated.username.toLowerCase() !== username.toLowerCase()) throw new Error();
        return updated;
      } catch (_) { throw new Error('无法确认用户名变更，请刷新频道设置'); }
    } finally { this.changingChannel = false; }
  }
  async discussionCandidates(state: ChannelSettings): Promise<ChatSummary[]> {
    await this.sameChannelSettings(state);
    const result = await this.request('getSuitableDiscussionChats');
    if (result['@type'] !== 'chats' || !Array.isArray(result.chat_ids)) throw new Error('无法读取可选讨论组');
    if (result.chat_ids.some(id => typeof id !== 'number' || !Number.isSafeInteger(id) || id === 0)) throw new Error('可选讨论组列表格式无效');
    const ids = Array.from(new Set(result.chat_ids as number[]));
    const candidates: ChatSummary[] = [];
    for (const id of ids.slice(0, 100)) {
      const cached = this.store.getChat(id), chat = cached || await this.chat(id);
      if (chat.kind === 'supergroup') candidates.push(chat);
    }
    await this.sameChannelSettings(state);
    return candidates;
  }
  async changeChannelDiscussion(state: ChannelSettings, target: number, current: () => boolean): Promise<ChannelSettings> {
    if (!Number.isSafeInteger(target) || target === state.chatId || this.changingChannel || !current()) throw new Error('讨论组选择无效');
    this.changingChannel = true;
    try {
      await this.sameChannelSettings(state);
      if (target === state.linkedChatId) return state;
      if (target) {
        const candidates = await this.discussionCandidates(state);
        if (!candidates.some(chat => chat.id === target)) throw new Error('Telegram 未允许选择该讨论组');
        const group = await this.group(target), facts = this.store.getGroup(target);
        const status = asObject(this.store.getGroupBase(target).status), rights = asObject(status.rights);
        const allowed = status['@type'] === 'chatMemberStatusCreator' && status.is_member === true ||
          status['@type'] === 'chatMemberStatusAdministrator' && rights.can_pin_messages === true;
        if (group.kind !== 'supergroup' || !allowed || facts.is_all_history_available !== true || facts.linked_chat_id !== 0) {
          throw new Error('讨论组须允许新成员查看历史，且当前未关联其他频道');
        }
      }
      await this.sameChannelSettings(state);
      if (!current()) throw new Error('频道设置页面已变化');
      try {
        const result = await this.request('setChatDiscussionGroup', { chat_id: state.chatId, discussion_chat_id: target });
        if (result['@type'] !== 'ok') throw new Error();
        const updated = await this.channelSettings(state.chatId, state.ownerId);
        if (updated.linkedChatId !== target) throw new Error();
        return updated;
      } catch (_) { throw new Error('无法确认讨论组变更，请刷新频道设置'); }
    } finally { this.changingChannel = false; }
  }
  private async administratorMember(chatId: number, userId: number): Promise<TdObject> {
    const member = await this.request('getChatMember', { chat_id: chatId, member_id: { '@type': 'messageSenderUser', user_id: userId } });
    const sender = asObject(member.member_id);
    if (member['@type'] !== 'chatMember' || sender['@type'] !== 'messageSenderUser' || sender.user_id !== userId) throw new Error('无法核对目标成员身份');
    return asObject(member.status);
  }
  async administratorEditor(chatId: number, userId: number, expectedOwner?: number): Promise<AdministratorEditor> {
    if (!Number.isSafeInteger(userId) || userId <= 0 || !Number.isSafeInteger(chatId) || chatId === 0) throw new Error('群或成员不可用');
    const generation = this.client.connectionGeneration, ownerId = await this.joinRequestOwner();
    if (userId === ownerId || (expectedOwner !== undefined && expectedOwner !== ownerId)) throw new Error('账号或成员身份已变化');
    const profile = await this.group(chatId);
    if (await this.joinRequestOwner() !== ownerId || !this.canManageAdministrators(chatId)) throw new Error('当前账号没有管理管理员的权限');
    const target = await this.administratorMember(chatId, userId);
    if (await this.joinRequestOwner() !== ownerId || generation !== this.client.connectionGeneration) throw new Error('账号或连接已切换');
    const permissions = administratorPermissions(profile.kind, profile.isForum, asObject(this.store.getGroupBase(chatId).status), target);
    if (!permissions.length) throw new Error('无法编辑此成员的管理员权限');
    const administrator = target['@type'] === 'chatMemberStatusAdministrator';
    return { chatId, userId, ownerId, generation, administrator, basicGroup: profile.kind === 'group', permissions,
      revision: JSON.stringify([profile.kind, administrator, permissions.map(item => [item.key, item.enabled, item.editable])]) };
  }
  async changeAdministrator(editor: AdministratorEditor, enabledKeys: string[] | null, current: () => boolean): Promise<void> {
    if (this.changingAdministrator || !current() || editor.generation !== this.client.connectionGeneration) throw new Error('请重新打开管理员权限');
    this.changingAdministrator = true;
    try {
      const fresh = await this.administratorEditor(editor.chatId, editor.userId, editor.ownerId);
      if (!current() || fresh.revision !== editor.revision || fresh.generation !== editor.generation) throw new Error('成员状态或权限已变化，请重新打开');
      if (enabledKeys === null && !fresh.administrator) throw new Error('该成员已不是管理员');
      const status: TdObject = enabledKeys === null ? { '@type': 'chatMemberStatusMember', member_until_date: 0 } : administratorStatus(fresh.permissions, enabledKeys, fresh.basicGroup);
      try {
        const response = await this.request('setChatMemberStatus', { chat_id: editor.chatId, member_id: { '@type': 'messageSenderUser', user_id: editor.userId }, status });
        if (response['@type'] !== 'ok') throw new Error();
        if (await this.joinRequestOwner() !== editor.ownerId) throw new Error();
        const updated = await this.administratorMember(editor.chatId, editor.userId);
        if (updated['@type'] !== status['@type']) throw new Error();
        if (enabledKeys !== null && fresh.permissions.some(item => asObject(updated.rights)[item.key] !== asObject(status.rights)[item.key])) throw new Error();
      } catch (_) { throw new Error('无法确认管理员变更结果，请刷新成员列表核对'); }
    } finally { this.changingAdministrator = false; }
  }
  async leave(chatId: number): Promise<void> { await this.request('leaveChat', { chat_id: chatId }); }
  async myLink(): Promise<{ link: string; expiresAt: number }> {
    const result = await this.request('getUserLink');
    return { link: textValue(result.url), expiresAt: Date.now() + numberValue(result.expires_in) * 1000 };
  }
  stop(): void { ++this.generation; this.meId = 0; this.userFlights.clear(); }
}
