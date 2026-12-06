import { asObject, decodeMessage, decodeFile, messageText, numberValue, textValue, applyMessageContent } from './Models';
import type { ChatSummary, MessageSummary, MediaFile, MediaSummary, StoreChange, TdObject } from './Models';
import { decodeUser } from './SocialModels';
import type { UserSummary } from './SocialModels';
import { decodeNotificationSettings } from './ChatNotifications';
import { decodeReactions } from './ReactionModels';
import type { ReactionState } from './ReactionModels';
import { blockListKind } from './BlockModels';
import { chatPhotoFile } from './ChatPhoto';
import { PollCache } from './PollModels';
import { isScheduledMessage } from './MessageSchedule';
import type { PollSummary } from './PollModels';

interface MessageWindow {
  messages: Map<number, MessageSummary>;
  revisions: Map<number, number>;
  edits: Map<number, unknown>;
  deleted: Set<number>;
  pins: Map<number, boolean>;
  reactions: Map<number, ReactionState>;
}

// chatPosition.order is int64 encoded as a decimal string. Never round it through Number.
export function compareOrder(left: string, right: string): number {
  const a = /^\d+$/.test(left) ? left.replace(/^0+(?=\d)/, '') : '0';
  const b = /^\d+$/.test(right) ? right.replace(/^0+(?=\d)/, '') : '0';
  if (a.length !== b.length) return a.length > b.length ? -1 : 1;
  return a === b ? 0 : a > b ? -1 : 1;
}

export class ChatStore {
  readonly polls: PollCache = new PollCache();
  private chats = new Map<number, ChatSummary>();
  private windows = new Map<number, MessageWindow>();
  private listeners = new Set<(change: StoreChange) => void>();
  private protectionListeners = new Set<() => void>();
  private changedChats: boolean = false;
  private changedMessageChats = new Set<number>();
  private changedFiles = new Set<number>();
  private fileLeases = new Set<Set<number>>();
  private notificationTimer: ReturnType<typeof setTimeout> | undefined;
  private revision: number = 0;
  private files = new Map<number, MediaFile>();
  private fileRevisions = new Map<number, number>();
  private users = new Map<number, UserSummary>();
  private groups = new Map<string, TdObject>();
  private groupFull = new Map<string, TdObject>();
  private socialRevisions = new Map<string, number>();
  readonly maxMessages: number;
  readonly maxWindows: number;

  constructor(maxMessages: number = 300, maxWindows: number = 6) {
    this.maxMessages = maxMessages;
    this.maxWindows = maxWindows;
  }

  subscribe(listener: (change: StoreChange) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  currentRevision(): number { return this.revision; }
  subscribeProtection(listener: () => void): () => void { this.protectionListeners.add(listener); return () => { this.protectionListeners.delete(listener); }; }
  private protectionChanged(): void { this.protectionListeners.forEach(listener => listener()); }

  listChats(query: string = '', list: string = 'main'): ChatSummary[] {
    const needle = query.trim().toLocaleLowerCase();
    return Array.from(this.chats.values())
      .map(chat => list === 'archive' ? { ...chat, order: chat.archiveOrder || '0', isPinned: chat.archivePinned === true } : chat)
      .filter((chat) => chat.order !== '0' && (!needle || chat.title.toLocaleLowerCase().includes(needle)))
      .sort((a, b) => compareOrder(a.order, b.order) || b.id - a.id)
      .map((chat) => ({ ...chat, avatarPath: this.files.get(chat.avatarFileId || 0)?.completed ? this.files.get(chat.avatarFileId || 0)!.path : '', notificationSettings: chat.notificationSettings ? { ...chat.notificationSettings } : undefined, permissions: chat.permissions ? { ...chat.permissions } : undefined }));
  }

  getChat(id: number): ChatSummary | undefined {
    const chat = this.chats.get(id);
    return chat ? { ...chat, avatarPath: this.files.get(chat.avatarFileId || 0)?.completed ? this.files.get(chat.avatarFileId || 0)!.path : '', notificationSettings: chat.notificationSettings ? { ...chat.notificationSettings } : undefined, permissions: chat.permissions ? { ...chat.permissions } : undefined } : undefined;
  }

  getUser(id: number): UserSummary | undefined {
    const user = this.users.get(id);
    if (!user) return undefined;
    const photo = this.files.get(user.avatarFileId);
    return { ...user, avatarPath: photo?.completed ? photo.path : user.avatarPath };
  }
  getGroup(chatId: number): TdObject {
    const chat = this.chats.get(chatId);
    const key = `${chat?.kind}:${chat?.peerId}`;
    return JSON.parse(JSON.stringify({ '@type': '', ...this.groups.get(key), ...this.groupFull.get(key) })) as TdObject;
  }
  getGroupBase(chatId: number): TdObject {
    const chat = this.chats.get(chatId);
    return JSON.parse(JSON.stringify(this.groups.get(`${chat?.kind}:${chat?.peerId}`) || { '@type': '' })) as TdObject;
  }
  mergeChat(value: TdObject): void { this.apply({ '@type': 'updateNewChat', chat: value }); }
  private socialKey(update: TdObject): string {
    if (update['@type'] === 'updateUser') return `user:${numberValue(asObject(update.user).id)}`;
    if (update['@type'] === 'updateNewChat') return `chat:${numberValue(asObject(update.chat).id)}`;
    if (update['@type'] === 'updateChatPhoto') return `chat:${numberValue(update.chat_id)}`;
    if (update['@type'] === 'updateBasicGroup') return `group:${numberValue(asObject(update.basic_group).id)}`;
    if (update['@type'] === 'updateSupergroup') return `supergroup:${numberValue(asObject(update.supergroup).id)}`;
    if (update['@type'] === 'updateBasicGroupFullInfo') return `full-group:${numberValue(update.basic_group_id)}`;
    if (update['@type'] === 'updateSupergroupFullInfo') return `full-supergroup:${numberValue(update.supergroup_id)}`;
    return '';
  }
  applySocialSnapshot(update: TdObject, requestedAt: number): void {
    if ((this.socialRevisions.get(this.socialKey(update)) || 0) > requestedAt) return;
    this.apply(update);
  }
  registerFile(value: unknown): void {
    const file = decodeFile(value);
    if (file.id && !this.files.has(file.id)) this.files.set(file.id, file);
  }

  // Search/library results may be outside every loaded history window.
  registerMedia(media: MediaSummary): void {
    for (const file of [media.file, media.thumbnail]) {
      if (file && file.id > 0 && !this.files.has(file.id)) this.files.set(file.id, { ...file });
    }
  }

  // Cards outside loaded history need file updates and must survive history eviction.
  retainMedia(media: MediaSummary): () => void {
    this.registerMedia(media);
    const ids = new Set<number>([media.file.id]);
    if (media.thumbnail) ids.add(media.thumbnail.id);
    this.fileLeases.add(ids);
    return () => { if (this.fileLeases.delete(ids)) this.pruneFiles(); };
  }

  listMessages(chatId: number): MessageSummary[] {
    const window = this.windows.get(chatId);
    if (!window) return [];
    return Array.from(window.messages.values()).sort((a, b) => a.id - b.id).map((message) => {
      const copy = this.polls.message(message);
      if (message.service) copy.service = { ...message.service };
      if (message.webPreview) copy.webPreview = { ...message.webPreview };
      if (message.reactions) copy.reactions = { ...message.reactions, entries: message.reactions.entries.map(entry => ({ ...entry })) };
      if (this.chats.get(chatId)?.kind === 'secret') copy.canSave = false;
      if (message.media) { copy.media = this.copyMedia(message.media); if (this.chats.get(chatId)?.hasProtectedContent || this.chats.get(chatId)?.kind === 'secret') copy.media.canSave = false; }
      if (message.senderId) {
        const user = message.senderKind === 'chat' ? undefined : this.getUser(message.senderId);
        copy.senderName = user?.name || (message.senderKind === 'chat' ? this.chats.get(message.senderId)?.title || '匿名发送者' : '未知成员');
        copy.senderUsername = user?.username || '';
        copy.senderAvatar = user?.avatarPath || '';
      }
      if (message.textEntities) copy.textEntities = JSON.parse(JSON.stringify(message.textEntities)) as TdObject[];
      if (message.replyToMessageId) {
        const sourceWindow = this.windows.get(message.replyToChatId || chatId);
        const original = sourceWindow?.messages.get(message.replyToMessageId);
        if (original) copy.replyPreview = original.text;
        else if (sourceWindow?.deleted.has(message.replyToMessageId)) copy.replyPreview = '原消息已删除';
      }
      if (message.forwardSenderId) copy.forwardLabel = this.getUser(message.forwardSenderId)?.name || message.forwardLabel;
      return copy;
    });
  }

  private copyMedia(media: MediaSummary): MediaSummary {
    return { ...media, file: { ...media.file }, thumbnail: media.thumbnail ? { ...media.thumbnail } : undefined, ...(media.waveform ? { waveform: media.waveform.slice() } : {}) };
  }

  getFile(id: number): MediaFile | undefined {
    const file = this.files.get(id);
    return file ? { ...file } : undefined;
  }
  confirmPoll(value: unknown, expected: number): PollSummary | undefined {
    const poll = this.polls.confirm(value, expected); if (!poll) return undefined;
    ++this.revision;
    this.windows.forEach((window, chatId) => {
      let changed = false;
      window.messages.forEach((message, id) => { if (message.poll?.id === poll.id) { window.messages.set(id, this.polls.message(message)); window.revisions.set(id, this.revision); changed = true; } });
      if (changed) this.notifyMessages(chatId);
    });
    return poll;
  }

  downloadingCount(): number { return Array.from(this.files.values()).filter((file) => file.downloading).length; }
  transferringCount(): number { return Array.from(this.files.values()).filter(file => file.downloading || file.uploading).length; }

  private rememberMedia(message: MessageSummary): void {
    const media = message.media;
    if (!media) return;
    const remember = (file: MediaFile): MediaFile => {
      const current = this.files.get(file.id);
      if (current) return { ...current };
      this.files.set(file.id, { ...file });
      return file;
    };
    media.file = remember(media.file);
    if (media.thumbnail) media.thumbnail = remember(media.thumbnail);
  }

  patchFile(id: number, patch: Partial<MediaFile>): void {
    const current = this.files.get(id);
    if (!current) return;
    const next = { ...current, ...patch };
    this.files.set(id, next);
    this.fileRevisions.set(id, ++this.revision);
    this.changedFiles.add(id); this.schedule();
    if (Array.from(this.chats.values()).some(chat => chat.avatarFileId === id)) this.notifyChats();
    if (Array.from(this.users.values()).some(user => user.avatarFileId === id)) {
      this.windows.forEach((_, chatId) => this.notifyMessages(chatId));
      this.notifyChats();
    }
    this.windows.forEach((window, chatId) => {
      let changed = false;
      window.messages.forEach((message, messageId) => {
        if (!message.media) return;
        const media = message.media;
        if (media.file.id === id || media.thumbnail?.id === id) {
          window.messages.set(messageId, { ...message, media: { ...media,
            file: media.file.id === id ? { ...next } : media.file,
            thumbnail: media.thumbnail?.id === id ? { ...next } : media.thumbnail } });
          changed = true;
        }
      });
      if (changed) this.notifyMessages(chatId);
    });
  }

  applyFileSnapshot(value: unknown, requestedAtRevision: number): void {
    const file = decodeFile(value);
    if ((this.fileRevisions.get(file.id) || 0) > requestedAtRevision) return;
    this.patchFile(file.id, file);
  }

  private pruneFiles(): void {
    const referenced = new Set<number>();
    this.fileLeases.forEach(ids => ids.forEach(id => referenced.add(id)));
    this.users.forEach(user => { if (user.avatarFileId) referenced.add(user.avatarFileId); });
    this.chats.forEach(chat => { if (chat.avatarFileId) referenced.add(chat.avatarFileId); });
    this.windows.forEach((window) => window.messages.forEach((message) => {
      if (message.media) {
        referenced.add(message.media.file.id);
        if (message.media.thumbnail) referenced.add(message.media.thumbnail.id);
      }
    }));
    this.files.forEach((file, id) => {
      if (!referenced.has(id) && !file.downloading && !file.uploading) { this.files.delete(id); this.fileRevisions.delete(id); }
    });
  }

  messageCount(chatId: number): number { return this.windows.get(chatId)?.messages.size || 0; }
  isDeleted(chatId: number, messageId: number): boolean { return this.windows.get(chatId)?.deleted.has(messageId) === true; }

  private window(chatId: number): MessageWindow {
    let window = this.windows.get(chatId);
    if (!window) {
      window = { messages: new Map(), revisions: new Map(), edits: new Map(), deleted: new Set(), pins: new Map(), reactions: new Map() };
    }
    this.windows.delete(chatId);
    this.windows.set(chatId, window);
    while (this.windows.size > this.maxWindows) {
      const oldest = this.windows.keys().next().value;
      if (oldest !== undefined) this.windows.delete(oldest);
    }
    this.pruneFiles();
    return window;
  }

  hasWindow(chatId: number): boolean { return this.windows.has(chatId); }
  touchWindow(chatId: number): void { this.window(chatId); }
  focusHistory(chatId: number, values: unknown[], requestedAt: number): void {
    const window = this.window(chatId);
    window.messages.forEach((_, id) => { if ((window.revisions.get(id) || 0) <= requestedAt) window.messages.delete(id); });
    this.mergeHistory(chatId, values, requestedAt);
  }

  private notifyChats(): void { this.changedChats = true; this.schedule(); }
  private notifyMessages(chatId: number): void { this.changedMessageChats.add(chatId); this.schedule(); }
  private schedule(): void {
    if (this.notificationTimer !== undefined) return;
    this.notificationTimer = setTimeout(() => this.flush(), 16);
  }

  flush(): void {
    if (this.notificationTimer !== undefined) clearTimeout(this.notificationTimer);
    this.notificationTimer = undefined;
    if (!this.changedChats && this.changedMessageChats.size === 0 && this.changedFiles.size === 0) return;
    const change = { chatsChanged: this.changedChats, messageChatIds: Array.from(this.changedMessageChats), fileIds: Array.from(this.changedFiles) };
    this.changedChats = false;
    this.changedMessageChats.clear();
    this.changedFiles.clear();
    this.listeners.forEach((listener) => listener(change));
  }

  private patchChat(id: number, patch: Partial<ChatSummary>): void {
    if (!id) return;
    const current = this.chats.get(id) || {
      id, title: '会话', preview: '', order: '0', unreadCount: 0, lastMessageDate: 0, isPinned: false
    };
    this.chats.set(id, { ...current, ...patch, lastReadOutboxId: Math.max(current.lastReadOutboxId || 0, patch.lastReadOutboxId || 0) });
    this.socialRevisions.set(`chat:${id}`, this.revision);
    this.notifyChats();
  }

  private applyPositions(chatId: number, positions: unknown): void {
    if (!Array.isArray(positions)) return;
    const main = positions.map(asObject).find((position) => asObject(position.list)['@type'] === 'chatListMain');
    const archive = positions.map(asObject).find((position) => asObject(position.list)['@type'] === 'chatListArchive');
    this.patchChat(chatId, { order: main ? textValue(main.order, '0') : '0', isPinned: main?.is_pinned === true,
      archiveOrder: archive ? textValue(archive.order, '0') : '0', archivePinned: archive?.is_pinned === true });
  }

  apply(update: TdObject): void {
    const chatId = numberValue(update.chat_id);
    ++this.revision;
    const socialKey = this.socialKey(update);
    if (socialKey) this.socialRevisions.set(socialKey, this.revision);
    switch (update['@type']) {
      case 'updatePoll': {
        const poll = this.polls.receive(update.poll); if (!poll) break;
        this.windows.forEach((window, id) => {
          let changed = false;
          window.messages.forEach((message, messageId) => { if (message.poll?.id === poll.id) { window.messages.set(messageId, this.polls.message(message)); window.revisions.set(messageId, this.revision); changed = true; } });
          if (changed) { this.notifyMessages(id); const chat = this.chats.get(id); const last = chat?.lastMessageId ? window.messages.get(chat.lastMessageId) : undefined; if (last?.poll?.id === poll.id) this.patchChat(id, { preview: last.text }); }
        });
        break;
      }
      case 'updateUser': {
        const user = decodeUser(update.user);
        if (!user.id) break;
        this.registerFile(asObject(asObject(update.user).profile_photo).small);
        this.users.delete(user.id);
        this.users.set(user.id, user);
        while (this.users.size > 1000) { const first = this.users.keys().next().value; if (first !== undefined) this.users.delete(first); }
        this.windows.forEach((window, id) => {
          if (Array.from(window.messages.values()).some(message => message.senderKind === 'user' && message.senderId === user.id)) this.notifyMessages(id);
        });
        this.notifyChats();
        break;
      }
      case 'updateBasicGroup':
      case 'updateSupergroup': {
        const group = asObject(update.basic_group || update.supergroup);
        const kind = update.basic_group ? 'group' : group.is_channel === true ? 'channel' : 'supergroup';
        this.groups.set(`${kind}:${numberValue(group.id)}`, group);
        this.notifyChats();
        break;
      }
      case 'updateBasicGroupFullInfo':
      case 'updateSupergroupFullInfo': {
        const peerId = numberValue(update.basic_group_id || update.supergroup_id);
        const full = asObject(update.basic_group_full_info || update.supergroup_full_info);
        this.chats.forEach(chat => {
          const matchingKind = update['@type'] === 'updateBasicGroupFullInfo' ? chat.kind === 'group' : chat.kind === 'supergroup' || chat.kind === 'channel';
          if (chat.peerId === peerId && matchingKind) this.groupFull.set(`${chat.kind}:${peerId}`, full);
        });
        this.notifyChats();
        break;
      }
      case 'updateChatPermissions': this.patchChat(chatId, { permissions: asObject(update.permissions) }); break;
      case 'updateChatPhoto': {
        const file = chatPhotoFile(update.photo); if (file) this.registerFile(asObject(asObject(update.photo).small));
        this.patchChat(chatId, { avatarFileId: file?.id || 0 }); break;
      }
      case 'updateChatHasProtectedContent': this.patchChat(chatId, { hasProtectedContent: typeof update.has_protected_content === 'boolean' ? update.has_protected_content : undefined }); this.protectionChanged(); this.notifyMessages(chatId); break;
      case 'updateFile': {
        const file = decodeFile(update.file);
        this.patchFile(file.id, file);
        break;
      }
      case 'updateNewChat': {
        const chat = asObject(update.chat);
        const id = numberValue(chat.id);
        const last = isScheduledMessage(chat.last_message) ? asObject(undefined) : asObject(chat.last_message);
        const type = asObject(chat.type);
        const photo = chatPhotoFile(chat.photo); if (photo) this.registerFile(asObject(asObject(chat.photo).small));
        this.patchChat(id, {
          avatarFileId: photo?.id || 0,
          title: textValue(chat.title, '会话'), unreadCount: numberValue(chat.unread_count), isMarkedAsUnread: chat.is_marked_as_unread === true,
          manualUnreadRevision: this.revision, lastMessageId: last.sending_state ? 0 : numberValue(last.id),
          notificationSettings: decodeNotificationSettings(chat.notification_settings), notificationReceivedAt: Date.now(),
          kind: type['@type'] === 'chatTypeBasicGroup' ? 'group' : type['@type'] === 'chatTypeSupergroup' ?
            type.is_channel === true ? 'channel' : 'supergroup' : type['@type'] === 'chatTypeSecret' ? 'secret' : 'private',
          peerId: numberValue(type.user_id) || numberValue(type.basic_group_id) || numberValue(type.supergroup_id),
          secretId: type['@type'] === 'chatTypeSecret' ? numberValue(type.secret_chat_id) : undefined,
          permissions: asObject(chat.permissions),
          hasProtectedContent: typeof chat.has_protected_content === 'boolean' ? chat.has_protected_content : undefined,
          blockList: blockListKind(chat.block_list),
          lastReadOutboxId: Math.max(0, numberValue(chat.last_read_outbox_message_id)),
          preview: last.id ? messageText(last.content, numberValue(asObject(last.sender_id).user_id)) : '', previewCanSave: last.id ? decodeMessage(last).canSave : undefined, lastMessageDate: numberValue(last.date)
        });
        this.applyPositions(id, chat.positions);
        this.protectionChanged();
        break;
      }
      case 'updateChatTitle': this.patchChat(chatId, { title: textValue(update.title) }); break;
      case 'updateChatBlockList': this.patchChat(chatId, { blockList: blockListKind(update.block_list) }); break;
      case 'updateChatReadInbox': this.patchChat(chatId, { unreadCount: numberValue(update.unread_count) }); break;
      case 'updateChatIsMarkedAsUnread': this.patchChat(chatId, { isMarkedAsUnread: update.is_marked_as_unread === true, manualUnreadRevision: this.revision }); break;
      case 'updateChatNotificationSettings': this.patchChat(chatId, {
        notificationSettings: decodeNotificationSettings(update.notification_settings), notificationReceivedAt: Date.now() }); break;
      case 'updateChatReadOutbox': {
        this.patchChat(chatId, { lastReadOutboxId: Math.max(0, numberValue(update.last_read_outbox_message_id)) });
        this.notifyMessages(chatId);
        break;
      }
      case 'updateChatPosition': {
        const position = asObject(update.position);
        if (asObject(position.list)['@type'] === 'chatListMain') {
          this.patchChat(chatId, { order: textValue(position.order, '0'), isPinned: position.is_pinned === true });
        } else if (asObject(position.list)['@type'] === 'chatListArchive') {
          this.patchChat(chatId, { archiveOrder: textValue(position.order, '0'), archivePinned: position.is_pinned === true });
        }
        break;
      }
      case 'updateChatDraftMessage': this.applyPositions(chatId, update.positions); break;
      case 'updateChatLastMessage': {
        const last = asObject(update.last_message);
        if (isScheduledMessage(last)) { this.applyPositions(chatId, update.positions); break; }
        this.patchChat(chatId, { preview: last.id ? messageText(last.content, numberValue(asObject(last.sender_id).user_id)) : '', previewCanSave: last.id ? decodeMessage(last).canSave : undefined, lastMessageDate: numberValue(last.date), lastMessageId: last.sending_state ? 0 : numberValue(last.id) });
        this.applyPositions(chatId, update.positions);
        break;
      }
      case 'updateNewMessage': this.liveMessage(update.message); break;
      case 'updateMessageInteractionInfo': {
        const window = this.windows.get(chatId), id = numberValue(update.message_id); if (!window || !id || window.deleted.has(id)) break;
        const reactions = decodeReactions(asObject(update.interaction_info).reactions);
        window.reactions.delete(id); window.reactions.set(id, reactions);
        while (window.reactions.size > 1000) { const first = window.reactions.keys().next().value; if (first !== undefined) window.reactions.delete(first); }
        const message = window.messages.get(id);
        if (message) { window.messages.set(id, { ...message, reactions }); window.revisions.set(id, this.revision); }
        this.notifyMessages(chatId); break;
      }
      case 'updateMessageIsPinned': {
        const window = this.windows.get(chatId), id = numberValue(update.message_id); if (!window || !id || window.deleted.has(id)) break;
        window.pins.delete(id); window.pins.set(id, update.is_pinned === true);
        while (window.pins.size > 1000) { const first = window.pins.keys().next().value; if (first !== undefined) window.pins.delete(first); }
        const message = window.messages.get(id);
        if (message) { window.messages.set(id, { ...message, isPinned: update.is_pinned === true }); window.revisions.set(id, this.revision); }
        this.notifyMessages(chatId); break;
      }
      case 'updateMessageContentOpened': {
        const window = this.windows.get(chatId), id = numberValue(update.message_id), message = window?.messages.get(id);
        if (window && message?.media?.kind === 'voice') {
          window.messages.set(id, { ...message, media: { ...message.media, listened: true } });
          window.revisions.set(id, this.revision); this.notifyMessages(chatId);
        }
        break;
      }
      case 'updateMessageContent': {
        const window = this.windows.get(chatId);
        const id = numberValue(update.message_id);
        if (!window) break;
        window.edits.set(id, update.new_content);
        window.revisions.set(id, this.revision);
        const message = window.messages.get(id);
        if (message) {
          const changed = { ...message };
          applyMessageContent(changed, update.new_content);
          this.rememberMedia(changed);
          window.messages.set(id, this.polls.message(changed));
        }
        this.pruneFiles();
        this.notifyMessages(chatId);
        break;
      }
      case 'updateMessageEdited': {
        const window = this.windows.get(chatId);
        const id = numberValue(update.message_id);
        const message = window?.messages.get(id);
        if (message && window) {
          window.messages.set(id, { ...message, edited: numberValue(update.edit_date) > 0 });
          window.revisions.set(id, this.revision);
          this.notifyMessages(chatId);
        }
        break;
      }
      case 'updateDeleteMessages': {
        // Non-permanent deletion can evict cache entries, but must allow server history to restore them.
        if (update.is_permanent !== true) break;
        const window = this.windows.get(chatId);
        if (!window || !Array.isArray(update.message_ids)) break;
        update.message_ids.forEach((value) => {
          const id = numberValue(value);
          window.deleted.add(id);
          window.messages.delete(id);
          window.edits.delete(id);
          window.revisions.delete(id);
        });
        this.pruneFiles();
        this.notifyMessages(chatId);
        break;
      }
      case 'updateMessageSendSucceeded':
      case 'updateMessageSendFailed': {
        const message = asObject(update.message);
        if (isScheduledMessage(message)) break;
        const id = numberValue(message.chat_id);
        const window = this.windows.get(id);
        if (window) {
          const oldId = numberValue(update.old_message_id);
          window.messages.delete(oldId);
          window.deleted.add(oldId);
          window.edits.delete(oldId);
          window.revisions.delete(oldId);
          this.liveMessage(message);
        }
        break;
      }
    }
  }

  private liveMessage(value: unknown): void {
    if (isScheduledMessage(value)) return;
    const message = this.polls.message(decodeMessage(value));
    const window = this.windows.get(message.chatId);
    // Avoid creating message windows for every incoming channel update.
    if (!window || !message.id || window.deleted.has(message.id)) return;
    this.rememberMedia(message);
    if (window.pins.has(message.id)) message.isPinned = window.pins.get(message.id);
    if (window.reactions.has(message.id)) message.reactions = window.reactions.get(message.id);
    window.messages.set(message.id, message);
    window.revisions.set(message.id, this.revision);
    this.trim(window);
    this.pruneFiles();
    this.notifyMessages(message.chatId);
  }

  mergeHistory(chatId: number, values: unknown[], requestedAtRevision: number): void {
    const window = this.windows.get(chatId);
    if (!window) return;
    values.forEach((value) => {
      if (isScheduledMessage(value)) return;
      const message = decodeMessage(value);
      if (message.chatId !== chatId || !message.id || window.deleted.has(message.id)) return;
      if ((window.revisions.get(message.id) || 0) > requestedAtRevision && window.messages.has(message.id)) return;
      const edit = window.edits.get(message.id);
      if (window.pins.has(message.id)) message.isPinned = window.pins.get(message.id);
      if (window.reactions.has(message.id)) message.reactions = window.reactions.get(message.id);
      if (edit !== undefined) {
        applyMessageContent(message, edit);
      }
      this.rememberMedia(message);
      window.messages.set(message.id, this.polls.message(message));
    });
    this.trim(window);
    this.pruneFiles();
    this.notifyMessages(chatId);
  }

  mergeSent(value: unknown): void {
    if (isScheduledMessage(value)) return;
    const message = decodeMessage(value);
    const window = this.windows.get(message.chatId);
    if (!window || window.deleted.has(message.id)) return;
    // A send-succeeded update may arrive before the sendMessage response.
    if (!window.messages.has(message.id)) this.liveMessage(value);
  }

  mergeEdited(value: unknown, requestedAtRevision: number): void {
    if (isScheduledMessage(value)) return;
    const message = decodeMessage(value);
    const window = this.windows.get(message.chatId);
    if (!window || !message.id || window.deleted.has(message.id) || (window.revisions.get(message.id) || 0) > requestedAtRevision) return;
    window.edits.delete(message.id);
    ++this.revision;
    this.liveMessage(value);
  }

  mergeResent(value: unknown, requestedAtRevision: number): void {
    if (isScheduledMessage(value)) return;
    const message = decodeMessage(value);
    const window = this.windows.get(message.chatId);
    // Live send state, edits and permanent deletion take precedence over a late retry response.
    if (!window || !message.id || window.deleted.has(message.id) || (window.revisions.get(message.id) || 0) > requestedAtRevision) return;
    ++this.revision;
    this.liveMessage(value);
  }

  private trim(window: MessageWindow): void {
    if (window.messages.size <= this.maxMessages) return;
    const ids = Array.from(window.messages.keys()).sort((a, b) => a - b);
    ids.slice(0, ids.length - this.maxMessages).forEach((id) => {
      window.messages.delete(id);
      window.revisions.delete(id);
      window.edits.delete(id);
    });
  }

  clear(): void {
    if (this.notificationTimer !== undefined) clearTimeout(this.notificationTimer);
    this.notificationTimer = undefined;
    this.chats.clear();
    this.polls.clear();
    this.windows.clear();
    this.files.clear();
    this.fileLeases.clear(); this.changedFiles.clear();
    this.users.clear();
    this.groups.clear();
    this.groupFull.clear();
    this.socialRevisions.clear();
    this.fileRevisions.clear();
    this.changedChats = false;
    this.changedMessageChats.clear();
    this.revision = 0;
    this.protectionChanged();
  }
}
