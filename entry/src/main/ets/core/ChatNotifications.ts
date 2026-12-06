import { asObject } from './Models';
import type { ChatSummary, TdObject } from './Models';
import type { TdClient } from './TdClient';
import type { ChatStore } from './ChatStore';
import { int64 } from './Int64';

const booleanFields: string[] = ['use_default_mute_for', 'use_default_sound', 'use_default_show_preview', 'show_preview',
  'use_default_mute_stories', 'mute_stories', 'use_default_story_sound', 'use_default_show_story_poster', 'show_story_poster',
  'use_default_disable_pinned_message_notifications', 'disable_pinned_message_notifications',
  'use_default_disable_mention_notifications', 'disable_mention_notifications'];
export function decodeNotificationSettings(value: unknown): TdObject | undefined {
  const settings = asObject(value);
  if (settings['@type'] !== 'chatNotificationSettings' || booleanFields.some(key => typeof settings[key] !== 'boolean') ||
    !Number.isInteger(settings.mute_for) || Number(settings.mute_for) < 0 || Number(settings.mute_for) > 2147483647) return undefined;
  for (const key of ['sound_id', 'story_sound_id']) {
    if (!int64(settings[key])) return undefined;
  }
  return { ...settings };
}
export function remainingMute(chat: ChatSummary, now: number = Date.now()): number {
  return Math.max(0, Number(chat.notificationSettings?.mute_for || 0) - Math.max(0, Math.floor((now - (chat.notificationReceivedAt || now)) / 1000)));
}
export function chatMuteLabel(chat: ChatSummary, now: number = Date.now()): string {
  if (!chat.notificationSettings) return '通知设置未加载';
  if (chat.notificationSettings.use_default_mute_for === true) return '跟随默认通知';
  const seconds = remainingMute(chat, now);
  if (!seconds) return '通知已开启';
  if (seconds >= 366 * 86400) return '长期静音';
  return `静音中 · 约 ${seconds >= 86400 ? Math.ceil(seconds / 86400) + ' 天' : seconds >= 3600 ? Math.ceil(seconds / 3600) + ' 小时' : Math.ceil(seconds / 60) + ' 分钟'}`;
}
export class ChatNotifications {
  private client: TdClient;
  private store: ChatStore;
  private flights = new Map<number, { intent: string; job: Promise<void> }>();
  private stopped: boolean = false;
  constructor(client: TdClient, store: ChatStore) { this.client = client; this.store = store; }
  set(chatId: number, intent: string): Promise<void> {
    if (this.stopped) return Promise.reject(new Error('连接已关闭'));
    const chat = this.store.getChat(chatId), settings = decodeNotificationSettings(chat?.notificationSettings);
    if (!Number.isSafeInteger(chatId) || !chatId || !chat || !settings) return Promise.reject(new Error('通知设置尚未同步，请稍后重试'));
    if (!['hour', 'eightHours', 'twoDays', 'forever', 'unmute', 'defaultMute', 'previewOn', 'previewOff', 'defaultPreview'].includes(intent)) return Promise.reject(new Error('不支持的通知选项'));
    const current = this.flights.get(chatId);
    if (current) return current.intent === intent ? current.job : Promise.reject(new Error('通知设置正在同步'));
    // TDLib reports remaining seconds, not a fixed duration: preview changes must not extend a running mute.
    settings.mute_for = remainingMute(chat);
    if (intent === 'defaultMute') settings.use_default_mute_for = true;
    else if (intent === 'defaultPreview') settings.use_default_show_preview = true;
    else if (intent === 'previewOn' || intent === 'previewOff') { settings.use_default_show_preview = false; settings.show_preview = intent === 'previewOn'; }
    else {
      settings.use_default_mute_for = false;
      settings.mute_for = intent === 'hour' ? 3600 : intent === 'eightHours' ? 28800 : intent === 'twoDays' ? 172800 : intent === 'forever' ? 2147483647 : 0;
    }
    const job = this.client.request('setChatNotificationSettings', { chat_id: chatId, notification_settings: settings })
      .then(() => { if (this.stopped) throw new Error('连接已关闭'); })
      .catch(() => { throw new Error(this.stopped ? '连接已关闭' : '通知设置更新失败，请检查连接后重试'); })
      .finally(() => { if (this.flights.get(chatId)?.job === job) this.flights.delete(chatId); });
    this.flights.set(chatId, { intent, job }); return job;
  }
  stop(): void { this.stopped = true; this.flights.clear(); }
}
