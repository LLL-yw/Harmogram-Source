import { asObject } from './Models';
import type { TdObject } from './Models';
import { NotificationDeliveryMetadata } from './NotificationDeliveryMetadata';
import type { NotificationDeliveryCandidate } from './NotificationDeliveryMetadata';

export interface NotificationEntry {
  id: number;
  date: number;
  silent: boolean;
  kind: string;
  messageId: number;
}
export interface NotificationGroupSummary {
  id: number;
  chatId: number;
  kind: string;
  totalCount: number;
  notifications: NotificationEntry[];
}
export interface NotificationGroupsSnapshot {
  groups: NotificationGroupSummary[];
  restored: boolean;
  pending: boolean;
  unavailable: boolean;
}

const MAX_GROUPS = 100, MAX_ENTRIES = 100;
const groupTypes = new Map<string, string>([
  ['notificationGroupTypeMessages', 'messages'], ['notificationGroupTypeMentions', 'mentions'],
  ['notificationGroupTypeSecretChat', 'secret'], ['notificationGroupTypeCalls', 'calls']
]);
function integer(value: unknown, min: number, max: number = 2147483647): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}
function chatId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value !== 0;
}
function entry(value: unknown, chat: number, kind: string): NotificationEntry {
  const raw = asObject(value), type = asObject(raw.type);
  if (raw['@type'] !== 'notification' || !integer(raw.id, 1) || !integer(raw.date, 0) || typeof raw.is_silent !== 'boolean') throw new Error();
  let name = 'unsupported', messageId = 0;
  if (type['@type'] === 'notificationTypeNewMessage') {
    const message = asObject(type.message);
    if (!['messages', 'mentions'].includes(kind) || message['@type'] !== 'message' || message.chat_id !== chat ||
      !integer(message.id, 1, Number.MAX_SAFE_INTEGER) || typeof type.show_preview !== 'boolean') throw new Error();
    name = 'message'; messageId = message.id;
  } else if (type['@type'] === 'notificationTypeNewPushMessage') {
    if (!['messages', 'mentions'].includes(kind) || !integer(type.message_id, 1, Number.MAX_SAFE_INTEGER) || typeof type.is_outgoing !== 'boolean') throw new Error();
    // Push message IDs are not history positions. Never use them as ordinary deep links.
    name = 'push';
  } else if (type['@type'] === 'notificationTypeNewSecretChat') {
    if (kind !== 'secret') throw new Error();
    name = 'secret';
  } else if (type['@type'] === 'notificationTypeNewCall') {
    if (kind !== 'calls' || !integer(type.call_id, 1)) throw new Error();
    name = 'call';
  } else if (typeof type['@type'] !== 'string' || !type['@type'].startsWith('notificationType')) throw new Error();
  // No message content, preview flag, sender, phone, file path, credentials or sound ID is retained.
  return { id: raw.id, date: raw.date, silent: raw.is_silent, kind: name, messageId };
}
function entries(value: unknown, chat: number, kind: string): NotificationEntry[] {
  if (!Array.isArray(value) || value.length > MAX_ENTRIES) throw new Error();
  const result = value.map(item => entry(item, chat, kind));
  if (new Set(result.map(item => item.id)).size !== result.length) throw new Error();
  return result.sort((a, b) => a.id - b.id);
}
function summary(id: unknown, type: unknown, chat: unknown, total: unknown, values: unknown): NotificationGroupSummary {
  const kind = groupTypes.get(asObject(type)['@type']);
  if (!integer(id, 1) || !chatId(chat) || !integer(total, 0) || !kind) throw new Error();
  return { id, chatId: chat, kind, totalCount: total, notifications: entries(values, chat, kind) };
}

// Read-only, connection-local projection of TDLib notification updates. It does
// not publish OS notifications, mark messages read or acknowledge/dismiss groups.
export class NotificationGroups {
  private delivery = new NotificationDeliveryMetadata();
  private deliveryConnected = false;
  private groups = new Map<number, NotificationGroupSummary>();
  private restored = false;
  private incremental = false;
  private pending = false;
  private unavailable = false;
  private authorized = false;
  private stopped = false;
  private listeners = new Set<() => void>();
  subscribe(listener: () => void): () => void { if (this.stopped) return () => {}; this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): NotificationGroupsSnapshot {
    if (!this.authorized || this.stopped) return { groups: [], restored: false, pending: false, unavailable: false };
    const groups = [...this.groups.values()].sort((a, b) => b.id - a.id).map(group => ({ ...group, notifications: group.notifications.map(item => ({ ...item })) }));
    return { groups, restored: this.restored, pending: this.pending, unavailable: this.unavailable };
  }
  setAuthorized(authorized: boolean): void {
    if (this.stopped) return;
    this.authorized = authorized;
    if (!authorized) this.reset();
    this.changed();
  }
  deliveryCandidate(groupId: number, notificationId: number): NotificationDeliveryCandidate | undefined {
    return this.authorized && this.deliveryConnected && !this.stopped && !this.unavailable ? this.delivery.get(groupId, notificationId) : undefined;
  }
  deliveryCurrent(value: NotificationDeliveryCandidate): boolean {
    return this.authorized && this.deliveryConnected && !this.stopped && !this.unavailable && this.delivery.current(value);
  }
  private reset(): void { this.delivery.clear(); this.groups.clear(); this.restored = false; this.incremental = false; this.pending = false; this.unavailable = false; }
  apply(update: TdObject): void {
    const type = update['@type'];
    if (this.stopped) return;
    if (type === 'updateConnectionState') this.deliveryConnected = asObject(update.state)['@type'] === 'connectionStateReady';
    if (this.delivery.invalidate(update)) this.changed();
    if (!['updateActiveNotifications', 'updateNotificationGroup', 'updateNotification', 'updateHavePendingNotifications'].includes(type)) return;
    if (this.unavailable) return;
    try {
      if (type === 'updateActiveNotifications') {
        // TDLib sends startup replay once, before incremental group changes.
        if (this.restored || this.incremental) return;
        if (!Array.isArray(update.groups) || update.groups.length > MAX_GROUPS) throw new Error();
        const next = new Map<number, NotificationGroupSummary>();
        for (const item of update.groups) {
          const raw = asObject(item);
          if (raw['@type'] !== 'notificationGroup') throw new Error();
          const group = summary(raw.id, raw.type, raw.chat_id, raw.total_count, raw.notifications);
          if (next.has(group.id)) throw new Error();
          next.set(group.id, group);
        }
        for (const group of next.values()) { if (group.totalCount === 0) next.delete(group.id); }
        this.groups = next; this.restored = true;
      } else if (type === 'updateNotificationGroup') {
        const group = summary(update.notification_group_id, update.type, update.chat_id, update.total_count, update.added_notifications);
        const removed = update.removed_notification_ids;
        if (!Array.isArray(removed) || removed.length > MAX_ENTRIES || removed.some(id => !integer(id, 1)) || new Set(removed).size !== removed.length) throw new Error();
        const before = this.groups.get(group.id);
        if (before && before.chatId !== group.chatId) throw new Error();
        const values = new Map<number, NotificationEntry>();
        for (const item of before?.notifications || []) {
          const compatible = ['messages', 'mentions'].includes(group.kind) && ['message', 'push'].includes(item.kind) ||
            group.kind === 'secret' && item.kind === 'secret' || group.kind === 'calls' && item.kind === 'call';
          values.set(item.id, compatible ? item : { ...item, kind: 'unsupported', messageId: 0 });
        }
        removed.forEach(id => values.delete(id)); group.notifications.forEach(item => values.set(item.id, item));
        group.notifications = [...values.values()].sort((a, b) => a.id - b.id);
        if (group.notifications.length > MAX_ENTRIES || group.totalCount > 0 && !before && this.groups.size >= MAX_GROUPS) throw new Error();
        if (group.totalCount === 0) this.groups.delete(group.id); else this.groups.set(group.id, group);
        this.incremental = true;
      } else if (type === 'updateNotification') {
        if (!integer(update.notification_group_id, 1)) throw new Error();
        this.incremental = true;
        const group = this.groups.get(update.notification_group_id);
        if (!group) return;
        const next = entry(update.notification, group.chatId, group.kind), index = group.notifications.findIndex(item => item.id === next.id);
        if (index < 0) return;
        group.notifications[index] = next; this.incremental = true;
      } else {
        if (typeof update.have_delayed_notifications !== 'boolean' || typeof update.have_unreceived_notifications !== 'boolean') throw new Error();
        this.pending = update.have_delayed_notifications || update.have_unreceived_notifications;
      }
      if (type !== 'updateHavePendingNotifications') {
        if (this.authorized && this.deliveryConnected) this.delivery.apply(update, this.groups); else this.delivery.clear();
      }
      this.changed();
    } catch (_) {
      // Missing an update would leave stale data. Hide the projection for this
      // connection rather than presenting a partial or silently truncated result.
      this.delivery.clear(); this.groups.clear(); this.pending = false; this.unavailable = true; this.changed();
    }
  }
  stop(): void { if (!this.stopped) { this.reset(); this.authorized = false; this.stopped = true; this.changed(); this.listeners.clear(); } }
  private changed(): void { this.listeners.forEach(listener => listener()); }
}
