import { asObject, numberValue, textValue } from './Models';
import type { TdObject } from './Models';
import type { DemoFolderState } from './DemoFolders';
import { isMessageDeepLink } from './MessageDeepLink';
import { DEMO_CHAT_PHOTOS } from './DemoChatPhotos';
import { eventFilters, groupEventCategory, groupEventDetails, groupEventLabel } from './GroupEventLog';

// Synthetic social fixtures; never call Telegram or access the device address book.
export class DemoSocial {
  private users = new Map<number, TdObject>();
  private chats = new Map<number, TdObject>();
  private groups = new Map<number, TdObject>();
  private members = new Map<number, TdObject[]>();
  private descriptions = new Map<number, string>();
  private nextChat = 100;
  private pinOrders = new Map<number, string>();
  private pinSequence: number = 0;
  private archiveOrders = new Map<number, string>();
  private bios = new Map<number, string>();
  private blocks = new Map<string, string>();
  private joinRequests = new Map<number, TdObject[]>();
  private forumEvents: TdObject[] = [];
  private linkedChats = new Map<number, number>();
  private changingPhone = '';
  private secrets = new Map<number, TdObject>();
  private eventSequence = 9007199254741000n;
  private defaultNotifications(): TdObject {
    return { '@type': 'chatNotificationSettings', use_default_mute_for: true, mute_for: 0, use_default_sound: true, sound_id: '-1',
      use_default_show_preview: true, show_preview: true, use_default_mute_stories: true, mute_stories: false,
      use_default_story_sound: true, story_sound_id: '-1', use_default_show_story_poster: true, show_story_poster: true,
      use_default_disable_pinned_message_notifications: true, disable_pinned_message_notifications: false,
      use_default_disable_mention_notifications: true, disable_mention_notifications: false };
  }
  private permissions(send = true): TdObject {
    return { '@type': 'chatPermissions', can_send_basic_messages: send, can_send_audios: true, can_send_documents: true,
      can_send_photos: true, can_send_videos: true, can_send_video_notes: true, can_send_voice_notes: true, can_send_polls: true,
      can_send_other_messages: true, can_add_link_previews: true, can_react_to_messages: true, can_edit_tag: false,
      can_change_info: false, can_invite_users: true, can_pin_messages: false, can_create_topics: false };
  }
  reset(titles: string[]): void {
    this.changingPhone = '';
    this.secrets.clear();
    this.linkedChats.clear();
    this.linkedChats.set(5, 3); this.linkedChats.set(3, 5);
    this.forumEvents = [];
    this.eventSequence = 9007199254741000n;
    this.addForumEvent(11, 'chatEventTitleChanged', 1000, { old_title: '界面讨论', new_title: '论坛话题 · 演示' });
    this.joinRequests.clear();
    this.joinRequests.set(11, [
      { '@type': 'chatJoinRequest', user_id: 1003, date: 1792000000, bio: '希望参与论坛讨论。' },
      { '@type': 'chatJoinRequest', user_id: 1004, date: 1791999900, bio: '离线申请样例。' }
    ]);
    this.pinOrders.clear(); this.archiveOrders.clear(); this.pinSequence = 0;
    this.bios.clear(); this.bios.set(1000, 'Harmogram 离线演示简介');
    this.bios.set(1001, '小雨的合成资料简介 · 仅用于离线界面验证'); this.bios.set(1002, '阿明的合成资料简介 · 标记与状态均为测试数据'); this.bios.set(1003, '小陈的合成资料简介');
    this.blocks.clear(); this.blocks.set('user:1004', 'main'); this.blocks.set('chat:5', 'main'); this.blocks.set('user:1003', 'stories');
    this.users.clear(); this.chats.clear(); this.groups.clear(); this.members.clear(); this.descriptions.clear(); this.nextChat = 100;
    for (const [id, first, last, username, contact] of [
      [1000, '我', '', 'harmogram_me', true], [1001, '小雨', '林', 'alice_demo', false],
      [1002, '阿明', '', 'bob_demo', true], [1003, '小陈', '', 'carol_demo', true], [1004, '屏蔽用户', '演示', 'blocked_demo', false],
      [1010, '网页预览样例', '', 'web_preview_demo', false]
    ]) {
      this.users.set(Number(id), { '@type': 'user', id, first_name: first, last_name: last,
        usernames: { '@type': 'usernames', active_usernames: [username], disabled_usernames: [], editable_username: username },
        is_contact: contact, have_access: true, paid_message_star_count: 0, type: { '@type': 'userTypeRegular' } });
    }
    this.users.forEach((user, id) => {
      if (id === 1000) user.phone_number = '12025550123';
      user.verification_status = { '@type': 'verificationStatus', is_verified: id === 1001, is_scam: id === 1002, is_fake: id === 1002,
        bot_verification_icon_custom_emoji_id: id === 1001 ? '9007199254740993' : '0' };
      user.is_premium = id === 1001;
      user.status = id === 1001 ? { '@type': 'userStatusRecently', by_my_privacy_settings: true } : id === 1003 ? { '@type': 'userStatusOffline', was_online: 1792000000 } : { '@type': 'userStatusEmpty' };
      if (id === 1002) user.restriction_info = { '@type': 'restrictionInfo', restriction_reason: '离线演示限制说明', has_sensitive_content: false };
    });
    this.users.set(6100, { '@type': 'user', id: 6100, first_name: '机器人按钮样例', last_name: '', have_access: true, is_contact: false,
      usernames: { '@type': 'usernames', active_usernames: ['bot_panel_demo'], disabled_usernames: [], editable_username: '' }, type: { '@type': 'userTypeBot' } });
    const allTitles = titles.concat(['只读频道 · 演示']);
    allTitles.forEach((title, index) => {
      const id = index + 1;
      const group = id === 2 || id === 3 || id === 5;
      const type = id === 2 ? { '@type': 'chatTypeBasicGroup', basic_group_id: 20 } :
        id === 3 || id === 5 ? { '@type': 'chatTypeSupergroup', supergroup_id: id * 10, is_channel: id === 5 } :
          { '@type': 'chatTypePrivate', user_id: id === 1 ? 1000 : 1002 };
      const chat: TdObject = { '@type': 'chat', id, title, type, permissions: this.permissions(id !== 5), unread_count: id === 2 ? 3 : 0,
        can_be_deleted_only_for_self: id !== 3 && id !== 5, can_be_deleted_for_all_users: id === 4,
        positions: [{ list: { '@type': 'chatListMain' }, order: `900719925474099${9 - index}`, is_pinned: id === 1 }] };
      this.chats.set(id, chat);
      if (group) this.addGroup(id, id === 2);
    });
    for (const id of [6, 7]) {
      this.chats.set(id, { '@type': 'chat', id, title: id === 6 ? 'Harmogram 公开讨论 · 演示' : 'Harmogram 公告频道 · 演示',
        type: { '@type': 'chatTypeSupergroup', supergroup_id: id * 10, is_channel: id === 7 },
        permissions: this.permissions(false), positions: [], unread_count: 0 });
      this.addGroup(id, false);
      this.groups.set(id * 10, { ...this.groups.get(id * 10)!, status: { '@type': 'chatMemberStatusLeft' } });
    }
    this.chats.set(8, { '@type': 'chat', id: 8, title: '服务消息 · 演示', type: { '@type': 'chatTypeBasicGroup', basic_group_id: 80 },
      permissions: this.permissions(), positions: [{ list: { '@type': 'chatListMain' }, order: '9007199254740990', is_pinned: false }], unread_count: 0 });
    this.addGroup(8, true);
    this.chats.set(10, { '@type': 'chat', id: 10, title: '身份标记 · 演示', type: { '@type': 'chatTypeSupergroup', supergroup_id: 100, is_channel: false },
      permissions: this.permissions(), positions: [{ list: { '@type': 'chatListMain' }, order: '9007199254740988', is_pinned: false }], unread_count: 0 });
    this.addGroup(10, false);
    this.chats.set(11, { '@type': 'chat', id: 11, title: '论坛话题 · 演示', type: { '@type': 'chatTypeSupergroup', supergroup_id: 110, is_channel: false },
      permissions: this.permissions(), positions: [{ list: { '@type': 'chatListMain' }, order: '9007199254740987', is_pinned: false }], unread_count: 0 });
    this.addGroup(11, true); this.groups.get(110)!.is_forum = true;
    [5, 10].forEach((chatId, index) => {
      const fixture = DEMO_CHAT_PHOTOS[index];
      this.chats.get(chatId)!.photo = { '@type': 'chatPhotoInfo', small: { '@type': 'file', id: fixture.id, size: fixture.size, expected_size: fixture.size,
        local: { '@type': 'localFile', path: '', can_be_downloaded: true, is_downloading_active: false, is_downloading_completed: false, downloaded_size: 0 } },
        big: { '@type': 'file', id: 0 }, has_animation: false, is_personal: false, minithumbnail: null };
    });
    this.chats.set(9, { '@type': 'chat', id: 9, title: '网页预览 · 演示', type: { '@type': 'chatTypePrivate', user_id: 1010 },
      permissions: this.permissions(), positions: [{ list: { '@type': 'chatListMain' }, order: '9007199254740989', is_pinned: false }], unread_count: 0 });
    this.chats.set(12, { '@type': 'chat', id: 12, title: '投票与测验 · 演示', type: { '@type': 'chatTypeSupergroup', supergroup_id: 120, is_channel: false }, permissions: this.permissions(),
      positions: [{ list: { '@type': 'chatListMain' }, order: '9007199254740978', is_pinned: false }], unread_count: 0 });
    this.addGroup(12, false);
    this.chats.set(13, { '@type': 'chat', id: 13, title: '可折叠引用 · 演示', type: { '@type': 'chatTypePrivate', user_id: 1002 }, permissions: this.permissions(),
      positions: [{ list: { '@type': 'chatListMain' }, order: '9007199254740977', is_pinned: false }], unread_count: 0 });
    this.chats.set(14, { '@type': 'chat', id: 14, title: '提交恢复 · 演示', type: { '@type': 'chatTypeBasicGroup', basic_group_id: 140 }, permissions: this.permissions(),
      positions: [{ list: { '@type': 'chatListMain' }, order: '9007199254740976', is_pinned: false }], unread_count: 0 });
    this.addGroup(14, true);
    this.chats.set(15, { '@type': 'chat', id: 15, title: '定时流隔离 · 演示', type: { '@type': 'chatTypeBasicGroup', basic_group_id: 150 }, permissions: this.permissions(),
      positions: [{ list: { '@type': 'chatListMain' }, order: '9007199254740975', is_pinned: false }], unread_count: 0 });
    this.addGroup(15, true);
    this.chats.set(16, { '@type': 'chat', id: 16, title: '回执核对 · 演示', type: { '@type': 'chatTypeBasicGroup', basic_group_id: 160 }, permissions: this.permissions(),
      positions: [{ list: { '@type': 'chatListMain' }, order: '9007199254740974', is_pinned: false }], unread_count: 0 });
    this.addGroup(16, true);
  }
  private addGroup(chatId: number, creator: boolean): void {
    const peerId = chatId * 10;
    const basic = asObject(this.chats.get(chatId)?.type)['@type'] === 'chatTypeBasicGroup';
    const group: TdObject = { '@type': basic ? 'basicGroup' : 'supergroup', id: peerId, member_count: 3, is_active: true, upgraded_to_supergroup_id: 0,
      is_channel: asObject(this.chats.get(chatId)?.type).is_channel === true, is_forum: false, is_direct_messages_group: false, paid_message_star_count: 0,
      status: creator ? { '@type': 'chatMemberStatusCreator', is_member: true, is_anonymous: false } :
        { '@type': 'chatMemberStatusMember', member_until_date: 0 } };
    if (!basic) group.verification_status = { '@type': 'verificationStatus', is_verified: chatId === 5 || chatId === 10, is_scam: chatId === 10, is_fake: chatId === 10 };
    this.groups.set(peerId, group);
    this.members.set(peerId, [1000, 1001, 1002].map(id => ({ '@type': 'chatMember', member_id: { '@type': 'messageSenderUser', user_id: id },
      status: id === 1000 && creator ? { '@type': 'chatMemberStatusCreator', is_member: true } :
        { '@type': 'chatMemberStatusMember', member_until_date: 0 } })));
    this.descriptions.set(peerId, '本地群聊演示：成员、提及、资料与权限操作不会发送到 Telegram。');
  }
  listChats(list: string = 'chatListMain'): TdObject[] { return Array.from(this.chats.values()).filter(chat => Array.isArray(chat.positions) &&
    (chat.positions as TdObject[]).some(position => asObject(position.list)['@type'] === list && position.order !== '0'))
    .map(chat => ({ ...chat, block_list: this.chatBlock(chat), has_protected_content: chat.id === 5, notification_settings: chat.notification_settings || this.defaultNotifications() })); }
  private chatBlock(chat: TdObject): unknown {
    const type = asObject(chat.type), key = type['@type'] === 'chatTypePrivate' ? `user:${numberValue(type.user_id)}` : `chat:${numberValue(chat.id)}`;
    return this.blocks.get(key) === 'main' ? { '@type': 'blockListMain' } : this.blocks.get(key) === 'stories' ? { '@type': 'blockListStories' } : null;
  }
  protectedContent(chatId: number): boolean { return chatId === 5 || asObject(this.chats.get(chatId)?.type)['@type'] === 'chatTypeSecret'; }
  forumManagementAllowed(chatId: number): boolean {
    const status = asObject(this.groups.get(chatId * 10)?.status);
    return chatId === 11 && (status['@type'] === 'chatMemberStatusCreator' && status.is_member === true || status['@type'] === 'chatMemberStatusAdministrator' && asObject(status.rights).can_manage_topics === true);
  }
  rememberMessage(chatId: number, message: TdObject): void {
    const chat = this.chats.get(chatId); if (chat) this.chats.set(chatId, { ...chat, last_message: message });
  }
  rememberReplyKeyboard(chatId: number, messageId: number): void {
    const chat = this.chats.get(chatId);
    if (chat) chat.reply_markup_message_id = messageId;
  }
  positions(chatId: number): unknown[] { return (this.chats.get(chatId)?.positions as unknown[]) || []; }
  unreadCount(chatId: number): number { return numberValue(this.chats.get(chatId)?.unread_count); }
  folderState(chatId:number):DemoFolderState{
    const chat=asObject(this.chats.get(chatId)),settings=asObject(chat.notification_settings);
    return {muted:settings.use_default_mute_for===false&&numberValue(settings.mute_for)>0,unread:numberValue(chat.unread_count)>0||chat.is_marked_as_unread===true,
      archived:((chat.positions as TdObject[])||[]).some(position=>asObject(position.list)['@type']==='chatListArchive'&&String(position.order)!=='0'),mentioned:numberValue(chat.unread_mention_count)>0,
      listed:((chat.positions as TdObject[])||[]).some(position=>['chatListMain','chatListArchive'].includes(asObject(position.list)['@type'])&&String(position.order)!=='0')};
  }
  messagePinAllowed(chatId: number): boolean { return this.chats.has(chatId) && chatId !== 3 && chatId !== 5; }
  isPrivateChat(chatId: number): boolean { return asObject(this.chats.get(chatId)?.type)['@type'] === 'chatTypePrivate'; }
  rememberUnread(chatId: number, count: number): void { const chat = this.chats.get(chatId); if (chat) chat.unread_count = count; }
  clearHistory(chatId: number, remove: boolean, revoke: boolean, emit: (update: TdObject) => void): boolean {
    const chat = this.chats.get(chatId);
    if (!chat || !(revoke ? chat.can_be_deleted_for_all_users : chat.can_be_deleted_only_for_self)) return false;
    chat.last_message = null; chat.unread_count = 0;
    if (remove) {
      for (const position of (chat.positions as TdObject[]) || []) emit({ '@type': 'updateChatPosition', chat_id: chatId, position: { ...position, order: '0', is_pinned: false } });
      chat.positions = []; this.pinOrders.delete(chatId); this.archiveOrders.delete(chatId);
    }
    return true;
  }
  rememberDraft(chatId: number, draft: unknown): TdObject | undefined {
    const chat = this.chats.get(chatId);
    if (!chat) return undefined;
    const updated = { ...chat, draft_message: draft };
    this.chats.set(chatId, updated);
    return updated;
  }
  updates(emit: (update: TdObject) => void): void {
    this.users.forEach(user => emit({ '@type': 'updateUser', user }));
    this.groups.forEach(group => emit({ '@type': group['@type'] === 'basicGroup' ? 'updateBasicGroup' : 'updateSupergroup',
      [group['@type'] === 'basicGroup' ? 'basic_group' : 'supergroup']: group }));
  }
  private full(peerId: number): TdObject {
    const basic = this.groups.get(peerId)?.['@type'] === 'basicGroup';
    return { '@type': basic ? 'basicGroupFullInfo' : 'supergroupFullInfo', description: this.descriptions.get(peerId) || '',
      members: this.members.get(peerId) || [], member_count: (this.members.get(peerId) || []).length, can_get_members: true,
      linked_chat_id: this.linkedChats.get(peerId / 10) || 0, is_all_history_available: true,
      invite_link: { '@type': 'chatInviteLink', invite_link: 'https://t.me/+harmogram-demo' } };
  }
  private privateChat(userId: number, inList: boolean = true): TdObject {
    const id = 10000 + userId;
    const existing = Array.from(this.chats.values()).find(chat => asObject(chat.type)['@type'] === 'chatTypePrivate' && asObject(chat.type).user_id === userId);
    if (existing) {
      existing.block_list = this.chatBlock(existing);
      if (inList && !(existing.positions as unknown[])?.length) { existing.positions = [{ list: { '@type': 'chatListMain' }, order: '9907199254740999', is_pinned: false }]; }
      return existing;
    }
    const user = this.users.get(userId);
    if (!user) return this.error('联系人不存在');
    const chat: TdObject = { '@type': 'chat', id, title: `${textValue(user.first_name)} ${textValue(user.last_name)}`.trim(),
      type: { '@type': 'chatTypePrivate', user_id: userId }, permissions: this.permissions(), unread_count: 0,
      can_be_deleted_only_for_self: true, can_be_deleted_for_all_users: true,
      notification_settings: this.defaultNotifications(),
      positions: inList ? [{ list: { '@type': 'chatListMain' }, order: '9907199254740999', is_pinned: false }] : [] };
    chat.block_list = this.chatBlock(chat); this.chats.set(id, chat); return chat;
  }
  private error(message: string): TdObject { return { '@type': 'error', code: 400, message }; }
  private addForumEvent(chatId: number, action: string, userId: number = 1000, fields: { [key: string]: unknown } = {}): void {
    if (chatId !== 11) return;
    this.eventSequence++;
    this.forumEvents.unshift({ '@type': 'chatEvent', id: this.eventSequence.toString(), date: Math.floor(Date.now() / 1000),
      member_id: { '@type': 'messageSenderUser', user_id: userId }, action: { ...fields, '@type': action } });
  }
  handle(request: TdObject, emit: (update: TdObject) => void): TdObject | undefined {
    const chatId = numberValue(request.chat_id);
    const known = this.chats.get(chatId); if (known) { if (!known.notification_settings) known.notification_settings = this.defaultNotifications(); known.has_protected_content = this.protectedContent(chatId); known.block_list = this.chatBlock(known); }
    const peerId = numberValue(request.basic_group_id || request.supergroup_id) || chatId * 10;
    switch (request['@type']) {
      case 'createNewSecretChat': {
        const userId = numberValue(request.user_id), user = this.users.get(userId);
        if (userId === 1000 || !user || asObject(user.type)['@type'] !== 'userTypeRegular') return this.error('无法创建合成秘密聊天');
        const id = ++this.nextChat, secretId = id + 1000;
        const secret: TdObject = { '@type': 'secretChat', id: secretId, user_id: userId, state: { '@type': 'secretChatStateReady' }, is_outbound: true,
          key_hash: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', layer: 144 };
        this.secrets.set(secretId, secret); emit({ '@type': 'updateSecretChat', secret_chat: secret });
        const chat: TdObject = { '@type': 'chat', id, title: `秘密聊天 · ${textValue(user.first_name)} · 演示`, type: { '@type': 'chatTypeSecret', secret_chat_id: secretId, user_id: userId },
          has_protected_content: true, permissions: this.permissions(), message_auto_delete_time: 0, unread_count: 0, positions: [{ list: { '@type': 'chatListMain' }, order: `990719925474${id}`, is_pinned: false }],
          notification_settings: this.defaultNotifications(), can_be_deleted_only_for_self: true, can_be_deleted_for_all_users: false };
        this.chats.set(id, chat); emit({ '@type': 'updateNewChat', chat }); return chat;
      }
      case 'getSecretChat': return this.secrets.get(numberValue(request.secret_chat_id)) || this.error('合成秘密聊天不存在');
      case 'closeSecretChat': {
        const secret = this.secrets.get(numberValue(request.secret_chat_id)); if (!secret) return this.error('合成秘密聊天不存在');
        secret.state = { '@type': 'secretChatStateClosed' }; emit({ '@type': 'updateSecretChat', secret_chat: secret }); return { '@type': 'ok' };
      }
      case 'setChatMessageAutoDeleteTime': {
        const chat = this.chats.get(chatId);
        if (!chat || asObject(chat.type)['@type'] !== 'chatTypeSecret') return this.error('此合成会话不支持自动销毁设置');
        chat.message_auto_delete_time = request.message_auto_delete_time;
        emit({ '@type': 'updateChatMessageAutoDeleteTime', chat_id: chatId, message_auto_delete_time: request.message_auto_delete_time }); return { '@type': 'ok' };
      }
      case 'getMe': return this.users.get(1000);
      case 'sendPhoneNumberCode': {
        if (asObject(request.type)['@type'] !== 'phoneNumberCodeTypeChange' || typeof request.phone_number !== 'string' ||
          !/^\+[1-9]\d{5,14}$/.test(request.phone_number)) return this.error('无效的换绑号码');
        this.changingPhone = request.phone_number;
        return { '@type': 'authenticationCodeInfo', phone_number: this.changingPhone,
          type: { '@type': 'authenticationCodeTypeSms', length: 5 }, next_type: { '@type': 'authenticationCodeTypeCall', length: 5 }, timeout: 30 };
      }
      case 'resendPhoneNumberCode':
        if (!this.changingPhone) return this.error('尚未请求换绑');
        return { '@type': 'authenticationCodeInfo', phone_number: this.changingPhone,
          type: { '@type': 'authenticationCodeTypeCall', length: 5 }, next_type: null, timeout: 0 };
      case 'checkPhoneNumberCode': {
        if (!this.changingPhone || request.code !== '24680') return this.error('验证码错误');
        const user = this.users.get(1000)!;
        user.phone_number = this.changingPhone.slice(1); this.changingPhone = '';
        emit({ '@type': 'updateUser', user }); return { '@type': 'ok' };
      }
      case 'getOption': return request.name === 'bio_length_max' ? { '@type': 'optionValueInteger', value: '70' } : request.name === 'poll_answer_count_max' ? { '@type': 'optionValueInteger', value: '10' } : undefined;
      case 'getUserFullInfo': return this.users.has(numberValue(request.user_id)) ? { '@type': 'userFullInfo', outgoing_paid_message_star_count: 0, block_list: this.blocks.get(`user:${numberValue(request.user_id)}`) === 'main' ? { '@type': 'blockListMain' } : null,
        bot_info: request.user_id === 6100 ? { '@type': 'botInfo', commands: [
          { '@type': 'botCommand', command: 'start', description: '开始离线合成样例', is_ephemeral: false },
          { '@type': 'botCommand', command: 'help', description: '查看合成帮助', is_ephemeral: false },
          { '@type': 'botCommand', command: 'ask', description: '临时消息命令样例 · 未支持', is_ephemeral: true }] } : null,
        bio: { '@type': 'formattedText', text: this.bios.get(numberValue(request.user_id)) || '', entities: [] },
        birthdate: request.user_id === 1001 ? { '@type': 'birthdate', day: 29, month: 2, year: 2000 } : request.user_id === 1003 ? { '@type': 'birthdate', day: 18, month: 8, year: 0 } : null,
        bot_verification: request.user_id === 1001 ? { '@type': 'botVerification', bot_user_id: 9001, icon_custom_emoji_id: '9007199254740993',
          custom_description: { '@type': 'formattedText', text: '离线合成的第三方验证说明', entities: [] } } : null } : this.error('用户不存在');
      case 'getBlockedMessageSenders': {
        const kind = asObject(request.block_list)['@type'] === 'blockListMain' ? 'main' : 'stories';
        const senders = Array.from(this.blocks.entries()).filter(([, value]) => value === kind).map(([key]) => {
          const [kind, value] = key.split(':'); return kind === 'user' ? { '@type': 'messageSenderUser', user_id: Number(value) } : { '@type': 'messageSenderChat', chat_id: Number(value) };
        });
        return { '@type': 'messageSenders', total_count: senders.length, senders: senders.slice(numberValue(request.offset), numberValue(request.offset) + numberValue(request.limit, 40)) };
      }
      case 'setMessageSenderBlockList': {
        const sender = asObject(request.sender_id), user = sender['@type'] === 'messageSenderUser', id = numberValue(user ? sender.user_id : sender.chat_id);
        const target = user ? this.privateChat(id, false) : this.chats.get(id);
        if (!id || user && (id === 1000 || !this.users.has(id)) || !user && asObject(target?.type)['@type'] !== 'chatTypeSupergroup') return this.error('演示屏蔽对象无效');
        const type = asObject(request.block_list)['@type'];
        if (request.block_list !== null && !['blockListMain', 'blockListStories'].includes(type)) return this.error('演示屏蔽列表无效');
        const key = `${user ? 'user' : 'chat'}:${id}`;
        if (request.block_list === null) this.blocks.delete(key); else this.blocks.set(key, type === 'blockListMain' ? 'main' : 'stories');
        if (target) { target.block_list = request.block_list; emit({ '@type': 'updateChatBlockList', chat_id: target.id, block_list: request.block_list }); }
        return { '@type': 'ok' };
      }
      case 'setName': {
        const user = { ...this.users.get(1000)!, first_name: textValue(request.first_name), last_name: textValue(request.last_name) };
        this.users.set(1000, user); emit({ '@type': 'updateUser', user }); return { '@type': 'ok' };
      }
      case 'setBio': {
        const bio = textValue(request.bio); if (Array.from(bio).length > 70 || /[\r\n]/.test(bio)) return this.error('演示简介无效');
        this.bios.set(1000, bio); emit({ '@type': 'updateUserFullInfo', user_id: 1000, user_full_info: { '@type': 'userFullInfo', bio: { '@type': 'formattedText', text: bio, entities: [] } } }); return { '@type': 'ok' };
      }
      case 'checkChatUsername': {
        const username = textValue(request.username).toLowerCase();
        if (username === 'collectible_demo') return { '@type': 'checkChatUsernameResultUsernamePurchasable' };
        const occupied = Array.from(this.users.values()).some(user => numberValue(user.id) !== 1000 && ((asObject(user.usernames).active_usernames as string[]) || []).some(name => name.toLowerCase() === username));
        return { '@type': occupied ? 'checkChatUsernameResultUsernameOccupied' : 'checkChatUsernameResultOk' };
      }
      case 'setUsername': {
        const name = textValue(request.username), user = this.users.get(1000)!, names = asObject(user.usernames), old = textValue(names.editable_username);
        if (Array.from(this.users.values()).some(other => other.id !== 1000 && ((asObject(other.usernames).active_usernames as string[]) || []).some(value => value.toLowerCase() === name.toLowerCase()))) return this.error('演示用户名已占用');
        const others = ((names.active_usernames as string[]) || []).filter(value => value.toLowerCase() !== old.toLowerCase());
        if (!name && (others.length || ((names.disabled_usernames as string[]) || []).length)) return this.error('演示用户名不能移除');
        const updated = { ...user, usernames: { ...names, editable_username: name, active_usernames: name ? [name, ...others] : others } };
        this.users.set(1000, updated); emit({ '@type': 'updateUser', user: updated }); return { '@type': 'ok' };
      }
      case 'getUser': {
        const user = this.users.get(numberValue(request.user_id));
        return user ? numberValue(request.user_id) === 1002 ? { ...user, status: { '@type': 'userStatusOnline', expires: Math.floor(Date.now() / 1000) + 12 } } : user : this.error('用户不存在');
      }
      case 'getChat': return chatId === -99 ? { '@type': 'chat', id: -99, title: '频道管理员 · 演示',
        type: { '@type': 'chatTypeSupergroup', supergroup_id: 99, is_channel: true }, has_protected_content: false, permissions: this.permissions(false), positions: [] } :
        this.chats.get(chatId) || this.error('会话不存在');
      case 'getBasicGroup': case 'getSupergroup': return this.groups.get(peerId) || this.error('群不存在');
      case 'createBasicGroupChat': case 'createSupergroupChat': {
        const basic = request['@type'] === 'createBasicGroupChat';
        return Array.from(this.chats.values()).find(chat => asObject(chat.type)['@type'] === (basic ? 'chatTypeBasicGroup' : 'chatTypeSupergroup') &&
          numberValue(asObject(chat.type)[basic ? 'basic_group_id' : 'supergroup_id']) === peerId) || this.error('群不存在');
      }
      case 'getBasicGroupFullInfo': case 'getSupergroupFullInfo': return this.full(peerId);
      case 'searchChatMembers': {
        const query = textValue(request.query).toLowerCase(), values = (this.members.get(chatId * 10) || []).filter(member => {
          const user = this.users.get(numberValue(asObject(member.member_id).user_id));
          return !query || `${textValue(user?.first_name)} ${textValue(user?.last_name)} ${JSON.stringify(asObject(user?.usernames).active_usernames || [])}`.toLowerCase().includes(query);
        });
        return { '@type': 'chatMembers', total_count: values.length, members: values.slice(0, Math.min(40, numberValue(request.limit, 40))) };
      }
      case 'getSupergroupMembers': {
        const query = textValue(asObject(request.filter).query).toLowerCase();
        const values = (this.members.get(peerId) || []).filter(member => {
          const user = this.users.get(numberValue(asObject(member.member_id).user_id));
          return !query || JSON.stringify(user).toLowerCase().includes(query);
        });
        const offset = numberValue(request.offset);
        return { '@type': 'chatMembers', total_count: values.length, members: values.slice(offset, offset + numberValue(request.limit, 40)) };
      }
      case 'getContacts': return { '@type': 'users', total_count: this.users.size,
        user_ids: Array.from(this.users.values()).filter(user => user.is_contact === true).map(user => user.id) };
      case 'getInternalLinkType': {
        const link = textValue(request.link);
        if (isMessageDeepLink(link)) return { '@type': 'internalLinkTypeMessage', url: link };
        if (/contact[/ ?]/.test(link)) return { '@type': 'internalLinkTypeUserToken', token: link.includes('demo-alice') ? 'demo-alice' :
          link.includes('harmogram-me-demo') ? 'harmogram-me-demo' : 'expired' };
        if (/login[/?]/.test(link)) return { '@type': 'internalLinkTypeQrCodeAuthentication' };
        if (/t\.me\/[+](\d{6,15})(?:\?|$)/.test(link)) return { '@type': 'internalLinkTypeUserPhoneNumber', phone_number: '+8613800000000' };
        if (/\+harmogram-demo|joinchat\/harmogram-demo|invite=harmogram-demo/.test(link)) {
          return { '@type': 'internalLinkTypeChatInvite', invite_link: 'https://t.me/+harmogram-demo' };
        }
        const username = link.match(/(?:t\.me\/|domain=)([A-Za-z0-9_]+)/)?.[1];
        return username ? { '@type': 'internalLinkTypePublicChat', chat_username: username } : this.error('演示仅识别内置链接');
      }
      case 'toggleChatIsPinned': {
        const chat = this.chats.get(chatId), positions = chat?.positions as TdObject[] | undefined;
        const list = asObject(request.chat_list)['@type'];
        if (!['chatListMain', 'chatListArchive'].includes(list) || !chat || !positions?.length) return this.error('演示会话不在列表');
        const old = positions.find(value => asObject(value.list)['@type'] === list);
        if (!old) return this.error('演示会话不在主列表');
        const pinned = request.is_pinned === true;
        if (pinned && old.is_pinned !== true) this.pinOrders.set(chatId, textValue(old.order));
        const order = pinned ? `9999999999999${(++this.pinSequence).toString().padStart(4, '0')}` : this.pinOrders.get(chatId) || textValue(old.order);
        const position = { '@type': 'chatPosition', list: { '@type': list }, order, is_pinned: pinned };
        chat.positions = [position]; emit({ '@type': 'updateChatPosition', chat_id: chatId, position }); return { '@type': 'ok' };
      }
      case 'getChatListsToAddChat': return { '@type': 'chatLists', chat_lists: chatId === 1 ? [] : [{ '@type': 'chatListMain' }, { '@type': 'chatListArchive' }] };
      case 'addChatToList': {
        const chat = this.chats.get(chatId), target = asObject(request.chat_list)['@type'];
        if (!chat || chatId === 1 || !['chatListMain', 'chatListArchive'].includes(target)) return this.error('演示不允许移动此会话');
        const old = (chat.positions as TdObject[])[0];
        if (old && asObject(old.list)['@type'] === target) return { '@type': 'ok' };
        if (target === 'chatListArchive') this.archiveOrders.set(chatId, this.pinOrders.get(chatId) || (old?.is_pinned ? `900719925474099${9-chatId+1}` : textValue(old?.order)));
        this.pinOrders.delete(chatId);
        if (old) emit({ '@type': 'updateChatPosition', chat_id: chatId, position: { ...old, order: '0', is_pinned: false } });
        const position = { '@type': 'chatPosition', list: { '@type': target }, order: target === 'chatListMain' ? this.archiveOrders.get(chatId) || '9007199254740000' : `9907199254740${(++this.pinSequence).toString().padStart(3,'0')}`, is_pinned: false };
        chat.positions = [position]; emit({ '@type': 'updateChatPosition', chat_id: chatId, position }); return { '@type': 'ok' };
      }
      case 'toggleChatIsMarkedAsUnread': {
        const chat = this.chats.get(chatId); if (!chat) return this.error('演示会话不存在');
        chat.is_marked_as_unread = request.is_marked_as_unread === true;
        emit({ '@type': 'updateChatIsMarkedAsUnread', chat_id: chatId, is_marked_as_unread: chat.is_marked_as_unread });
        return { '@type': 'ok' };
      }
      case 'setChatNotificationSettings': {
        const chat = this.chats.get(chatId); if (!chat) return this.error('演示会话不存在');
        chat.notification_settings = { ...asObject(request.notification_settings) };
        emit({ '@type': 'updateChatNotificationSettings', chat_id: chatId, notification_settings: chat.notification_settings });
        return { '@type': 'ok' };
      }
      case 'searchUserByToken': return request.token === 'demo-alice' ? this.users.get(1001) :
        request.token === 'harmogram-me-demo' ? this.users.get(1000) : this.error('二维码已过期');
      case 'searchUserByPhoneNumber': return this.users.get(1001);
      case 'searchPublicChat': {
        const username = textValue(request.username);
        if (username === 'harmogram_demo') return this.chats.get(2);
        const user = Array.from(this.users.values()).find(user =>
          (asObject(user.usernames).active_usernames as string[])?.includes(username));
        return user ? this.privateChat(numberValue(user.id)) : this.error('用户名不存在');
      }
      case 'searchChats': {
        const query = textValue(request.query).toLowerCase();
        const chats = this.listChats().filter(chat => {
          const user = this.users.get(numberValue(asObject(chat.type).user_id));
          return `${textValue(chat.title)} ${JSON.stringify(user?.usernames || '')}`.toLowerCase().includes(query);
        });
        return { '@type': 'chats', total_count: chats.length, chat_ids: chats.slice(0, numberValue(request.limit, 40)).map(chat => chat.id) };
      }
      case 'searchPublicChats': {
        const query = textValue(request.query).toLowerCase();
        const chats = [this.chats.get(6)!, this.chats.get(7)!].filter(chat =>
          !(chat.positions as unknown[])?.length && textValue(chat.title).toLowerCase().includes(query));
        for (const user of this.users.values()) {
          if (user.is_contact !== true && `${textValue(user.first_name)} ${textValue(user.last_name)} ${JSON.stringify(user.usernames)}`.toLowerCase().includes(query)) {
            const chat = this.privateChat(numberValue(user.id), false);
            if (!(chat.positions as unknown[])?.length) chats.push(chat);
          }
        }
        return { '@type': 'chats', total_count: chats.length, chat_ids: chats.map(chat => chat.id) };
      }
      case 'addContact': {
        const userId = numberValue(request.user_id);
        const old = this.users.get(userId);
        if (!old) return this.error('联系人不存在');
        const contact = asObject(request.contact);
        const user = { ...old, first_name: textValue(contact.first_name), last_name: textValue(contact.last_name), is_contact: true };
        this.users.set(userId, user); emit({ '@type': 'updateUser', user }); return { '@type': 'ok' };
      }
      case 'createPrivateChat': return this.privateChat(numberValue(request.user_id), request.force === true);
      case 'getUserLink': return { '@type': 'userLink', url: 'https://t.me/contact/harmogram-me-demo', expires_in: 300 };
      case 'checkChatInviteLink': return { '@type': 'chatInviteLinkInfo', chat_id: 2, title: this.chats.get(2)?.title,
        description: '演示邀请：确认后打开本地群聊', member_count: 3, creates_join_request: false, subscription_info: null };
      case 'joinChatByInviteLink': return { '@type': 'chatJoinResultSuccess', chat_id: 2 };
      case 'joinChat': {
        const chat = this.chats.get(chatId); if (!chat) return this.error('会话不存在');
        chat.positions = [{ list: { '@type': 'chatListMain' }, order: '9907199254740999', is_pinned: false }];
        const group = this.groups.get(peerId);
        if (group) this.groups.set(peerId, { ...group, status: { '@type': 'chatMemberStatusMember', member_until_date: 0 } });
        emit({ '@type': 'updateNewChat', chat }); this.updates(emit);
        return { '@type': 'chatJoinResultSuccess', chat_id: chatId };
      }
      case 'createNewBasicGroupChat': {
        const id = ++this.nextChat;
        const chat: TdObject = { '@type': 'chat', id, title: textValue(request.title), type: { '@type': 'chatTypeBasicGroup', basic_group_id: id * 10 },
          permissions: this.permissions(), unread_count: 0, notification_settings: this.defaultNotifications(),
          positions: [{ list: { '@type': 'chatListMain' }, order: `990719925474${id}`, is_pinned: false }] };
        this.chats.set(id, chat); this.addGroup(id, true);
        this.members.set(id * 10, [1000, ...(request.user_ids as number[])].filter(userId => userId !== 1003).map(userId => ({ '@type': 'chatMember',
          member_id: { '@type': 'messageSenderUser', user_id: userId }, status: userId === 1000 ? { '@type': 'chatMemberStatusCreator', is_member: true } :
            { '@type': 'chatMemberStatusMember', member_until_date: 0 } })));
        this.groups.set(id * 10, { ...this.groups.get(id * 10)!, member_count: this.members.get(id * 10)!.length });
        emit({ '@type': 'updateNewChat', chat }); this.updates(emit);
        return { '@type': 'createdBasicGroupChat', chat_id: id, failed_to_add_members: { '@type': 'failedToAddMembers',
          failed_to_add_members: (request.user_ids as number[]).includes(1003) ? [{ '@type': 'failedToAddMember', user_id: 1003 }] : [] } };
      }
      case 'createNewSupergroupChat': {
        if (request.is_channel !== true || request.is_forum !== false) return this.error('演示仅支持创建频道');
        const id = ++this.nextChat;
        const chat: TdObject = { '@type': 'chat', id, title: textValue(request.title),
          type: { '@type': 'chatTypeSupergroup', supergroup_id: id * 10, is_channel: true }, permissions: this.permissions(),
          unread_count: 0, notification_settings: this.defaultNotifications(),
          positions: [{ list: { '@type': 'chatListMain' }, order: `990719925474${id}`, is_pinned: false }] };
        this.chats.set(id, chat); this.addGroup(id, true);
        this.members.set(id * 10, (this.members.get(id * 10) || []).slice(0, 1));
        this.groups.get(id * 10)!.member_count = 1;
        this.descriptions.set(id * 10, textValue(request.description));
        emit({ '@type': 'updateNewChat', chat }); this.updates(emit);
        return chat;
      }
      case 'checkChatUsername': {
        const occupied = Array.from(this.groups.values()).some(group => textValue(asObject(group.usernames).editable_username).toLowerCase() === textValue(request.username).toLowerCase());
        return { '@type': occupied ? 'checkChatUsernameResultUsernameOccupied' : 'checkChatUsernameResultOk' };
      }
      case 'setSupergroupUsername': {
        const group = this.groups.get(peerId);
        if (!group || group.is_channel !== true || asObject(group.status)['@type'] !== 'chatMemberStatusCreator') return this.error('无法修改频道用户名');
        const username = textValue(request.username);
        group.usernames = { '@type': 'usernames', active_usernames: username ? [username] : [], disabled_usernames: [], editable_username: username };
        this.updates(emit); return { '@type': 'ok' };
      }
      case 'getSuitableDiscussionChats': return { '@type': 'chats', total_count: 1, chat_ids: [11] };
      case 'setChatDiscussionGroup': {
        const group = this.groups.get(peerId), target = numberValue(request.discussion_chat_id);
        if (!group || group.is_channel !== true || asObject(group.status)['@type'] !== 'chatMemberStatusCreator' || (target && (target !== 11 || this.linkedChats.has(target)))) return this.error('无法关联讨论组');
        const former = this.linkedChats.get(chatId);
        if (former) { this.linkedChats.delete(former); this.linkedChats.delete(chatId); }
        if (target) { this.linkedChats.set(chatId, target); this.linkedChats.set(target, chatId); }
        return { '@type': 'ok' };
      }
      case 'setChatTitle': {
        const chat = this.chats.get(chatId); if (!chat) return this.error('群不存在');
        this.addForumEvent(chatId, 'chatEventTitleChanged', 1000, { old_title: chat.title, new_title: request.title });
        this.chats.set(chatId, { ...chat, title: textValue(request.title) }); emit({ '@type': 'updateChatTitle', chat_id: chatId, title: request.title });
        return { '@type': 'ok' };
      }
      case 'setChatDescription':
        this.addForumEvent(chatId, 'chatEventDescriptionChanged', 1000, { old_description: this.descriptions.get(peerId) || '', new_description: request.description });
        this.descriptions.set(peerId, textValue(request.description)); return { '@type': 'ok' };
      case 'setChatPermissions': {
        const chat = this.chats.get(chatId); if (!chat) return this.error('群不存在');
        this.addForumEvent(chatId, 'chatEventPermissionsChanged', 1000, { old_permissions: chat.permissions, new_permissions: request.permissions });
        this.chats.set(chatId, { ...chat, permissions: request.permissions });
        emit({ '@type': 'updateChatPermissions', chat_id: chatId, permissions: request.permissions }); return { '@type': 'ok' };
      }
      case 'addChatMember':
      case 'addChatMembers': {
        const ids = request['@type'] === 'addChatMember' ? [numberValue(request.user_id)] : request.user_ids as number[];
        const members = this.members.get(peerId) || [];
        for (const userId of ids) if (userId !== 1003 && !members.some(member => asObject(member.member_id).user_id === userId)) {
          members.push({ '@type': 'chatMember', member_id: { '@type': 'messageSenderUser', user_id: userId }, status: { '@type': 'chatMemberStatusMember' } });
        }
        this.members.set(peerId, members); this.groups.set(peerId, { ...this.groups.get(peerId)!, member_count: members.length });
        this.updates(emit); return { '@type': 'failedToAddMembers', failed_to_add_members: ids.includes(1003) ? [{ user_id: 1003 }] : [] };
      }
      case 'createChatInviteLink': return { '@type': 'chatInviteLink', invite_link: 'https://t.me/+harmogram-demo' };
      case 'getChatEventLog': {
        const operator = asObject(this.groups.get(peerId)?.status);
        if (chatId !== 11 || operator['@type'] !== 'chatMemberStatusCreator') return this.error('无法查看管理日志');
        const from = textValue(request.from_event_id), query = textValue(request.query).toLowerCase(), filters = asObject(request.filters), users = Array.isArray(request.user_ids) ? request.user_ids : [];
        if (!/^(0|[1-9][0-9]{0,18})$/.test(from)) return this.error('合成日志位置无效');
        const events = this.forumEvents.filter(event => {
          if (from !== '0' && BigInt(String(event.id)) >= BigInt(from) || users.length && !users.includes(asObject(event.member_id).user_id)) return false;
          const action = asObject(event.action), category = groupEventCategory(action['@type']);
          if (request.filters != null) {
            if (category === 'other') return false;
            const flags = eventFilters({ query: '', categories: [category], userIds: [] })!;
            if (!Object.keys(flags).some(key => key !== '@type' && flags[key] === true && filters[key] === true)) return false;
          }
          const detail = groupEventDetails(action, (_kind, id) => textValue(this.users.get(id)?.first_name) || `会话 ${id}`);
          return !query || [groupEventLabel(action['@type']), ...detail].join(' ').toLowerCase().includes(query);
        });
        return { '@type': 'chatEvents', events: events.slice(0, numberValue(request.limit)) };
      }
      case 'getChatJoinRequests':
      case 'processChatJoinRequest': {
        const group = this.groups.get(peerId);
        const status = asObject(group?.status);
        if (!group || group.is_active === false || !(status['@type'] === 'chatMemberStatusCreator' && status.is_member === true ||
          status['@type'] === 'chatMemberStatusAdministrator' && asObject(status.rights).can_invite_users === true)) {
          return this.error('没有审核权限');
        }
        const rows = this.joinRequests.get(chatId) || [];
        if (request['@type'] === 'getChatJoinRequests') {
          const cursor = asObject(request.offset_request);
          const offset = request.offset_request === null ? 0 : rows.findIndex(row => row.user_id === cursor.user_id && row.date === cursor.date) + 1;
          return { '@type': 'chatJoinRequests', total_count: rows.length, requests: offset || request.offset_request === null ? rows.slice(offset, offset + numberValue(request.limit)) : [] };
        }
        const userId = request.user_id;
        if (typeof request.approve !== 'boolean' || !rows.some(row => row.user_id === userId)) return this.error('申请已处理');
        this.joinRequests.set(chatId, rows.filter(row => row.user_id !== userId));
        if (request.approve) {
          const members = this.members.get(peerId) || [];
          members.push({ '@type': 'chatMember', member_id: { '@type': 'messageSenderUser', user_id: userId }, status: { '@type': 'chatMemberStatusMember' } });
          this.members.set(peerId, members);
          group.member_count = members.length;
          this.addForumEvent(chatId, 'chatEventMemberJoinedByRequest', numberValue(userId), { approver_user_id: 1000 });
          this.updates(emit);
        }
        return { '@type': 'ok' };
      }
      case 'getChatMember': return (this.members.get(peerId) || []).find(member => asObject(member.member_id).user_id === asObject(request.member_id).user_id) || this.error('成员不存在');
      case 'setChatMemberStatus': {
        const id = numberValue(asObject(request.member_id).user_id);
        const status = asObject(request.status);
        if (status['@type'] === 'chatMemberStatusAdministrator' || status['@type'] === 'chatMemberStatusMember') {
          const operator = asObject(this.groups.get(peerId)?.status);
          const member = this.members.get(peerId)?.find(item => asObject(item.member_id).user_id === id);
          if (operator['@type'] !== 'chatMemberStatusCreator' || id === 1000 || !member) return this.error('当前无法变更管理员');
          const old = member.status;
          member.status = status;
          this.addForumEvent(chatId, 'chatEventMemberPromoted', 1000, { user_id: id, old_status: old, new_status: status });
          this.updates(emit);
          return { '@type': 'ok' };
        }
        this.members.set(peerId, (this.members.get(peerId) || []).filter(member => asObject(member.member_id).user_id !== id));
        this.groups.set(peerId, { ...this.groups.get(peerId)!, member_count: this.members.get(peerId)!.length }); this.updates(emit);
        return { '@type': 'ok' };
      }
      case 'leaveChat': {
        const group = this.groups.get(peerId); if (group) this.groups.set(peerId, { ...group, status: { '@type': 'chatMemberStatusLeft' } });
        this.updates(emit); return { '@type': 'ok' };
      }
      default: return undefined;
    }
  }
}
