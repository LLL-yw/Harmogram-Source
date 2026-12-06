import { asObject } from './Models';
import type { TdObject } from './Models';
import { int64 } from './Int64';
import type { NotificationGroupSummary } from './NotificationGroups';

// Sanitized live-event routing context, never a publishing or preview grant.
// Startup replay has no settings-chat identity and cannot create this context.
interface Retained {
  groupId: number; notificationId: number;
  chatId: number; messageId: number; settingsChatId: number; soundId: string;
  date: number; silent: boolean; showPreview: boolean;
}
export interface NotificationDeliveryCandidate extends Retained { connection: number; revision: number; }
interface Stored extends Retained { revision: number; }
function identifier(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value !== 0; }
function candidate(value: unknown, group: NotificationGroupSummary, settingsChatId: number, soundId: string): Retained | undefined {
  const raw = asObject(value), type = asObject(raw.type), message = asObject(type.message);
  if (!['messages', 'mentions'].includes(group.kind) || type['@type'] !== 'notificationTypeNewMessage' ||
    message['@type'] !== 'message' || message.chat_id !== group.chatId || !identifier(message.id) || message.id <= 0 ||
    message.is_outgoing !== false || message.sending_state !== null || typeof type.show_preview !== 'boolean' ||
    typeof raw.is_silent !== 'boolean') return undefined;
  if (message.self_destruct_type != null || message.ephemeral_content != null || asObject(message.content).is_secret === true) return undefined;
  return { groupId: group.id, notificationId: Number(raw.id), chatId: group.chatId, messageId: message.id,
    settingsChatId, soundId, date: Number(raw.date), silent: raw.is_silent, showPreview: type.show_preview };
}

// Owned by the validated NotificationGroups projection. No RPCs, names, message
// text, sender data, files or push positions are retained. Fresh source/account,
// access/settings/OS checks are still required by a separate delivery actor.
export class NotificationDeliveryMetadata {
  private static nextConnection = 0;
  private connection = ++NotificationDeliveryMetadata.nextConnection;
  private revision = 0;
  private values = new Map<number, Map<number, Stored>>();
  clear(): void { ++this.revision; this.values.clear(); }
  get(groupId: number, notificationId: number): NotificationDeliveryCandidate | undefined {
    const value = this.values.get(groupId)?.get(notificationId);
    return value ? { ...value, connection: this.connection } : undefined;
  }
  current(value: NotificationDeliveryCandidate): boolean {
    if (!value) return false;
    const known = this.get(value.groupId, value.notificationId);
    return !!known && known.connection === value.connection && known.revision === value.revision &&
      known.groupId === value.groupId && known.notificationId === value.notificationId && known.chatId === value.chatId &&
      known.messageId === value.messageId && known.settingsChatId === value.settingsChatId && known.soundId === value.soundId &&
      known.date === value.date && known.silent === value.silent && known.showPreview === value.showPreview;
  }
  apply(update: TdObject, groups: ReadonlyMap<number, NotificationGroupSummary>): void {
    ++this.revision;
    if (update['@type'] === 'updateActiveNotifications') { this.values.clear(); return; }
    const id = Number(update.notification_group_id), group = groups.get(id);
    if (!group) { this.values.delete(id); return; }
    let retained = this.values.get(id);
    if (!retained) { retained = new Map<number, Stored>(); this.values.set(id, retained); }
    for (const [key, value] of retained) {
      if (!group.notifications.some(item => item.id === key && item.kind === 'message' && item.messageId === value.messageId)) retained.delete(key);
    }
    if (update['@type'] === 'updateNotificationGroup') {
      const settingsChat = update.notification_settings_chat_id, sound = int64(update.notification_sound_id);
      const removed = Array.isArray(update.removed_notification_ids) ? update.removed_notification_ids : [];
      removed.forEach(key => retained.delete(Number(key)));
      for (const item of Array.isArray(update.added_notifications) ? update.added_notifications : []) {
        const key = Number(asObject(item).id); retained.delete(key);
        const next = identifier(settingsChat) && sound ? candidate(item, group, settingsChat, sound) : undefined;
        if (next) retained.set(key, { ...next, revision: this.revision });
      }
    } else if (update['@type'] === 'updateNotification') {
      const key = Number(asObject(update.notification).id), before = retained.get(key);
      retained.delete(key);
      // An edit has no settings-chat field. Retain routing only for the very
      // same ordinary message with an existing live-event identity.
      const next = before ? candidate(update.notification, group, before.settingsChatId, before.soundId) : undefined;
      if (next && next.messageId === before?.messageId) retained.set(key, { ...next, revision: this.revision });
    }
    if (!retained.size) this.values.delete(id);
  }
  invalidate(update: TdObject): boolean {
    if (!this.values.size) return false;
    const type = update['@type'];
    if (type === 'updateConnectionState' && asObject(update.state)['@type'] !== 'connectionStateReady' ||
      type === 'updateScopeNotificationSettings') { this.clear(); return true; }
    const chat = update.chat_id ?? asObject(update.chat).id;
    const all = ['updateNewChat', 'updateChatTitle', 'updateChatHasProtectedContent', 'updateChatNotificationSettings', 'updateChatBlockList'].includes(type);
    const message = ['updateMessageContent', 'updateMessageEdited', 'updateMessageEphemeralContent', 'updateMessageContentOpened'].includes(type);
    if (!all && !message && type !== 'updateDeleteMessages') return false;
    let changed = false;
    for (const [group, values] of this.values) {
      for (const [id, value] of values) {
        const related = all ? value.chatId === chat || value.settingsChatId === chat : value.chatId === chat;
        const matches = all || message && value.messageId === update.message_id || type === 'updateDeleteMessages' &&
          (!Array.isArray(update.message_ids) || update.message_ids.includes(value.messageId));
        if (related && matches) { values.delete(id); changed = true; }
      }
      if (!values.size) this.values.delete(group);
    }
    if (changed) ++this.revision;
    return changed;
  }
}
