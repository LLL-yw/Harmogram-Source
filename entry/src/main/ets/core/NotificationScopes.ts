import { asObject } from './Models';
import type { TdObject } from './Models';
import { int64 } from './Int64';
import { TdClient } from './TdClient';

export interface ScopeNotificationSettings {
  muteFor: number; soundId: string; showPreview: boolean;
  useDefaultMuteStories: boolean; muteStories: boolean; storySoundId: string;
  showStoryPoster: boolean; disablePinned: boolean; disableMentions: boolean;
}
export interface NotificationScopeRow {
  scope: string; remainingMute: number | null; sound: string; showPreview: boolean;
}
export interface NotificationScopesSnapshot { loaded: boolean; busy: boolean; rows: NotificationScopeRow[]; error: string; }
export interface NotificationScopeSample { scope: string; settings: ScopeNotificationSettings; remainingMute: number; revision: number; observedAt: number; }
interface Sample { settings: ScopeNotificationSettings; receivedAt: number; }
const scopes = ['private', 'group', 'channel'];
export function notificationScopeType(scope: string): TdObject | undefined {
  if (scope === 'private') return { '@type': 'notificationSettingsScopePrivateChats' };
  if (scope === 'group') return { '@type': 'notificationSettingsScopeGroupChats' };
  if (scope === 'channel') return { '@type': 'notificationSettingsScopeChannelChats' };
  return undefined;
}
function scopeName(value: unknown): string {
  const type = asObject(value)['@type'];
  return type === 'notificationSettingsScopePrivateChats' ? 'private' : type === 'notificationSettingsScopeGroupChats' ? 'group' : type === 'notificationSettingsScopeChannelChats' ? 'channel' : '';
}
export function decodeScopeNotificationSettings(value: unknown): ScopeNotificationSettings | undefined {
  const raw = asObject(value), sound = int64(raw.sound_id), storySound = int64(raw.story_sound_id);
  const booleans = ['show_preview', 'use_default_mute_stories', 'mute_stories', 'show_story_poster', 'disable_pinned_message_notifications', 'disable_mention_notifications'];
  if (raw['@type'] !== 'scopeNotificationSettings' || !Number.isInteger(raw.mute_for) || Number(raw.mute_for) < 0 || Number(raw.mute_for) > 2147483647 || !sound || !storySound || booleans.some(key => typeof raw[key] !== 'boolean')) return undefined;
  return { muteFor: Number(raw.mute_for), soundId: sound, showPreview: raw.show_preview === true,
    useDefaultMuteStories: raw.use_default_mute_stories === true, muteStories: raw.mute_stories === true, storySoundId: storySound,
    showStoryPoster: raw.show_story_poster === true, disablePinned: raw.disable_pinned_message_notifications === true, disableMentions: raw.disable_mention_notifications === true };
}
export function emptyNotificationScopes(): NotificationScopesSnapshot { return { loaded: false, busy: false, rows: [], error: '' }; }

// Connection/account-bound, read-only defaults. A supplied clock must be a
// monotonic millisecond clock including suspend time, never the wall clock.
export class NotificationScopes {
  private client: TdClient;
  private allowed: () => boolean;
  private mode: boolean;
  private now: (() => number) | undefined;
  private connected = false;
  private closed = false;
  private owner = 0;
  private loaded = false;
  private epoch = 0;
  private revision = 0;
  private error = '';
  private lastTime = -1;
  private clockFailed = false;
  private cache = new Map<string, Sample>();
  private flight: Promise<void> | undefined;
  private unsubscribe: () => void;
  private listeners = new Set<() => void>();
  constructor(client: TdClient, allowed: () => boolean, now?: () => number) {
    this.client = client; this.allowed = allowed; this.mode = client.synthetic; this.now = now;
    this.unsubscribe = client.subscribe(update => this.apply(update));
  }
  subscribe(listener: () => void): () => void { if (this.closed) return () => {}; this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  private available(): boolean { return !this.closed && this.allowed() && this.connected && this.client.synthetic === this.mode; }
  private clock(): number | undefined {
    if (!this.now || this.clockFailed) return undefined;
    try {
      const time = this.now();
      if (!Number.isSafeInteger(time) || time < 0 || time < this.lastTime) throw new Error();
      this.lastTime = time; return time;
    } catch (_) { this.clockFailed = true; return undefined; }
  }
  private remaining(sample: Sample, time: number): number { return Math.max(0, sample.settings.muteFor - Math.floor((time - sample.receivedAt) / 1000)); }
  snapshot(): NotificationScopesSnapshot {
    if (!this.available()) return { ...emptyNotificationScopes(), busy: !this.closed && !!this.flight };
    const time = this.clock();
    if (this.clockFailed) return { loaded: false, busy: !!this.flight, rows: [], error: '通知计时暂不可确认，请重新读取' };
    const rows: NotificationScopeRow[] = [];
    if (this.loaded) for (const scope of scopes) {
      const sample = this.cache.get(scope); if (!sample) return emptyNotificationScopes();
      const id = sample.settings.soundId;
      rows.push({ scope, remainingMute: time === undefined ? null : this.remaining(sample, time), sound: id === '0' ? 'off' : id === '-1' ? 'default' : 'custom', showPreview: sample.settings.showPreview });
    }
    return { loaded: this.loaded, busy: !!this.flight, rows, error: this.error };
  }
  sample(scope: string): NotificationScopeSample | undefined {
    if (!this.available() || !this.loaded) return undefined;
    const cached = this.cache.get(scope), time = this.clock();
    if (!cached || time === undefined || this.clockFailed) return undefined;
    return { scope, settings: { ...cached.settings }, remainingMute: this.remaining(cached, time), revision: this.revision, observedAt: time };
  }
  ownedBy(owner: number): boolean { return this.available() && this.loaded && !this.clockFailed && this.owner === owner && Number.isSafeInteger(owner) && owner > 0; }
  private guard(epoch: number, revision: number): void {
    if (!this.available() || epoch !== this.epoch || revision !== this.revision) throw new Error();
  }
  refresh(): Promise<void> {
    if (!this.available()) return Promise.reject(new Error('请在当前账号连接就绪后读取默认通知设置'));
    if (this.flight) return this.flight;
    this.clear(); ++this.revision; const epoch = ++this.epoch, revision = this.revision;
    const job = this.read(epoch, revision).catch(() => {
      if (!this.closed && epoch === this.epoch) { this.clear(); this.error = '默认通知设置暂无法完整确认，请重新读取'; }
      throw new Error('默认通知设置暂无法完整确认，请重新读取');
    }).finally(() => { if (this.flight === job) { this.flight = undefined; this.changed(); } });
    this.flight = job; this.changed(); return job;
  }
  private async read(epoch: number, revision: number): Promise<void> {
    const first = await this.client.request('getMe'); this.guard(epoch, revision);
    if (first['@type'] !== 'user' || typeof first.id !== 'number' || !Number.isSafeInteger(first.id) || first.id <= 0) throw new Error();
    const next = new Map<string, Sample>();
    for (const name of scopes) {
      const raw = await this.client.request('getScopeNotificationSettings', { scope: notificationScopeType(name) }); this.guard(epoch, revision);
      const settings = decodeScopeNotificationSettings(raw), at = this.clock();
      if (!settings || this.clockFailed) throw new Error();
      next.set(name, { settings, receivedAt: at === undefined ? 0 : at });
    }
    const last = await this.client.request('getMe'); this.guard(epoch, revision);
    if (last['@type'] !== 'user' || last.id !== first.id) throw new Error();
    this.owner = first.id; this.cache = next; this.loaded = true;
  }
  private apply(update: TdObject): void {
    if (this.closed) return;
    if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') { this.suspend(); return; }
    if (update['@type'] === 'updateConnectionState') {
      const ready = asObject(update.state)['@type'] === 'connectionStateReady';
      if (!ready) { this.connected = false; this.suspend(); } else { this.connected = true; this.changed(); }
      return;
    }
    if (update['@type'] !== 'updateScopeNotificationSettings') return;
    const scope = scopeName(update.scope); ++this.revision;
    if (!this.available() || !this.owner || !this.loaded) return;
    const settings = decodeScopeNotificationSettings(update.notification_settings), time = this.clock();
    if (!scope || !settings || this.clockFailed) { this.clear(); this.error = '默认通知设置更新暂不可确认，请重新读取'; }
    else this.cache.set(scope, { settings, receivedAt: time === undefined ? 0 : time });
    this.changed();
  }
  private clear(): void { this.cache.clear(); this.owner = 0; this.loaded = false; this.error = ''; this.lastTime = -1; this.clockFailed = false; }
  suspend(): void { if (!this.closed) { ++this.epoch; ++this.revision; this.clear(); this.changed(); } }
  stop(): void { if (!this.closed) { ++this.epoch; this.clear(); this.closed = true; this.unsubscribe(); this.changed(); this.listeners.clear(); } }
}
