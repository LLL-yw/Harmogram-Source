import { asObject } from './Models';
import { displayUserText } from './UserIdentity';
import { TdClient } from './TdClient';

export interface LogoutPlan { token: number; userId: number; name: string; expiresAt: number; }
export interface LogoutSnapshot {
  busy: boolean; locked: boolean; completed: boolean; closed: boolean;
  plan?: LogoutPlan; notice: string; error: string;
}
export class AccountLogout {
  private state: LogoutSnapshot = { busy: false, locked: false, completed: false, closed: false, notice: '', error: '' };
  private listeners = new Set<() => void>();
  private epoch: number = 0;
  private revision: number = 0;
  private sequence: number = 0;
  private stopped: boolean = false;
  private acknowledged: boolean = false;
  private loggingOut: boolean = false;
  private client: TdClient;
  private allowed: () => boolean;
  private freeze: () => void;
  private now: () => number;
  constructor(client: TdClient, allowed: () => boolean, freeze: () => void, now: () => number = Date.now) { this.client = client; this.allowed = allowed; this.freeze = freeze; this.now = now; }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): LogoutSnapshot { return { ...this.state, plan: this.state.plan ? { ...this.state.plan } : undefined }; }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  cancel(): void { if (!this.state.locked && !this.state.busy) { this.state.plan = undefined; this.state.error = ''; this.changed(); } }
  observe(type: string): void {
    if (this.stopped) return;
    ++this.revision;
    if (type !== 'authorizationStateReady') this.state.plan = undefined;
    if (type === 'authorizationStateLoggingOut' && this.state.locked) { this.loggingOut = true; this.state.notice = '正在退出账号，请等待完成'; }
    if (type === 'authorizationStateClosed') { this.state.closed = true; this.state.busy = false; this.finishClosed(); }
    this.changed();
  }
  private finishClosed(): void {
    this.state.completed = this.state.locked && (this.acknowledged || this.loggingOut);
    this.state.notice = this.state.completed ? '账号已退出，可返回登录页' : '连接已关闭，退出结果需重新连接确认';
    if (this.state.completed) this.state.error = '';
  }
  private guard(epoch: number, revision: number): void {
    if (this.stopped || epoch !== this.epoch || revision !== this.revision || !this.allowed()) throw new Error('账号状态已变化，请重新确认');
  }
  private async identity(epoch: number, revision: number): Promise<{ userId: number; name: string }> {
    const auth = await this.client.request('getAuthorizationState'); this.guard(epoch, revision);
    if (auth['@type'] !== 'authorizationStateReady') throw new Error('当前账号未登录，请重新连接');
    const user = await this.client.request('getMe'); this.guard(epoch, revision);
    if (user['@type'] !== 'user' || asObject(user.type)['@type'] !== 'userTypeRegular' || typeof user.id !== 'number' || !Number.isSafeInteger(user.id) || user.id <= 0) throw new Error('无法确认当前账号');
    return { userId: user.id, name: displayUserText(`${displayUserText(user.first_name)} ${displayUserText(user.last_name)}`) || '当前账号' };
  }
  async prepare(): Promise<void> {
    if (this.stopped || !this.allowed() || this.state.locked || this.state.busy) throw new Error('当前无法准备退出');
    const epoch = this.epoch, revision = this.revision;
    this.state.busy = true; this.state.plan = undefined; this.state.error = ''; this.changed();
    try { const user = await this.identity(epoch, revision); this.guard(epoch, revision); this.state.plan = { ...user, token: ++this.sequence, expiresAt: this.now() + 300000 }; }
    catch (_) { if (!this.stopped && epoch === this.epoch) this.state.error = '无法确认账号，请检查连接后重试'; }
    finally { if (!this.stopped && epoch === this.epoch) { this.state.busy = false; this.changed(); } }
  }
  async commit(plan: LogoutPlan): Promise<void> {
    const expected = this.state.plan;
    if (this.stopped || this.state.busy || this.state.locked) throw new Error('退出操作无法重复提交');
    this.state.plan = undefined;
    if (!expected || JSON.stringify(plan) !== JSON.stringify(expected) || this.now() >= expected.expiresAt || !this.allowed()) { this.state.error = '退出确认已失效，请重新选择'; this.changed(); return; }
    const epoch = this.epoch, revision = this.revision;
    this.state.busy = true; this.state.error = ''; this.changed();
    try {
      const user = await this.identity(epoch, revision);
      this.guard(epoch, revision);
      if (this.now() >= expected.expiresAt || user.userId !== expected.userId || user.name !== expected.name) throw new Error('账号资料已变化');
      this.state.locked = true; this.state.notice = '正在提交退出请求';
      this.freeze(); this.changed();
      const result = await this.client.request('logOut');
      if (this.stopped || epoch !== this.epoch) return;
      if (result['@type'] !== 'ok') throw new Error('退出未确认');
      this.acknowledged = true;
      if (this.state.closed) this.finishClosed();
      else { this.state.notice = '退出请求已确认，正在等待账号关闭'; this.state.error = ''; }
    } catch (_) {
      if (!this.stopped && epoch === this.epoch && !this.state.completed) {
        this.state.error = this.state.locked ? '退出结果尚未确认。请等待状态更新，或关闭连接后重新确认账号；不会自动重试。' : '账号已变化或连接不可用，请重新准备退出';
      }
    } finally { if (!this.stopped && epoch === this.epoch) { this.state.busy = false; this.changed(); } }
  }
  stop(): void { this.stopped = true; ++this.epoch; this.state = { busy: false, locked: false, completed: false, closed: false, notice: '', error: '' }; this.listeners.clear(); }
}
