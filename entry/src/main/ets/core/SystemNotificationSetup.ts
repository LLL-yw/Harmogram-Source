export interface SystemNotificationSetupAdapter {
  enabled(): Promise<boolean>;
  requestPermission(): Promise<void>;
  openSettings(): Promise<void>;
  publishTest(current: () => boolean): Promise<void>;
  cancelTest(current?: () => boolean): Promise<void>;
  supportsSoundTest?(): boolean;
  publishSoundTest?(current: () => boolean): Promise<void>;
  cancelSoundTest?(current?: () => boolean): Promise<void>;
  close?(): Promise<void>;
}
export interface SystemNotificationSetupSnapshot {
  enabled: boolean | null;
  busy: boolean;
  notice: string;
  error: string;
}
export interface SystemNotificationTestContent { id: number; label: string; title: string; text: string; }
export function systemNotificationTestContent(): SystemNotificationTestContent {
  return { id: 2147483600, label: 'harmogram.system-test.v1', title: 'Harmogram · 本地测试', text: '这是一条本地测试提醒，不是 Telegram 消息推送。点击返回 Harmogram。' };
}
export function supportsLocalNotificationSoundTest(api: number): boolean { return Number.isInteger(api) && api >= 12; }
export function systemNotificationSoundTestContent(): SystemNotificationTestContent {
  return { id: 2147483599, label: 'harmogram.system-sound-test.v1', title: 'Harmogram · 合成声音测试', text: '这是一条使用打包合成短音频的本地测试提醒，不是 Telegram 消息。点击返回 Harmogram。' };
}
export function notificationTestSoundResource(): string { return 'harmogram_notification_test.wav'; }
export function emptySystemNotificationSetup(): SystemNotificationSetupSnapshot { return { enabled: null, busy: false, notice: '', error: '' }; }

// No TDLib, account, message or media data enters this one-shot setup flow.
export class SystemNotificationSetup {
  private adapter: SystemNotificationSetupAdapter;
  private state = emptySystemNotificationSetup();
  private closed = false;
  private epoch = 0;
  private flight: { intent: string; job: Promise<void> } | undefined;
  private listeners = new Set<() => void>();
  constructor(adapter: SystemNotificationSetupAdapter) { this.adapter = adapter; }
  subscribe(listener: () => void): () => void { if (this.closed) return () => {}; this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): SystemNotificationSetupSnapshot { return { ...this.state, busy: !this.closed && !!this.flight }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  private current(epoch: number): boolean { return !this.closed && epoch === this.epoch; }
  private guard(epoch: number): void { if (!this.current(epoch)) throw new Error(); }
  private async enabled(epoch: number): Promise<boolean> { const enabled = await this.adapter.enabled(); this.guard(epoch); if (typeof enabled !== 'boolean') throw new Error(); return enabled; }
  refresh(): Promise<void> { return this.run('read'); }
  requestPermission(): Promise<void> { return this.run('permission'); }
  openSettings(): Promise<void> { return this.run('settings'); }
  test(): Promise<void> { return this.run('test'); }
  testSound(): Promise<void> { return this.run('sound'); }
  clearSoundTest(): Promise<void> { return this.run('clear-sound'); }
  clearTest(): Promise<void> { return this.run('clear'); }
  private run(intent: string): Promise<void> {
    if (this.closed) return Promise.reject(new Error('通知设置页面已关闭'));
    if (this.flight) return this.flight.intent === intent ? this.flight.job : Promise.reject(new Error('通知操作正在进行'));
    const epoch = ++this.epoch; this.state = { ...this.state, notice: '', error: '' };
    const job = this.work(epoch, intent).catch(() => {
      if (this.current(epoch)) this.state = { ...this.state, error: intent === 'test' || intent === 'sound' ? '测试提醒暂无法确认，请先检查系统通知栏后再试；未自动重试' : '系统通知状态暂无法确认，请重新读取' };
      throw new Error('系统通知操作暂无法确认');
    }).finally(() => { if (this.flight?.job === job) { this.flight = undefined; this.changed(); } });
    this.flight = { intent, job }; this.changed(); return job;
  }
  private async work(epoch: number, intent: string): Promise<void> {
    if (intent === 'clear-sound') {
      if (!this.adapter.cancelSoundTest) throw new Error();
      await this.adapter.cancelSoundTest(() => this.current(epoch)); this.guard(epoch); this.state.notice = '本地合成声音测试提醒已清除'; return;
    }
    if (intent === 'clear') { await this.adapter.cancelTest(() => this.current(epoch)); this.guard(epoch); this.state.notice = '本地测试提醒已清除'; return; }
    if (intent === 'settings') { this.state.enabled = null; await this.adapter.openSettings(); this.guard(epoch); this.state.notice = '已请求打开系统通知设置，调整后请重新读取许可'; return; }
    if (intent === 'sound' && (this.adapter.supportsSoundTest?.() !== true || !this.adapter.publishSoundTest)) throw new Error();
    this.state.enabled = null;
    let enabled = await this.enabled(epoch); this.state.enabled = enabled;
    if (intent === 'permission' && !enabled) {
      try { await this.adapter.requestPermission(); } catch (_) { /* Re-read the actual OS setting, never infer consent. */ }
      this.guard(epoch); enabled = await this.enabled(epoch); this.state.enabled = enabled;
    }
    if (intent === 'permission') this.state.notice = enabled ? '系统通知已允许；可单独发送一条本地测试提醒' : '系统通知尚未开启，可稍后重试或在系统设置中调整';
    if (intent === 'test' || intent === 'sound') {
      if (!enabled) { this.state.notice = '请先允许系统通知，再明确发送测试提醒'; return; }
      if (intent === 'sound') await this.adapter.publishSoundTest!(() => this.current(epoch));
      else await this.adapter.publishTest(() => this.current(epoch));
      this.guard(epoch);
      this.state.notice = intent === 'sound' ? '合成声音测试请求已提交，是否响铃仍以系统声音和渠道设置为准' : '测试提醒请求已提交，具体展示以系统通知设置为准';
    }
  }
  stop(): void {
    if (!this.closed) {
      ++this.epoch; this.closed = true; this.state = emptySystemNotificationSetup(); this.changed(); this.listeners.clear();
      try { this.adapter.close?.().catch(() => undefined); } catch (_) {}
    }
  }
}
