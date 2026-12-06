import { isNotificationClickUri } from './NotificationClickIntent';

export interface NotificationAgentPort<T> { create(uri: string | undefined, requestCode: number): Promise<T>; cancel(agent: T): Promise<void>; }
// Retain every returned native handle until cancellation is confirmed. Cleanup
// waits for late creation, never overwrites a failed handle, and is explicit.
export class OwnedNotificationAgent<T> {
  private port: NotificationAgentPort<T>; private agent: T | undefined; private epoch = 0; private closed = false;
  private creating: Promise<T> | undefined; private clearing: Promise<void> | undefined; private stopped: Promise<void> | undefined;
  constructor(port: NotificationAgentPort<T>) { this.port = port; }
  prepare(uri: string | undefined, requestCode: number, current: () => boolean): Promise<T> {
    if (this.closed || this.agent !== undefined || this.creating || this.clearing || !Number.isInteger(requestCode) || requestCode <= 0 || requestCode > 2147483647 || uri !== undefined && !isNotificationClickUri(uri)) return Promise.reject(new Error('提醒点击资源尚不可创建'));
    const epoch = this.epoch;
    const job = Promise.resolve().then(() => { if (this.closed || epoch !== this.epoch || current() !== true) throw new Error(); return this.port.create(uri, requestCode); }).then(agent => {
      if (agent === undefined || agent === null) throw new Error();
      this.agent = agent;
      if (this.closed || epoch !== this.epoch || current() !== true) throw new Error();
      return agent;
    }).finally(() => { if (this.creating === job) this.creating = undefined; });
    this.creating = job; return job;
  }
  clear(): Promise<void> {
    if (this.clearing) return this.clearing;
    ++this.epoch; const creating = this.creating;
    const job = Promise.resolve().then(async () => {
      if (creating) { try { await creating; } catch (_) {} }
      const agent = this.agent; if (agent === undefined) return;
      await this.port.cancel(agent);
      if (this.agent === agent) this.agent = undefined;
    }).finally(() => { if (this.clearing === job) this.clearing = undefined; });
    this.clearing = job; return job;
  }
  stop(): Promise<void> { if (this.stopped) return this.stopped; this.closed = true; this.stopped = this.clear(); return this.stopped; }
}
