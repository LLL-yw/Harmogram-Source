import { NotificationGroups } from './NotificationGroups';
import type { NotificationDeliveryCandidate } from './NotificationDeliveryMetadata';
import type { NotificationSourceSample, NotificationSourceBinding } from './NotificationDeliverySource';

export interface NotificationClickSource {
  prepare(group: number, id: number, expected?: NotificationSourceBinding): Promise<NotificationSourceSample>;
  binding(token: number): NotificationSourceBinding | undefined;
  sameSession(binding: NotificationSourceBinding): boolean;
  matchesBinding(token: number, binding: NotificationSourceBinding): boolean;
}
export interface NotificationClickTarget { lease: number; chatId: number; messageId: number; }
export interface NotificationClickSnapshot { available: boolean; published: boolean; claimed: boolean; busy: boolean; notice: string; }
interface Record { uri: string; group: number; id: number; identity: string; binding: NotificationSourceBinding; createdAt: number; }
interface Lease { target: NotificationClickTarget; record: Record; revision: number; sourceToken: number; }
const MAX_AGE = 86400000, MAX_NONCES = 10000;
function nonce(value: unknown): value is string { return typeof value === 'string' && value.length === 36 && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value); }
export function isNotificationClickUri(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 96) return false;
  const match = /^harmogram:\/\/notification\/v1\.([1-9]\d{0,9})\.([0-9a-f-]{36})$/.exec(value);
  return !!match && match[0] === value && Number(match[1]) <= 2147483647 && nonce(match[2]);
}
function identity(value: NotificationDeliveryCandidate): string {
  return JSON.stringify([value.connection, value.groupId, value.notificationId, value.chatId, value.messageId, value.settingsChatId, value.soundId, value.date, value.silent, value.showPreview]);
}

// In-memory capability only. Issue while source proof is fresh, claim on the OS
// event, resolve when navigation is safe, and consume once immediately before UI
// navigation. Clearing an OS card does not revoke an already accepted user tap.
export class NotificationClickIntent {
  private static nextInstance = 0; private static nextLease = 0;
  private instance = ++NotificationClickIntent.nextInstance;
  private groups: NotificationGroups; private source: NotificationClickSource; private now: () => number; private random: () => string; private owner: () => boolean;
  private closed = false; private failedClock = false; private lastTime = -1; private revision = 0; private used = new Set<string>(); private notice = '';
  private published: Record | undefined; private claimed: Record | undefined; private lease: Lease | undefined;
  private flight: { uri: string; job: Promise<NotificationClickTarget | undefined> } | undefined;
  private listeners = new Set<() => void>();
  constructor(groups: NotificationGroups, source: NotificationClickSource, now: () => number, random: () => string, owner: () => boolean) {
    this.groups = groups; this.source = source; this.now = now; this.random = random; this.owner = owner;
  }
  subscribe(listener: () => void): () => void { if (this.closed) return () => {}; this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): NotificationClickSnapshot { return { available: !this.closed && !this.failedClock && this.owner() && this.used.size < MAX_NONCES,
    published: !this.closed && !!this.published, claimed: !this.closed && !!this.claimed, busy: !this.closed && !!this.flight, notice: this.closed ? '' : this.notice }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  private clock(): number {
    if (this.failedClock) throw new Error();
    try { const time = this.now(); if (!Number.isSafeInteger(time) || time < 0 || time < this.lastTime) throw new Error(); this.lastTime = time; return time; }
    catch (_) { this.failedClock = true; throw new Error(); }
  }
  private current(record: Record): boolean {
    if (this.closed || !this.owner() || !this.source.sameSession(record.binding)) return false;
    const current = this.groups.deliveryCandidate(record.group, record.id), time = this.clock();
    return !!current && identity(current) === record.identity && time >= record.createdAt && time - record.createdAt <= MAX_AGE;
  }
  issue(group: number, id: number, sourceToken: number): string | undefined {
    try {
      if (this.closed || !this.owner() || this.used.size >= MAX_NONCES || this.instance > 2147483647 || !Number.isSafeInteger(sourceToken) || sourceToken <= 0) throw new Error();
      const candidate = this.groups.deliveryCandidate(group, id), binding = this.source.binding(sourceToken), time = this.clock();
      if (!candidate || !binding || binding.groupId !== group || binding.notificationId !== id || binding.notificationConnection !== candidate.connection ||
        !this.source.sameSession(binding) || time > Number.MAX_SAFE_INTEGER - MAX_AGE) throw new Error();
      const random = this.random(); if (!nonce(random) || this.used.has(random)) throw new Error();
      const uri = `harmogram://notification/v1.${this.instance}.${random}`;
      if (!isNotificationClickUri(uri)) throw new Error();
      this.used.add(random); this.published = { uri, group, id, identity: identity(candidate), binding: { ...binding }, createdAt: time }; this.notice = ''; this.changed(); return uri;
    } catch (_) { if (!this.closed) { this.notice = '通知点击来源暂无法生成'; this.changed(); } return undefined; }
  }
  clearPublished(): void { this.published = undefined; this.changed(); }
  claim(uri: string): boolean {
    if (!isNotificationClickUri(uri) || this.closed) return false;
    try {
      if (this.claimed?.uri === uri && this.current(this.claimed)) return true;
      const record = this.published;
      if (!record || record.uri !== uri || !this.current(record)) return false;
      this.published = undefined; this.claimed = record; this.lease = undefined; ++this.revision; this.notice = ''; this.changed(); return true;
    } catch (_) { return false; }
  }
  resolve(uri: string): Promise<NotificationClickTarget | undefined> {
    if (this.flight) return this.flight.uri === uri ? this.flight.job : Promise.resolve(undefined);
    const record = this.claimed;
    if (!record || record.uri !== uri || this.closed) return Promise.resolve(undefined);
    this.claimed = undefined; this.lease = undefined; const revision = this.revision;
    const job = this.read(record, revision).catch(() => {
      if (!this.closed && this.revision === revision) this.notice = '提醒来源已变化，请在应用内查看当前会话';
      return undefined;
    }).finally(() => { if (this.flight?.job === job) { this.flight = undefined; this.changed(); } });
    this.flight = { uri, job }; this.changed(); return job;
  }
  private async read(record: Record, revision: number): Promise<NotificationClickTarget> {
    if (!this.current(record) || revision !== this.revision) throw new Error();
    const proof = await this.source.prepare(record.group, record.id, record.binding);
    if (!this.current(record) || revision !== this.revision || !this.source.matchesBinding(proof.token, record.binding)) throw new Error();
    const candidate = this.groups.deliveryCandidate(record.group, record.id); if (!candidate) throw new Error();
    const target = { lease: ++NotificationClickIntent.nextLease, chatId: candidate.chatId, messageId: candidate.messageId };
    this.lease = { target, record, revision, sourceToken: proof.token }; this.notice = ''; return { ...target };
  }
  valid(target: NotificationClickTarget): boolean {
    const lease = this.lease;
    try { return !!lease && !!target && target.lease === lease.target.lease && target.chatId === lease.target.chatId && target.messageId === lease.target.messageId &&
      lease.revision === this.revision && this.current(lease.record) && this.source.matchesBinding(lease.sourceToken, lease.record.binding); }
    catch (_) { return false; }
  }
  consume(target: NotificationClickTarget): { chatId: number; messageId: number } | undefined {
    if (!this.valid(target)) return undefined;
    const current = this.lease; this.lease = undefined;
    return current ? { chatId: current.target.chatId, messageId: current.target.messageId } : undefined;
  }
  discard(uri?: string): void {
    if (uri !== undefined) {
      const claimed = this.claimed?.uri === uri, leased = this.lease?.record.uri === uri;
      if (!claimed && !leased && this.flight?.uri !== uri) return;
      if (claimed) this.claimed = undefined;
      if (leased) this.lease = undefined;
    } else { this.claimed = undefined; this.lease = undefined; }
    ++this.revision; this.notice = ''; this.changed();
  }
  stop(): void { if (!this.closed) { this.closed = true; this.published = undefined; this.claimed = undefined; this.lease = undefined; this.used.clear(); ++this.revision; this.changed(); this.listeners.clear(); } }
}
