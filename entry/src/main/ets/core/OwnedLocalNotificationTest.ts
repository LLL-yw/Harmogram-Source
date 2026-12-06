import { systemNotificationTestContent, systemNotificationSoundTestContent } from './SystemNotificationSetup';
export type LocalNotificationTestKind = 'normal' | 'sound';
export interface LocalNotificationTestPort<T> {
  create(requestCode: number, uri: string): Promise<T>;
  publish(kind: LocalNotificationTestKind, label: string, agent: T): Promise<void>;
  cancelCard(kind: LocalNotificationTestKind, label: string): Promise<void>;
  cancelAgent(agent: T): Promise<void>;
}
interface Resource<T> { label: string; agent?: T; possibleCard: boolean; }
function validKind(kind: string): kind is LocalNotificationTestKind { return kind === 'normal' || kind === 'sound'; }
function uuid(value: unknown): value is string { return typeof value === 'string' && value.length === 36 && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value); }
function identity(value: string): boolean {
  const split = value.indexOf('.'), instance = value.slice(0, split);
  const match = /^[1-9]\d{0,9}$/.exec(instance);
  return split > 0 && !!match && match[0] === instance && Number(instance) <= 2147483647 && uuid(value.slice(split + 1));
}
export function isLocalTestOpenUri(value: unknown): boolean {
  return typeof value === 'string' && value.length <= 96 && value.startsWith('harmogram://local-test/v1.') && identity(value.slice('harmogram://local-test/v1.'.length));
}
export function isOwnedLocalNotificationTest(kind: LocalNotificationTestKind, id: unknown, label: unknown): boolean {
  if (!validKind(kind)) return false;
  const content = kind === 'sound' ? systemNotificationSoundTestContent() : systemNotificationTestContent();
  return id === content.id && typeof label === 'string' && (label === content.label || label.startsWith(content.label + '.') && identity(label.slice(content.label.length + 1)));
}
// Each page owns its exact native handles and nonce-labelled cards. A retained
// failed resource blocks replacement; explicit clear can recover it later.
export class OwnedLocalNotificationTest<T> {
  private static nextCode = 1000000;
  private static nextInstance = 0;
  private instance = ++OwnedLocalNotificationTest.nextInstance;
  private port: LocalNotificationTestPort<T>; private random: () => string; private closed = false;
  private revisions = new Map<LocalNotificationTestKind, number>(); private used = new Set<string>();
  private resources = new Map<LocalNotificationTestKind, Resource<T>>();
  private flights = new Map<LocalNotificationTestKind, Promise<void>>(); private clearing = new Map<LocalNotificationTestKind, Promise<void>>();
  private stopped: Promise<void> | undefined;
  constructor(port: LocalNotificationTestPort<T>, random: () => string) { this.port = port; this.random = random; }
  clean(): boolean { return !this.resources.size && !this.flights.size && !this.clearing.size; }
  publish(kind: LocalNotificationTestKind, current: () => boolean): Promise<void> {
    if (!validKind(kind) || this.closed || this.flights.has(kind) || this.clearing.has(kind)) return Promise.reject(new Error('本地测试资源正在处理'));
    const revision = (this.revisions.get(kind) || 0) + 1; this.revisions.set(kind, revision);
    const guard = (): void => { if (this.closed || this.revisions.get(kind) !== revision || current() !== true) throw new Error(); };
    let created = false;
    const job = Promise.resolve().then(async () => {
      guard(); await this.clearRecord(kind); guard();
      if (this.used.size >= 1000 || this.instance > 2147483647 || OwnedLocalNotificationTest.nextCode >= 1999999999) throw new Error();
      const nonce = this.random(); if (!uuid(nonce) || this.used.has(nonce)) throw new Error();
      this.used.add(nonce);
      const content = kind === 'sound' ? systemNotificationSoundTestContent() : systemNotificationTestContent();
      const identity = `${this.instance}.${nonce}`;
      const record: Resource<T> = { label: content.label + '.' + identity, possibleCard: false }; this.resources.set(kind, record); created = true;
      const agent = await this.port.create(++OwnedLocalNotificationTest.nextCode, 'harmogram://local-test/v1.' + identity);
      if (agent === undefined || agent === null) throw new Error();
      record.agent = agent; guard(); record.possibleCard = true;
      await this.port.publish(kind, record.label, agent); guard();
    }).finally(() => { if (this.flights.get(kind) === job) this.flights.delete(kind); });
    this.flights.set(kind, job);
    return job.catch(async () => { if (created) { try { await this.clear(kind); } catch (_) {} } throw new Error('本地测试提交暂无法确认，未自动重发'); });
  }
  private async clearRecord(kind: LocalNotificationTestKind): Promise<void> {
    const record = this.resources.get(kind); if (!record) return;
    let failed = false;
    if (record.possibleCard) {
      try { await this.port.cancelCard(kind, record.label); record.possibleCard = false; } catch (_) { failed = true; }
    }
    const agent = record.agent;
    if (agent !== undefined) {
      try { await this.port.cancelAgent(agent); record.agent = undefined; } catch (_) { failed = true; }
    }
    if (!record.possibleCard && record.agent === undefined && this.resources.get(kind) === record) this.resources.delete(kind);
    if (failed) throw new Error('本地测试资源清理暂无法确认');
  }
  clear(kind: LocalNotificationTestKind): Promise<void> {
    if (!validKind(kind)) return Promise.reject(new Error('本地测试类型无效'));
    const existing = this.clearing.get(kind); if (existing) return existing;
    this.revisions.set(kind, (this.revisions.get(kind) || 0) + 1); const flight = this.flights.get(kind);
    const job = Promise.resolve().then(async () => { if (flight) { try { await flight; } catch (_) {} } await this.clearRecord(kind); })
      .finally(() => { if (this.clearing.get(kind) === job) this.clearing.delete(kind); });
    this.clearing.set(kind, job); return job;
  }
  stop(): Promise<void> {
    if (this.stopped) return this.stopped;
    this.closed = true;
    this.stopped = Promise.allSettled([this.clear('normal'), this.clear('sound')]).then(results => { if (results.some(result => result.status === 'rejected')) throw new Error('本地测试资源待明确清理'); });
    return this.stopped;
  }
}
