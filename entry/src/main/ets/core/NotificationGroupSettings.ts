import type { TdObject } from './Models';
import { TdClient } from './TdClient';

export interface NotificationGroupSettingsSnapshot {
  loaded: boolean;
  busy: boolean;
  groupLimit: number;
  groupSize: number;
  error: string;
}
export function emptyNotificationGroupSettings(): NotificationGroupSettingsSnapshot {
  return { loaded: false, busy: false, groupLimit: 0, groupSize: 0, error: '' };
}
function option(value: TdObject, size: boolean): number {
  // The pinned OptionManager returns Empty for unset options; NotificationManager
  // applies these exact defaults. Unknown/malformed values are not defaults.
  if (value['@type'] === 'optionValueEmpty') return size ? 10 : 0;
  if (value['@type'] !== 'optionValueInteger' || typeof value.value !== 'string' || !/^(0|[1-9]\d?)$/.test(value.value)) throw new Error();
  const number = Number(value.value);
  if (number < (size ? 1 : 0) || number > 25) throw new Error();
  return number;
}

// Explicit local TDLib options, independent of OS permission and delivery.
export class NotificationGroupSettings {
  private client: TdClient;
  private allowed: () => boolean;
  private mode: boolean;
  private epoch = 0;
  private closed = false;
  private state = emptyNotificationGroupSettings();
  private flight: { intent: string; job: Promise<void> } | undefined;
  private listeners = new Set<() => void>();
  constructor(client: TdClient, allowed: () => boolean) { this.client = client; this.allowed = allowed; this.mode = client.synthetic; }
  subscribe(listener: () => void): () => void { if (this.closed) return () => {}; this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): NotificationGroupSettingsSnapshot { return { ...this.state, busy: !this.closed && !!this.flight }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  private guard(epoch: number): void {
    if (this.closed || !this.allowed() || this.client.synthetic !== this.mode || epoch !== this.epoch) throw new Error();
  }
  refresh(): Promise<void> { return this.run('read'); }
  enable(): Promise<void> { return this.run('enable'); }
  private run(intent: string): Promise<void> {
    try { this.guard(this.epoch); } catch (_) { return Promise.reject(new Error('请在当前账号连接就绪后重新读取提醒')); }
    if (this.flight) return this.flight.intent === intent ? this.flight.job : Promise.reject(new Error('提醒读取配置正在核对'));
    const epoch = ++this.epoch;
    this.state = { ...this.state, error: '' };
    const job = this.work(epoch, intent).catch(() => {
      if (!this.closed && epoch === this.epoch) this.state = { ...emptyNotificationGroupSettings(), error: '提醒读取暂无法确认，请重新读取后再试' };
      throw new Error('提醒读取暂无法确认，请重新读取后再试');
    }).finally(() => { if (this.flight?.job === job) { this.flight = undefined; this.changed(); } });
    this.flight = { intent, job }; this.changed(); return job;
  }
  private async read(epoch: number, name: string, size: boolean): Promise<number> {
    const value = await this.client.request('getOption', { name }); this.guard(epoch); return option(value, size);
  }
  private async work(epoch: number, intent: string): Promise<void> {
    let count = await this.read(epoch, 'notification_group_count_max', false);
    const size = await this.read(epoch, 'notification_group_size_max', true);
    if (intent === 'enable' && count === 0) {
      this.guard(epoch);
      const result = await this.client.request('setOption', { name: 'notification_group_count_max', value: { '@type': 'optionValueInteger', value: '25' } });
      this.guard(epoch); if (result['@type'] !== 'ok') throw new Error();
      count = await this.read(epoch, 'notification_group_count_max', false);
      if (count !== 25) throw new Error();
    }
    this.guard(epoch); this.state = { loaded: true, busy: false, groupLimit: count, groupSize: size, error: '' };
  }
  suspend(): void { if (!this.closed) { ++this.epoch; this.state = emptyNotificationGroupSettings(); this.changed(); } }
  stop(): void { if (!this.closed) { ++this.epoch; this.closed = true; this.state = emptyNotificationGroupSettings(); this.changed(); this.listeners.clear(); } }
}
