import type { TdObject } from './Models';
import { TdClient } from './TdClient';

export interface LoginRecoverySnapshot {
  active: boolean; revision: number; hint: string; emailPattern: string; hasEmail: boolean;
  requested: boolean; busy: boolean; uncertain: boolean; error: string;
}
export class LoginPasswordRecovery {
  private client: TdClient;
  private allowed: () => boolean;
  private applyState: (state: TdObject) => void;
  private active = false;
  private closed = false;
  private revision = 0;
  private key = '';
  private hint = '';
  private emailPattern = '';
  private hasEmail = false;
  private requested = false;
  private uncertain = false;
  private error = '';
  private flight?: Promise<void>;
  private listeners = new Set<() => void>();
  constructor(client: TdClient, allowed: () => boolean, applyState: (state: TdObject) => void) {
    this.client = client; this.allowed = allowed; this.applyState = applyState;
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  observe(state: TdObject): void {
    if (this.closed) return;
    const active = state['@type'] === 'authorizationStateWaitPassword';
    const valid = active && typeof state.password_hint === 'string' && state.password_hint.length <= 1024 &&
      typeof state.has_recovery_email_address === 'boolean' && typeof state.recovery_email_address_pattern === 'string' && state.recovery_email_address_pattern.length <= 320;
    const key = valid ? JSON.stringify([state.password_hint, state.has_recovery_email_address, state.recovery_email_address_pattern]) : '';
    if (key !== this.key || active !== this.active) { ++this.revision; this.requested = false; this.uncertain = false; this.error = ''; }
    this.key = key; this.active = active;
    this.hint = valid ? String(state.password_hint) : '';
    this.emailPattern = valid ? String(state.recovery_email_address_pattern) : '';
    this.hasEmail = valid && state.has_recovery_email_address === true;
    this.changed();
  }
  snapshot(): LoginRecoverySnapshot {
    return { active: this.active && !this.closed, revision: this.revision, hint: this.hint, emailPattern: this.emailPattern,
      hasEmail: this.hasEmail, requested: this.requested, busy: !!this.flight, uncertain: this.uncertain, error: this.error };
  }
  private guard(generation: number, current: () => boolean): void {
    if (this.closed || !this.allowed() || !current() || generation <= 0 || generation !== this.client.connectionGeneration) throw new Error();
  }
  private async read(generation: number, current: () => boolean): Promise<void> {
    const state = await this.client.request('getAuthorizationState'); this.guard(generation, current);
    if (!/^authorizationState[A-Za-z]+$/.test(String(state['@type']))) throw new Error();
    this.applyState(state);
  }
  private run(current: () => boolean, action: (generation: number) => Promise<void>): Promise<void> {
    if (this.flight || this.closed || !this.allowed() || !current()) return Promise.reject(new Error('请等待当前密码恢复操作结束'));
    const generation = this.client.connectionGeneration;
    this.error = '';
    const job = Promise.resolve().then(() => { this.guard(generation, current); return action(generation); })
      .catch(() => { this.uncertain = true; this.error = '密码恢复结果需要核对，请刷新登录状态'; throw new Error(this.error); })
      .finally(() => { if (this.flight === job) this.flight = undefined; this.changed(); });
    this.flight = job; this.changed(); return job;
  }
  refresh(current: () => boolean): Promise<void> {
    return this.run(current, async generation => { await this.read(generation, current); this.uncertain = false; this.error = ''; });
  }
  request(current: () => boolean): Promise<void> {
    if (!this.active || !this.hasEmail || this.uncertain) return Promise.reject(new Error('当前登录步骤无法通过邮箱恢复'));
    const revision = this.revision;
    return this.run(current, async generation => {
      await this.read(generation, current);
      if (revision !== this.revision || !this.active || !this.hasEmail) throw new Error();
      const result = await this.client.request('requestAuthenticationPasswordRecovery'); this.guard(generation, current);
      if (result['@type'] !== 'ok') throw new Error();
      await this.read(generation, current);
      if (!this.active || !this.hasEmail) throw new Error();
      this.requested = true;
    });
  }
  recover(code: string, password: string, repeat: string, hint: string, current: () => boolean): Promise<void> {
    if (!code.trim() || code.length > 128 || !password || password.length > 1024 || password !== repeat || password === hint || hint.length > 256) {
      return Promise.reject(new Error('请核对邮箱验证码、新密码和提示'));
    }
    if (!this.active || !this.requested || this.uncertain) return Promise.reject(new Error('请先请求密码恢复邮件'));
    const revision = this.revision;
    return this.run(current, async generation => {
      await this.read(generation, current);
      if (revision !== this.revision || !this.active || !this.requested) throw new Error();
      const result = await this.client.request('recoverAuthenticationPassword', { recovery_code: code.trim(), new_password: password, new_hint: hint });
      if (result['@type'] !== 'ok') throw new Error();
      if (!this.closed && this.allowed() && current() && generation === this.client.connectionGeneration) await this.read(generation, current);
    });
  }
  suspend(): void { ++this.revision; this.active = false; this.key = ''; this.hint = ''; this.emailPattern = ''; this.hasEmail = false; this.requested = false; this.uncertain = false; this.error = ''; this.changed(); }
  stop(): void { this.closed = true; this.suspend(); this.listeners.clear(); }
}
