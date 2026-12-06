export interface LockStorage { read(): Promise<boolean>; write(enabled: boolean): Promise<void>; }
export interface LockAuthentication { available(): Promise<boolean>; authenticate(): Promise<boolean>; cancel(): void; }
export interface LockSnapshot { ready: boolean; enabled: boolean; locked: boolean; available: boolean; busy: boolean; error: string; }
export function emptyLock(): LockSnapshot { return { ready: false, enabled: true, locked: true, available: false, busy: false, error: '' }; }

// The saved value is a policy flag. Credentials and biometric templates are handled only by the OS.
export class AppLock {
  private state = emptyLock();
  private storage: LockStorage;
  private authentication: LockAuthentication;
  private foreground = true;
  private epoch = 0;
  private flight?: Promise<void>;
  private listeners = new Set<() => void>();
  constructor(storage: LockStorage, authentication: LockAuthentication) { this.storage = storage; this.authentication = authentication; }
  snapshot(): LockSnapshot { return { ...this.state }; }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  private run(action: () => Promise<void>): Promise<void> {
    if (this.flight) return Promise.reject(new Error('请等待本次认证操作结束'));
    this.state.busy = true; this.state.error = '';
    const job = action().catch(() => { this.state.error = this.state.ready ? '认证或保存未完成，请明确重试；应用锁保持原保护状态' : '无法读取应用锁设置，内容保持隐藏，请重试'; throw new Error(this.state.error); })
      .finally(() => { if (this.flight === job) { this.flight = undefined; this.state.busy = false; this.changed(); } });
    this.flight = job; this.changed(); return job;
  }
  load(): Promise<void> {
    return this.run(async () => {
      if (!this.state.ready) {
        const enabled = await this.storage.read();
        if (typeof enabled !== 'boolean') throw new Error('应用锁设置格式无效');
        this.state.enabled = enabled; this.state.locked = enabled; this.state.ready = true;
      }
      this.state.available = await this.authentication.available().catch(() => false);
    });
  }
  visibility(visible: boolean): void {
    this.foreground = visible;
    if (!visible) this.lock();
  }
  lock(): void {
    ++this.epoch; this.authentication.cancel(); this.state.locked = !this.state.ready || this.state.enabled; this.changed();
  }
  private guard(epoch: number, current: () => boolean): void {
    if (!this.foreground || epoch !== this.epoch || !current()) throw new Error('认证已结束');
  }
  unlock(): Promise<void> {
    if (!this.state.ready || !this.state.enabled || !this.state.locked || !this.foreground) return Promise.reject(new Error('当前不能解锁'));
    const epoch = this.epoch;
    return this.run(async () => {
      if (!await this.authentication.authenticate()) throw new Error('未通过认证');
      this.guard(epoch, () => true); this.state.locked = false;
    });
  }
  change(enabled: boolean, current: () => boolean): Promise<void> {
    if (!this.state.ready || this.state.locked || !this.foreground || typeof enabled !== 'boolean' || enabled === this.state.enabled || !current()) return Promise.reject(new Error('应用锁设置不可修改'));
    const epoch = this.epoch;
    return this.run(async () => {
      if (!await this.authentication.authenticate()) throw new Error('未通过认证');
      this.guard(epoch, current);
      try {
        await this.storage.write(enabled);
        if (await this.storage.read() !== enabled) throw new Error('保存结果未确认');
        const stayUnlocked = this.foreground && epoch === this.epoch && current();
        this.state.enabled = enabled;
        this.state.locked = enabled && !stayUnlocked;
      } catch (_) {
        // A dispatched storage write may already have committed. Never turn an uncertain result into an unlocked app.
        this.state.enabled = true; this.state.locked = true; throw new Error('保存结果未确认');
      }
    });
  }
}
