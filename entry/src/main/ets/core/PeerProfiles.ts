import { asObject, numberValue, textValue } from './Models';
import type { TdObject } from './Models';
import { decodeUser } from './SocialModels';
import type { UserSummary } from './SocialModels';
import { decodeUserPresence, userPresenceLabel, birthdateLabel, displayUserText, thirdPartyVerification } from './UserIdentity';
import type { UserPresence } from './UserIdentity';
import type { TdClient } from './TdClient';
import type { ChatStore } from './ChatStore';

export interface PeerProfileValue { user: UserSummary; presence: UserPresence; presenceText: string; bio: string; birthday: string; restriction: string; infoLoaded: boolean; verificationBotId: number; verificationDescription: string; }
export interface PeerProfileSnapshot { scope: number; userId: number; busy: boolean; stale: boolean; error: string; profile?: PeerProfileValue; }
// One visible profile, independent of writable self-profile settings. All updates
// stay scoped; late reads cannot replace a newer user/full-info/status update.
export class PeerProfiles {
  private client: TdClient;
  private store: ChatStore;
  private allowed: () => boolean;
  private now: () => number;
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  private serial: number = 0;
  private revision: number = 0;
  private userRevision: number = 0;
  private userFloor: number = 0;
  private infoRevision: number = 0;
  private statusRevision: number = 0;
  private rawUser: TdObject | undefined;
  private rawInfo: TdObject | undefined;
  private liveStatus: unknown;
  private flight: Promise<void> | undefined;
  private expiry: ReturnType<typeof setTimeout> | undefined;
  private stopped: boolean = false;
  private state: PeerProfileSnapshot = { scope: 0, userId: 0, busy: false, stale: false, error: '' };
  constructor(client: TdClient, store: ChatStore, allowed: () => boolean = () => true, nowSeconds: () => number = () => Math.floor(Date.now() / 1000)) {
    this.client = client; this.store = store; this.allowed = allowed; this.now = nowSeconds;
    this.unsubscribe = client.subscribe(update => this.update(update));
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): PeerProfileSnapshot {
    const result = JSON.parse(JSON.stringify(this.state)) as PeerProfileSnapshot;
    if (result.profile) result.profile.presenceText = userPresenceLabel(result.profile.presence, this.now());
    return result;
  }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  private valid(scope: number): boolean { return !this.stopped && this.allowed() && scope === this.state.scope && this.state.userId > 0; }
  private reset(): void {
    if (this.expiry) clearTimeout(this.expiry); this.expiry = undefined; this.flight = undefined;
    this.rawUser = undefined; this.rawInfo = undefined; this.liveStatus = undefined;
    this.revision = 0; this.userRevision = 0; this.userFloor = 0; this.infoRevision = 0; this.statusRevision = 0;
  }
  open(userId: number): number {
    if (this.stopped || !this.allowed() || !Number.isSafeInteger(userId) || userId <= 0) throw new Error('此用户资料暂不可用');
    this.reset(); const scope = ++this.serial;
    this.state = { scope, userId, busy: false, stale: false, error: '' }; this.changed(); this.refresh(); return scope;
  }
  close(scope: number): void {
    if (scope !== this.state.scope) return;
    this.reset(); this.state = { scope: ++this.serial, userId: 0, busy: false, stale: false, error: '' }; this.changed();
  }
  stop(): void { if (this.stopped) return; this.stopped = true; this.reset(); this.state = { scope: ++this.serial, userId: 0, busy: false, stale: false, error: '' }; this.unsubscribe(); this.listeners.clear(); }
  refresh(): Promise<void> {
    const scope = this.state.scope, id = this.state.userId; if (!this.valid(scope)) return Promise.resolve();
    if (this.flight) return this.flight;
    const userRevision = this.revision, storeRevision = this.store.currentRevision();
    this.state.busy = true; this.state.error = ''; this.state.stale = !!this.rawInfo; this.changed();
    const job = this.client.request('getUser', { user_id: id }).then(async raw => {
      if (!this.valid(scope)) return;
      if (raw['@type'] !== 'user' || numberValue(raw.id) !== id) throw new Error('资料身份无效');
      if (this.userRevision <= userRevision) { this.rawUser = raw; this.userFloor = userRevision; }
      this.store.applySocialSnapshot({ '@type': 'updateUser', user: this.rawUser }, storeRevision);
      this.publish();
      const summary = decodeUser(this.rawUser);
      if (summary.unavailable || summary.deleted) { this.rawInfo = undefined; this.state.stale = false; this.publish(); return; }
      const infoRevision = this.revision;
      const info = await this.client.request('getUserFullInfo', { user_id: id }); if (!this.valid(scope)) return;
      if (info['@type'] !== 'userFullInfo' || typeof asObject(info.bio).text !== 'string') throw new Error('详细资料无效');
      if (this.infoRevision <= infoRevision) this.rawInfo = info;
      this.state.stale = false; this.publish();
    }).catch(() => { if (this.valid(scope)) { const user = this.rawUser ? decodeUser(this.rawUser) : undefined; this.state.error = user?.unavailable || user?.deleted ? '' : '资料读取失败，可稍后刷新'; this.state.stale = !user?.unavailable && !user?.deleted; } })
      .finally(() => { if (this.flight === job) { this.flight = undefined; if (this.valid(scope)) { this.state.busy = false; this.changed(); } } });
    this.flight = job; return job;
  }
  private publish(): void {
    if (!this.rawUser || !this.valid(this.state.scope)) return;
    const user = decodeUser(this.rawUser), unavailable = user.deleted || user.unavailable;
    const info = unavailable ? undefined : this.rawInfo;
    const presence = decodeUserPresence(this.statusRevision > this.userFloor ? this.liveStatus : this.rawUser.status);
    const verification = info ? thirdPartyVerification(this.rawUser, info) : undefined;
    this.state.profile = { user, presence, presenceText: userPresenceLabel(presence, this.now()),
      bio: info ? displayUserText(asObject(info.bio).text, 4096) : '', birthday: info ? birthdateLabel(info.birthdate) : '',
      restriction: displayUserText(asObject(this.rawUser.restriction_info).restriction_reason, 512), infoLoaded: !!info,
      verificationBotId: verification?.botUserId || 0, verificationDescription: verification?.description || '' };
    if (this.expiry) clearTimeout(this.expiry); this.expiry = undefined;
    if (!unavailable && !user.isBot && presence.kind === 'online' && presence.until > this.now()) {
      const scope = this.state.scope;
      this.expiry = setTimeout(() => { this.expiry = undefined; if (this.valid(scope)) this.changed(); }, Math.min(2147483647, (presence.until - this.now()) * 1000 + 25));
    }
    this.changed();
  }
  private update(update: TdObject): void {
    if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') { this.close(this.state.scope); return; }
    const id = this.state.userId; if (!id || !this.valid(this.state.scope)) return;
    if (update['@type'] === 'updateUser' && numberValue(asObject(update.user).id) === id && asObject(update.user)['@type'] === 'user') {
      this.rawUser = asObject(update.user); this.userRevision = ++this.revision; this.userFloor = this.userRevision;
      const summary = decodeUser(this.rawUser);
      if (summary.unavailable || summary.deleted) { this.rawInfo = undefined; this.infoRevision = this.revision; this.state.stale = false; this.state.error = ''; }
    } else if (update['@type'] === 'updateUserStatus' && numberValue(update.user_id) === id) {
      this.liveStatus = update.status; this.statusRevision = ++this.revision;
    } else if (update['@type'] === 'updateUserFullInfo' && numberValue(update.user_id) === id) {
      this.infoRevision = ++this.revision;
      const info = asObject(update.user_full_info);
      this.rawInfo = info['@type'] === 'userFullInfo' && typeof asObject(info.bio).text === 'string' ? info : undefined;
      this.state.stale = !this.rawInfo;
      if (this.rawInfo) this.state.error = '';
    } else return;
    this.publish();
  }
}
