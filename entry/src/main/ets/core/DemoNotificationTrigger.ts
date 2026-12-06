import { asObject } from './Models';
import { TdClient } from './TdClient';

export interface DemoNotificationTriggerSnapshot { available: boolean; pending: boolean; notice: string; error: string; }
export interface DemoNotificationTimer {
  later(callback: () => void, delay: number): ReturnType<typeof setTimeout>;
  cancel(handle: ReturnType<typeof setTimeout>): void;
}
export function emptyDemoNotificationTrigger(): DemoNotificationTriggerSnapshot { return { available: false, pending: false, notice: '', error: '' }; }
const localTimer: DemoNotificationTimer = { later: (callback, delay) => setTimeout(callback, delay), cancel: handle => clearTimeout(handle) };

// Explicit local synthetic events only. No custom TDLib RPC or automatic OS
// permission/publishing. A late callback cannot borrow another client session.
export class DemoNotificationTrigger {
  private client: TdClient; private allowed: () => boolean; private now: (() => number) | undefined; private timer: DemoNotificationTimer;
  private closed = false; private epoch = 0; private lastTime = -1; private clockFailed = false;
  private pending = false; private notice = ''; private error = ''; private handle: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>(); private unsubscribe: () => void;
  constructor(client: TdClient, allowed: () => boolean, now?: () => number, timer: DemoNotificationTimer = localTimer) {
    this.client = client; this.allowed = allowed; this.now = now; this.timer = timer;
    this.unsubscribe = client.subscribe(update => {
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady' ||
        update['@type'] === 'updateConnectionState' && asObject(update.state)['@type'] !== 'connectionStateReady') this.cancel();
    });
  }
  subscribe(listener: () => void): () => void { if (this.closed) return () => {}; this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private available(): boolean { return !this.closed && !this.clockFailed && this.allowed() && !!this.now && this.client.demoNotificationGeneration > 0; }
  snapshot(): DemoNotificationTriggerSnapshot { const available = this.available(); return { available, pending: available && this.pending, notice: this.closed ? '' : this.notice, error: this.closed ? '' : this.error }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  private clock(): number {
    if (!this.now || this.clockFailed) throw new Error();
    try { const time = this.now(); if (!Number.isSafeInteger(time) || time < 0 || time < this.lastTime) throw new Error(); this.lastTime = time; return time; }
    catch (_) { this.clockFailed = true; throw new Error(); }
  }
  schedule(current: () => boolean): void {
    if (this.pending) throw new Error('已有一条合成提醒等待触发');
    const epoch = ++this.epoch; this.notice = ''; this.error = '';
    try {
      if (!this.available() || typeof current !== 'function' || current() !== true) throw new Error();
      const generation = this.client.demoNotificationGeneration, at = this.clock();
      if (at > Number.MAX_SAFE_INTEGER - 15000) throw new Error();
      this.pending = true;
      const handle = this.timer.later(() => this.fire(epoch, generation, at + 10000, current), 10000);
      if (this.pending && this.epoch === epoch) {
        this.handle = handle; this.notice = '将在10秒后模拟一条新提醒；可将应用退到后台，或明确取消';
      } else this.timer.cancel(handle);
    } catch (_) {
      this.pending = false; this.handle = undefined; this.error = '当前离线连接、计时或提醒开关无法确认，未安排演示'; this.changed();
      throw new Error('合成提醒无法安排');
    }
    this.changed();
  }
  private fire(epoch: number, generation: number, due: number, current: () => boolean): void {
    if (this.closed || epoch !== this.epoch || !this.pending) return;
    this.pending = false; this.handle = undefined; this.notice = ''; this.error = '';
    try {
      const time = this.clock();
      if (!this.available() || this.client.demoNotificationGeneration !== generation || current() !== true || time < due || time - due > 5000) {
        this.notice = '连接、提醒开关或触发时机已变化，已取消这次演示'; this.changed(); return;
      }
      this.client.triggerDemoNotification(generation);
      this.notice = '合成提醒事件已触发；实际系统展示取决于前后台、声音策略和通知许可';
    } catch (_) { this.error = '合成提醒触发结果暂无法确认，未自动重试'; }
    this.changed();
  }
  cancel(): void {
    if (!this.pending) return;
    ++this.epoch; this.pending = false;
    const handle = this.handle; this.handle = undefined; this.error = '';
    try { if (handle !== undefined) this.timer.cancel(handle); }
    catch (_) { this.error = this.closed ? '' : '演示已取消，计时器清理暂无法确认；旧回调不会触发提醒'; }
    this.notice = this.closed ? '' : '待触发的合成提醒已取消'; this.changed();
  }
  stop(): void { if (!this.closed) { this.closed = true; this.cancel(); this.unsubscribe(); this.listeners.clear(); } }
}
