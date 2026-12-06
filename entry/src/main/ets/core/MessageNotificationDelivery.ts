import { NotificationGroups } from './NotificationGroups';
import type { NotificationDeliveryCandidate } from './NotificationDeliveryMetadata';
import { GenericMessageNotification } from './GenericMessageNotification';
import type { GenericMessageNotificationAdapter, GenericMessageNotificationSnapshot, MessageNotificationSourceReader } from './GenericMessageNotification';

export interface MessageNotificationSource extends MessageNotificationSourceReader { subscribeInvalidation(listener: () => void): () => void; }
export interface MessageNotificationDeliverySnapshot extends GenericMessageNotificationSnapshot { queued: number; }
function identity(value: NotificationDeliveryCandidate): string {
  return JSON.stringify([value.connection, value.groupId, value.notificationId, value.chatId, value.messageId, value.settingsChatId, value.soundId, value.date, value.silent, value.showPreview]);
}
interface Intent { group: number; id: number; }

// Connection-local, bounded, new-events-only delivery. Enabling establishes a
// baseline; foreground arrivals and failed attempts are never replayed later.
export class MessageNotificationDelivery {
  private groups: NotificationGroups; private controller: GenericMessageNotification; private configure: () => Promise<void>; private owner: () => boolean;
  private foreground: boolean; private enabled = false; private closed = false; private epoch = 0; private error = '';
  private seen = new Set<string>(); private queue: Intent[] = []; private published: NotificationDeliveryCandidate | undefined;
  private loop: Promise<void> | undefined; private clearing: Promise<void> | undefined; private enabling: Promise<void> | undefined; private stopped: Promise<void> | undefined;
  private ungroup: () => void; private unsource: () => void; private uncontroller: () => void; private listeners = new Set<() => void>();
  constructor(groups: NotificationGroups, source: MessageNotificationSource, adapter: GenericMessageNotificationAdapter, configure: () => Promise<void>, owner: () => boolean, foreground: boolean = true) {
    this.groups = groups; this.configure = configure; this.owner = owner; this.foreground = foreground;
    this.controller = new GenericMessageNotification(source, adapter, owner, foreground);
    this.ungroup = groups.subscribe(() => this.observe());
    this.unsource = source.subscribeInvalidation(() => { this.queue = []; if (!this.owner()) this.enabled = false; this.revoke(); this.changed(); });
    this.uncontroller = this.controller.subscribe(() => this.changed());
  }
  subscribe(listener: () => void): () => void { if (this.closed) return () => {}; this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): MessageNotificationDeliverySnapshot { const state = this.controller.snapshot(); return { ...state, enabled: this.enabled && state.enabled, busy: state.busy || !!this.loop || !!this.enabling || !!this.clearing, queued: this.queue.length, error: state.error || this.error }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  private baseline(): void { this.seen.clear(); for (const group of this.groups.snapshot().groups) for (const item of group.notifications) this.seen.add(`${group.id}:${item.id}`); }
  enable(): Promise<void> {
    if (this.enabling) return this.enabling;
    if (this.enabled && this.controller.snapshot().enabled) return Promise.resolve();
    if (this.closed || !this.owner() || this.loop || this.clearing || this.groups.snapshot().unavailable) return Promise.reject(new Error('当前不能开启消息提醒'));
    const epoch = ++this.epoch; this.enabled = false; this.error = ''; this.queue = [];
    const job = this.start(epoch).catch(async () => {
      if (!this.closed && epoch === this.epoch) { this.enabled = false; this.error = '消息提醒未能开启，请先核对系统许可和应用内提醒读取'; }
      try { await this.controller.disable(); } catch (_) {}
      throw new Error('消息提醒未能开启');
    }).finally(() => { if (this.enabling === job) { this.enabling = undefined; this.changed(); } });
    this.enabling = job; this.changed(); return job;
  }
  private async start(epoch: number): Promise<void> {
    await this.controller.enable(); if (this.closed || epoch !== this.epoch || !this.owner()) throw new Error();
    await this.configure(); if (this.closed || epoch !== this.epoch || !this.owner() || this.groups.snapshot().unavailable) throw new Error();
    this.baseline(); this.enabled = true;
  }
  private observe(): void {
    if (this.closed) return;
    if (!this.owner() || this.groups.snapshot().unavailable) { this.enabled = false; this.queue = []; this.revoke(); this.changed(); return; }
    if (this.published) {
      const next = this.groups.deliveryCandidate(this.published.groupId, this.published.notificationId);
      if (!next || identity(next) !== identity(this.published)) this.revoke();
    }
    if (!this.enabled || !this.controller.snapshot().enabled) return;
    for (const group of this.groups.snapshot().groups) for (const item of group.notifications) {
      const key = `${group.id}:${item.id}`; if (this.seen.has(key)) continue;
      this.seen.add(key);
      if (this.seen.size > 10000) { this.overflow(); return; }
      if (!this.foreground && this.groups.deliveryCandidate(group.id, item.id)) this.queue.push({ group: group.id, id: item.id });
      if (this.queue.length > 25) { this.overflow(); return; }
    }
    this.pump(); this.changed();
  }
  private overflow(): void {
    this.enabled = false; this.queue = []; this.error = '提醒处理数量超出本次连接范围，已停止发布；请清理后手动重新开启';
    this.revoke(); this.controller.disable().catch(() => undefined); this.changed();
  }
  private revoke(): void {
    this.published = undefined;
    if (this.clearing || this.closed) return;
    const state = this.controller.snapshot();
    if (!state.submitted && !state.busy) return;
    // Revocation never retries a cleanup that has already failed.
    if (state.cleanupRequired) { this.enabled = false; this.queue = []; return; }
    const job = this.controller.revoke().catch(() => { this.enabled = false; this.queue = []; this.error = '消息提醒清理未能确认，请明确重试清理'; }).finally(() => { if (this.clearing === job) { this.clearing = undefined; this.changed(); } });
    this.clearing = job;
  }
  private pump(): void {
    if (this.loop || !this.enabled || this.closed || !this.owner() || this.foreground || !this.queue.length) return;
    const job = this.work().finally(() => { if (this.loop === job) { this.loop = undefined; this.changed(); if (this.queue.length) this.pump(); } });
    this.loop = job;
  }
  private async work(): Promise<void> {
    while (this.enabled && !this.closed && this.owner() && !this.foreground && this.queue.length) {
      if (this.clearing) await this.clearing;
      if (!this.enabled || this.closed || this.foreground) break;
      const intent = this.queue.shift(); if (!intent) break;
      const candidate = this.groups.deliveryCandidate(intent.group, intent.id); if (!candidate) continue;
      try {
        const result = await this.controller.publish(intent.group, intent.id);
        if (result === 'submitted' && this.groups.deliveryCurrent(candidate)) this.published = candidate;
      } catch (_) { /* A failed attempt stays observed and is never replayed. */ }
      if (!this.controller.snapshot().enabled) { this.enabled = false; this.queue = []; }
    }
  }
  disable(): Promise<void> { ++this.epoch; this.enabled = false; this.queue = []; this.published = undefined; this.changed(); return this.controller.disable(); }
  clear(): Promise<void> { this.queue = []; this.published = undefined; this.error = ''; this.changed(); return this.controller.clear(); }
  visibility(foreground: boolean): Promise<void> { this.foreground = typeof foreground === 'boolean' ? foreground : true; if (this.foreground) { this.queue = []; this.published = undefined; } return this.controller.visibility(foreground); }
  stop(): Promise<void> {
    if (this.stopped) return this.stopped;
    this.closed = true; ++this.epoch; this.enabled = false; this.queue = []; this.published = undefined; this.seen.clear();
    this.ungroup(); this.unsource(); this.uncontroller(); this.changed(); this.listeners.clear();
    this.stopped = this.controller.stop(); return this.stopped;
  }
}
