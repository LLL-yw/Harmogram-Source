import type { NotificationSourceSample } from './NotificationDeliverySource';

export interface MessageNotificationSourceReader {
  prepare(group: number, id: number): Promise<NotificationSourceSample>;
  sample(token: number): NotificationSourceSample | undefined;
}
export interface MessageNotificationReference { groupId: number; notificationId: number; sourceToken: number; }
export interface GenericMessageNotificationAdapter {
  enabled(): Promise<boolean>;
  initialize(current: () => boolean): Promise<void>;
  supportsSilent(): boolean;
  publish(silent: boolean, current: () => boolean, reference: MessageNotificationReference): Promise<void>;
  cancel(): Promise<void>;
}
export interface GenericMessageNotificationSnapshot {
  enabled: boolean; busy: boolean; submitted: boolean; cleanupRequired: boolean; notice: string; error: string;
}
export type GenericMessageNotificationResult = 'submitted' | 'muted' | 'unsupported' | 'permission' | 'blocked' | 'cancelled';
export function genericMessageNotificationContent(synthetic: boolean = false): { id: number; title: string; text: string } {
  return { id: 2147483501, title: synthetic ? 'Harmogram · 离线演示' : 'Harmogram', text: synthetic ? '你有一条合成演示提醒，请打开 Harmogram 查看。' : '你有新消息，请打开 Harmogram 查看。' };
}
export function genericMessageNotificationLabel(nonce: string): string {
  if (typeof nonce !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(nonce)) throw new Error('提醒来源无法初始化');
  return `harmogram.message.v1.${nonce}`;
}
export function isOwnedGenericMessageNotification(id: unknown, label: unknown): boolean {
  return id === 2147483501 && typeof label === 'string' && /^harmogram\.message\.v1\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(label);
}
export function supportsSilentMessageNotification(api: number): boolean { return Number.isInteger(api) && api >= 23; }
// Pinned NotificationKit cancel(id,label): exact "notification does not exist".
export function genericMessageNotificationAlreadyAbsent(code: unknown): boolean { return code === 1600007; }
export function messageNotificationAgentAlreadyInvalid(code: unknown): boolean { return code === 16000151; }
function sourceSample(value: NotificationSourceSample | undefined): value is NotificationSourceSample {
  return !!value && Number.isSafeInteger(value.token) && value.token > 0 && typeof value.muted === 'boolean' &&
    typeof value.previewAllowed === 'boolean' && ['off', 'default', 'custom'].includes(value.sound);
}

// One generic notification owned by one connection-specific adapter. Explicit
// calls only; no replay, retry, permission request or background scheduling.
export class GenericMessageNotification {
  private source: MessageNotificationSourceReader; private adapter: GenericMessageNotificationAdapter; private owner: () => boolean;
  private foreground: boolean; private enabled = false; private closed = false; private epoch = 0;
  private possible = false; private submitted = false; private cleanupRequired = false;
  private notice = ''; private error = ''; private listeners = new Set<() => void>();
  private enabling: Promise<void> | undefined;
  private publishing: { group: number; id: number; job: Promise<GenericMessageNotificationResult> } | undefined;
  private cleaning: Promise<void> | undefined;
  private stopped: Promise<void> | undefined;
  constructor(source: MessageNotificationSourceReader, adapter: GenericMessageNotificationAdapter, owner: () => boolean, foreground: boolean = true) {
    this.source = source; this.adapter = adapter; this.owner = owner; this.foreground = foreground;
  }
  subscribe(listener: () => void): () => void { if (this.closed) return () => {}; this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): GenericMessageNotificationSnapshot { return { enabled: this.enabled && !this.closed && this.owner(), busy: !!this.enabling || !!this.publishing || !!this.cleaning, submitted: this.submitted, cleanupRequired: this.cleanupRequired, notice: this.notice, error: this.error }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  private current(epoch: number): boolean { return !this.closed && this.owner() && epoch === this.epoch; }
  enable(): Promise<void> {
    if (this.enabling) return this.enabling;
    if (this.enabled && !this.closed && this.owner()) return Promise.resolve();
    if (this.closed || !this.owner() || this.publishing || this.cleaning || this.cleanupRequired) return Promise.reject(new Error('请先完成提醒清理再启用'));
    this.enabled = false; this.error = ''; this.notice = ''; const epoch = ++this.epoch;
    const job = this.start(epoch).catch(() => {
      if (this.current(epoch)) { this.enabled = false; this.error = '系统消息提醒暂无法启用，请重新核对'; }
      throw new Error('系统消息提醒暂无法启用');
    }).finally(() => { if (this.enabling === job) { this.enabling = undefined; this.changed(); } });
    this.enabling = job; this.changed(); return job;
  }
  private async start(epoch: number): Promise<void> {
    const permission = await this.adapter.enabled(); if (!this.current(epoch) || permission !== true) throw new Error();
    await this.adapter.initialize(() => this.current(epoch)); if (!this.current(epoch)) throw new Error();
    this.enabled = true; this.notice = '本次连接已开启通用消息提醒；仅处理之后明确到达的新提醒';
  }
  publish(group: number, id: number): Promise<GenericMessageNotificationResult> {
    if (this.publishing) return this.publishing.group === group && this.publishing.id === id ? this.publishing.job : Promise.reject(new Error('提醒正在核对'));
    if (!this.enabled || this.closed || !this.owner() || this.foreground || this.enabling || this.cleaning || this.cleanupRequired) return Promise.reject(new Error('当前不能发布系统消息提醒'));
    const epoch = ++this.epoch; this.notice = ''; this.error = '';
    const job = this.work(epoch, group, id).finally(() => { if (this.publishing?.job === job) { this.publishing = undefined; this.changed(); } });
    this.publishing = { group, id, job }; this.changed(); return job;
  }
  private async work(epoch: number, group: number, id: number): Promise<GenericMessageNotificationResult> {
    let sent = false;
    try {
      await this.cleanup(); if (!this.current(epoch) || !this.enabled || this.foreground) return 'cancelled';
      const proof = await this.source.prepare(group, id);
      if (!this.current(epoch) || !this.enabled || this.foreground) return 'cancelled';
      if (!sourceSample(proof)) throw new Error();
      if (proof.muted) { this.notice = '此提醒当前静音，未发布系统提醒'; return 'muted'; }
      if (!['off', 'default'].includes(proof.sound) || proof.sound === 'off' && this.adapter.supportsSilent() !== true) {
        this.notice = '当前声音策略暂不支持系统投递，可在应用内查看提醒'; return 'unsupported';
      }
      const current = (): boolean => {
        const value = this.source.sample(proof.token);
        return this.current(epoch) && this.enabled && !this.foreground && sourceSample(value) && value.token === proof.token && !value.muted && value.sound === proof.sound;
      };
      const permission = await this.adapter.enabled();
      if (!this.current(epoch) || !this.enabled || this.foreground) return 'cancelled';
      if (permission !== true) { this.enabled = false; this.notice = '系统通知许可已变化，请重新读取后手动开启'; return 'permission'; }
      if (!current()) return 'blocked';
      this.possible = true; sent = true;
      await this.adapter.publish(proof.sound === 'off', current, { groupId: group, notificationId: id, sourceToken: proof.token });
      if (!current()) { await this.cleanup(); return 'cancelled'; }
      this.submitted = true; this.notice = '通用消息提醒请求已提交，实际展示以系统通知设置为准'; return 'submitted';
    } catch (_) {
      if (sent) {
        try { await this.cleanup(); } catch (_) { /* Keep cleanupRequired latched. */ }
      }
      if (this.current(epoch)) this.error = this.cleanupRequired ? '提醒清理暂无法确认，已停止后续发布；请明确重试清理' : '此提醒来源或系统提交暂无法确认，未自动重试';
      return this.current(epoch) ? 'blocked' : 'cancelled';
    }
  }
  private cleanup(): Promise<void> {
    if (this.cleaning) return this.cleaning;
    if (!this.possible && !this.cleanupRequired) return Promise.resolve();
    const job = Promise.resolve().then(() => this.adapter.cancel()).then(() => { this.possible = false; this.submitted = false; this.cleanupRequired = false; }).catch(() => {
      this.cleanupRequired = true; this.enabled = false; this.error = '提醒清理暂无法确认，请明确重试清理'; throw new Error('提醒清理暂无法确认');
    }).finally(() => { if (this.cleaning === job) { this.cleaning = undefined; this.changed(); } });
    this.cleaning = job; return job;
  }
  private async afterWork(retryCleanup: boolean = false): Promise<void> {
    const start = this.enabling, sent = this.publishing?.job;
    if (start) { try { await start; } catch (_) {} }
    if (sent) { try { await sent; } catch (_) {} }
    if (this.cleanupRequired && !retryCleanup) throw new Error('请明确重试提醒清理');
    await this.cleanup();
  }
  disable(): Promise<void> { ++this.epoch; this.enabled = false; this.notice = ''; this.changed(); return this.afterWork(); }
  revoke(): Promise<void> { ++this.epoch; this.notice = ''; this.changed(); return this.afterWork(); }
  clear(): Promise<void> {
    ++this.epoch; this.notice = ''; this.changed();
    return this.afterWork(true).then(() => { this.error = ''; this.notice = '通用消息提醒已清除'; this.changed(); });
  }
  visibility(foreground: boolean): Promise<void> {
    if (typeof foreground !== 'boolean') {
      this.foreground = true; ++this.epoch; this.changed();
      return this.afterWork().then(() => { throw new Error('前后台状态无法确认'); });
    }
    this.foreground = foreground;
    if (foreground) { ++this.epoch; this.changed(); return this.afterWork(); }
    return Promise.resolve();
  }
  stop(): Promise<void> {
    if (this.stopped) return this.stopped;
    if (!this.closed) { this.closed = true; ++this.epoch; this.enabled = false; this.notice = ''; this.changed(); this.listeners.clear(); }
    this.stopped = this.afterWork(); return this.stopped;
  }
}
