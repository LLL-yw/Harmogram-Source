import { asObject } from './Models';
import type { TdObject } from './Models';
import { int64 } from './Int64';
import { decodeNotificationSettings } from './ChatNotifications';
import { NotificationScopes } from './NotificationScopes';
import type { NotificationScopeSample } from './NotificationScopes';
import { TdClient } from './TdClient';

export interface MessageNotificationSettings {
  muteFor: number; soundId: string; showPreview: boolean; pinnedAsMessages: boolean; mentionsAsMessages: boolean;
  useDefaultMute: boolean; useDefaultSound: boolean; useDefaultPreview: boolean; useDefaultPinned: boolean; useDefaultMentions: boolean;
}
export interface ResolvedMessageNotifications {
  remainingMute: number; soundId: string; showPreview: boolean; pinnedAsMessages: boolean; mentionsAsMessages: boolean;
  muteInherited: boolean; soundInherited: boolean; previewInherited: boolean; pinnedInherited: boolean; mentionsInherited: boolean;
}
export interface NotificationPreferencesSnapshot {
  loaded: boolean; busy: boolean; title: string; scope: string; remainingMute: number | null; sound: string;
  showPreview: boolean; pinnedAsMessages: boolean; mentionsAsMessages: boolean;
  muteInherited: boolean; soundInherited: boolean; previewInherited: boolean; pinnedInherited: boolean; mentionsInherited: boolean;
  error: string;
}
export function emptyNotificationPreferences(): NotificationPreferencesSnapshot {
  return { loaded: false, busy: false, title: '', scope: '', remainingMute: null, sound: '', showPreview: false, pinnedAsMessages: false, mentionsAsMessages: false,
    muteInherited: false, soundInherited: false, previewInherited: false, pinnedInherited: false, mentionsInherited: false, error: '' };
}
function duration(value: unknown): value is number { return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 2147483647; }
export function notificationScopeForChat(value: unknown): string {
  const raw = asObject(value), type = asObject(raw.type);
  if (raw['@type'] !== 'chat' || typeof raw.id !== 'number' || !Number.isSafeInteger(raw.id) || !raw.id) return '';
  const peer = type['@type'] === 'chatTypePrivate' ? type.user_id : type['@type'] === 'chatTypeBasicGroup' ? type.basic_group_id : type['@type'] === 'chatTypeSupergroup' ? type.supergroup_id : undefined;
  if (typeof peer !== 'number' || !Number.isSafeInteger(peer) || peer <= 0) return '';
  if (type['@type'] === 'chatTypePrivate') return 'private';
  if (type['@type'] === 'chatTypeBasicGroup') return 'group';
  return typeof type.is_channel === 'boolean' ? type.is_channel ? 'channel' : 'group' : '';
}
export function decodeMessageNotificationSettings(value: unknown): MessageNotificationSettings | undefined {
  const raw = decodeNotificationSettings(value); if (!raw) return undefined;
  return { muteFor: Number(raw.mute_for), soundId: int64(raw.sound_id), showPreview: raw.show_preview === true,
    pinnedAsMessages: raw.disable_pinned_message_notifications === true, mentionsAsMessages: raw.disable_mention_notifications === true,
    useDefaultMute: raw.use_default_mute_for === true, useDefaultSound: raw.use_default_sound === true, useDefaultPreview: raw.use_default_show_preview === true,
    useDefaultPinned: raw.use_default_disable_pinned_message_notifications === true, useDefaultMentions: raw.use_default_disable_mention_notifications === true };
}
// Message settings only. This does not resolve story/top-chat rules or grant OS
// publishing permission, source access, a preview entitlement or sound playback.
export function resolveMessageNotifications(scope: string, chat: MessageNotificationSettings, sample: NotificationScopeSample, receivedAt: number): ResolvedMessageNotifications | undefined {
  if (!chat || !sample || !['private', 'group', 'channel'].includes(scope) || sample.scope !== scope || !sample.settings ||
    !Number.isSafeInteger(receivedAt) || receivedAt < 0 || !Number.isSafeInteger(sample.observedAt) || sample.observedAt < receivedAt ||
    !Number.isSafeInteger(sample.revision) || sample.revision < 0 || !duration(chat.muteFor) || !duration(sample.remainingMute) || !duration(sample.settings.muteFor) || sample.remainingMute > sample.settings.muteFor) return undefined;
  const flags = [chat.showPreview, chat.pinnedAsMessages, chat.mentionsAsMessages, chat.useDefaultMute, chat.useDefaultSound, chat.useDefaultPreview, chat.useDefaultPinned, chat.useDefaultMentions,
    sample.settings.showPreview, sample.settings.disablePinned, sample.settings.disableMentions];
  const ownSound = int64(chat.soundId), defaultSound = int64(sample.settings.soundId);
  if (flags.some(value => typeof value !== 'boolean') || !ownSound || !defaultSound) return undefined;
  return { remainingMute: chat.useDefaultMute ? sample.remainingMute : Math.max(0, chat.muteFor - Math.floor((sample.observedAt - receivedAt) / 1000)),
    soundId: chat.useDefaultSound ? defaultSound : ownSound, showPreview: chat.useDefaultPreview ? sample.settings.showPreview : chat.showPreview,
    pinnedAsMessages: chat.useDefaultPinned ? sample.settings.disablePinned : chat.pinnedAsMessages,
    mentionsAsMessages: chat.useDefaultMentions ? sample.settings.disableMentions : chat.mentionsAsMessages,
    muteInherited: chat.useDefaultMute, soundInherited: chat.useDefaultSound, previewInherited: chat.useDefaultPreview, pinnedInherited: chat.useDefaultPinned, mentionsInherited: chat.useDefaultMentions };
}
interface Context { id: number; owner: number; title: string; scope: string; settings: MessageNotificationSettings; receivedAt: number; }

// One explicit, read-only UI view. The pure resolver above can be reused by a
// separate delivery policy; this view itself never publishes notifications.
export class NotificationPreferences {
  private client: TdClient; private scopes: NotificationScopes; private allowed: () => boolean; private mode: boolean;
  private closed = false; private epoch = 0; private target = 0; private error = '';
  private context: Context | undefined; private flight: Promise<void> | undefined;
  private unsubscribe: () => void; private unscope: () => void; private listeners = new Set<() => void>();
  constructor(client: TdClient, scopes: NotificationScopes, allowed: () => boolean) {
    this.client = client; this.scopes = scopes; this.allowed = allowed; this.mode = client.synthetic;
    this.unscope = scopes.subscribe(() => { if (this.context && !scopes.ownedBy(this.context.owner)) this.invalidate('默认通知来源已变化，请重新核对'); else this.changed(); });
    this.unsubscribe = client.subscribe(update => {
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady' || update['@type'] === 'updateConnectionState' && asObject(update.state)['@type'] !== 'connectionStateReady') { this.suspend(); return; }
      const id = update.chat_id ?? asObject(update.chat).id;
      if (this.target && id === this.target && ['updateNewChat', 'updateChatTitle', 'updateChatNotificationSettings', 'updateChatHasProtectedContent', 'updateChatBlockList'].includes(update['@type'])) this.invalidate('聊天通知来源已变化，请重新核对');
    });
  }
  subscribe(listener: () => void): () => void { if (this.closed) return () => {}; this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  private available(): boolean { return !this.closed && this.allowed() && this.mode === this.client.synthetic; }
  private guard(epoch: number, chatId: number): void { if (!this.available() || epoch !== this.epoch || chatId !== this.target) throw new Error(); }
  snapshot(): NotificationPreferencesSnapshot {
    const base = emptyNotificationPreferences(); base.busy = !this.closed && !!this.flight;
    if (!this.available()) return base;
    const context = this.context;
    if (!context) { base.error = this.error; return base; }
    const sample = this.scopes.ownedBy(context.owner) ? this.scopes.sample(context.scope) : undefined;
    const resolved = sample ? resolveMessageNotifications(context.scope, context.settings, sample, context.receivedAt) : undefined;
    if (!resolved) { base.error = '通知来源或计时暂不可确认，请重新核对'; return base; }
    return { ...base, loaded: true, title: context.title, scope: context.scope, remainingMute: resolved.remainingMute,
      sound: resolved.soundId === '0' ? 'off' : resolved.soundId === '-1' ? 'default' : 'custom', showPreview: resolved.showPreview,
      pinnedAsMessages: resolved.pinnedAsMessages, mentionsAsMessages: resolved.mentionsAsMessages,
      muteInherited: resolved.muteInherited, soundInherited: resolved.soundInherited, previewInherited: resolved.previewInherited, pinnedInherited: resolved.pinnedInherited, mentionsInherited: resolved.mentionsInherited };
  }
  open(chatId: number): Promise<void> {
    if (!this.available() || !Number.isSafeInteger(chatId) || !chatId) return Promise.reject(new Error('当前无法读取此聊天的通知设置'));
    if (this.flight) return this.target === chatId ? this.flight : Promise.reject(new Error('聊天通知正在核对'));
    const epoch = ++this.epoch; this.target = chatId; this.context = undefined; this.error = '';
    const job = this.read(epoch, chatId).catch(() => {
      if (!this.closed && epoch === this.epoch) { this.context = undefined; this.error = '聊天通知设置未能完整确认，请重新读取'; }
      throw new Error('聊天通知设置未能完整确认，请重新读取');
    }).finally(() => { if (this.flight === job) { this.flight = undefined; this.changed(); } });
    this.flight = job; this.changed(); return job;
  }
  private async read(epoch: number, chatId: number): Promise<void> {
    const first = await this.client.request('getMe'); this.guard(epoch, chatId);
    if (first['@type'] !== 'user' || typeof first.id !== 'number' || !Number.isSafeInteger(first.id) || first.id <= 0) throw new Error();
    await this.scopes.refresh(); this.guard(epoch, chatId); if (!this.scopes.ownedBy(first.id)) { this.scopes.suspend(); throw new Error(); }
    const chat = await this.client.request('getChat', { chat_id: chatId }); this.guard(epoch, chatId);
    const scope = notificationScopeForChat(chat), settings = decodeMessageNotificationSettings(chat.notification_settings), sample = this.scopes.sample(scope);
    if (chat.id !== chatId || typeof chat.title !== 'string' || !chat.title || chat.title.length > 1024 || !scope || !settings || !sample) throw new Error();
    const last = await this.client.request('getMe'); this.guard(epoch, chatId);
    if (last['@type'] !== 'user' || last.id !== first.id || !this.scopes.ownedBy(first.id)) { this.scopes.suspend(); throw new Error(); }
    const finalSample = this.scopes.sample(scope);
    if (!finalSample || !resolveMessageNotifications(scope, settings, finalSample, sample.observedAt)) throw new Error();
    this.context = { id: chatId, owner: first.id, title: chat.title, scope, settings, receivedAt: sample.observedAt };
  }
  private invalidate(error: string): void { if (!this.closed) { ++this.epoch; this.target = 0; this.context = undefined; this.error = error; this.changed(); } }
  suspend(): void { this.invalidate(''); }
  stop(): void { if (!this.closed) { ++this.epoch; this.target = 0; this.context = undefined; this.error = ''; this.closed = true; this.unsubscribe(); this.unscope(); this.changed(); this.listeners.clear(); } }
}
