import { asObject } from './Models';
import type { TdObject } from './Models';
import { TdClient } from './TdClient';

export interface PasswordState {
  hasPassword: boolean;
  hint: string;
  hasRecoveryEmail: boolean;
  hasPassportData: boolean;
  pendingEmail: string;
  pendingResetDate: number;
}
export interface PasswordSettingsSnapshot {
  revision: number;
  busy: boolean;
  state?: PasswordState;
  recoveryPattern: string;
  notice: string;
  error: string;
}
function codeInfo(raw: TdObject): string {
  if (raw['@type'] !== 'emailAddressAuthenticationCodeInfo' || typeof raw.email_address_pattern !== 'string' ||
    raw.email_address_pattern.length > 320 || !Number.isInteger(raw.length) || Number(raw.length) < 0 || Number(raw.length) > 128) throw new Error();
  return raw.email_address_pattern;
}
function passwordState(raw: TdObject): PasswordState {
  if (raw['@type'] !== 'passwordState' || typeof raw.has_password !== 'boolean' || typeof raw.has_recovery_email_address !== 'boolean' ||
    typeof raw.has_passport_data !== 'boolean' || typeof raw.password_hint !== 'string' || raw.password_hint.length > 1024 ||
    !Number.isInteger(raw.pending_reset_date) || Number(raw.pending_reset_date) < 0 || Number(raw.pending_reset_date) > 2147483647) throw new Error();
  const pending = raw.recovery_email_address_code_info;
  if (pending !== null && (typeof pending !== 'object' || !pending)) throw new Error();
  return { hasPassword: raw.has_password, hint: raw.password_hint, hasRecoveryEmail: raw.has_recovery_email_address,
    hasPassportData: raw.has_passport_data, pendingEmail: pending === null ? '' : codeInfo(asObject(pending)), pendingResetDate: Number(raw.pending_reset_date) };
}
function boundedSecret(value: string, empty: boolean = false): void {
  if (typeof value !== 'string' || !empty && !value.length || value.length > 1024) throw new Error('请填写有效的密码或验证码');
}
function emailValue(value: string): string {
  const email = value.trim();
  if (email && (email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new Error('请填写有效的恢复邮箱');
  return email;
}

export class PasswordSettings {
  private client: TdClient;
  private allowed: () => boolean;
  private mode: boolean;
  private epoch = 0;
  private owner = 0;
  private closed = false;
  private state?: PasswordState;
  private recoveryPattern = '';
  private error = '';
  private notice = '';
  private flight?: Promise<void>;
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  constructor(client: TdClient, allowed: () => boolean) {
    this.client = client;
    this.allowed = allowed;
    this.mode = client.synthetic;
    this.unsubscribe = client.subscribe(update => {
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady' ||
        update['@type'] === 'updateConnectionState' && asObject(update.state)['@type'] !== 'connectionStateReady') this.suspend();
    });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  snapshot(): PasswordSettingsSnapshot {
    const available = this.allowed() && !this.closed && this.client.synthetic === this.mode && this.client.connectionGeneration > 0;
    return { revision: this.epoch, busy: !!this.flight, state: available && this.state ? { ...this.state } : undefined,
      recoveryPattern: available ? this.recoveryPattern : '', notice: available ? this.notice : '', error: available ? this.error : '' };
  }
  private guard(epoch: number, generation: number): void {
    if (this.closed || !this.allowed() || this.client.synthetic !== this.mode || epoch !== this.epoch ||
      generation <= 0 || generation !== this.client.connectionGeneration) throw new Error('账号安全设置已失效，请重新读取');
  }
  private async readOwner(epoch: number, generation: number): Promise<number> {
    const user = await this.client.request('getMe');
    this.guard(epoch, generation);
    if (user['@type'] !== 'user' || typeof user.id !== 'number' || !Number.isSafeInteger(user.id) || user.id <= 0) throw new Error();
    return user.id;
  }
  private run(action: (epoch: number, generation: number) => Promise<void>): Promise<void> {
    if (this.flight || this.closed || !this.allowed()) return Promise.reject(new Error('请等待当前账号安全操作结束'));
    const epoch = this.epoch, generation = this.client.connectionGeneration;
    this.error = ''; this.notice = '';
    const job = Promise.resolve().then(() => { this.guard(epoch, generation); return action(epoch, generation); })
      .catch(() => {
        if (!this.closed && epoch === this.epoch) { this.state = undefined; this.recoveryPattern = ''; this.error = '操作结果需要核对，请重新读取账号安全状态'; }
        throw new Error('账号安全操作未确认，请重新读取后核对');
      }).finally(() => { if (this.flight === job) this.flight = undefined; this.changed(); });
    this.flight = job; this.changed(); return job;
  }
  refresh(): Promise<void> {
    if (this.flight) return Promise.reject(new Error('请等待当前账号安全操作结束'));
    this.suspend();
    return this.run(async (epoch, generation) => {
      const owner = await this.readOwner(epoch, generation);
      const raw = await this.client.request('getPasswordState'); this.guard(epoch, generation);
      const state = passwordState(raw);
      if (await this.readOwner(epoch, generation) !== owner) throw new Error();
      this.owner = owner; this.state = state;
    });
  }
  private async preflight(epoch: number, generation: number): Promise<PasswordState> {
    const previous = this.state;
    if (!previous || await this.readOwner(epoch, generation) !== this.owner) throw new Error();
    const raw = await this.client.request('getPasswordState'); this.guard(epoch, generation);
    const fresh = passwordState(raw);
    if (JSON.stringify(fresh) !== JSON.stringify(previous) || await this.readOwner(epoch, generation) !== this.owner) throw new Error();
    return fresh;
  }
  private async accept(raw: TdObject, epoch: number, generation: number): Promise<void> {
    this.guard(epoch, generation);
    const state = passwordState(raw);
    if (await this.readOwner(epoch, generation) !== this.owner) throw new Error();
    this.state = state;
    this.notice = state.pendingEmail ? '请填写恢复邮箱收到的验证码，完成后变更才会生效' : 'Telegram 已确认账号安全设置';
  }
  private requirePassword(value: string, state: PasswordState): void { boundedSecret(value, !state.hasPassword); }
  savePassword(oldPassword: string, newPassword: string, repeat: string, hint: string, email?: string): Promise<void> {
    try {
      boundedSecret(oldPassword, true); boundedSecret(newPassword);
      if (newPassword !== repeat || newPassword === hint || hint.length > 256) throw new Error('请核对新密码、重复密码及提示');
      if (email !== undefined) email = emailValue(email);
    } catch (error) { return Promise.reject(error); }
    const recoveryEmail = email;
    return this.run(async (epoch, generation) => {
      const state = await this.preflight(epoch, generation); this.requirePassword(oldPassword, state);
      const raw = await this.client.request('setPassword', { old_password: oldPassword, new_password: newPassword, new_hint: hint,
        set_recovery_email_address: recoveryEmail !== undefined, new_recovery_email_address: recoveryEmail || '' });
      await this.accept(raw, epoch, generation);
    });
  }
  removePassword(password: string): Promise<void> {
    try { boundedSecret(password); } catch (error) { return Promise.reject(error); }
    return this.run(async (epoch, generation) => {
      const state = await this.preflight(epoch, generation);
      if (!state.hasPassword) throw new Error();
      const raw = await this.client.request('setPassword', { old_password: password, new_password: '', new_hint: '',
        set_recovery_email_address: false, new_recovery_email_address: '' });
      await this.accept(raw, epoch, generation);
    });
  }
  saveRecoveryEmail(password: string, value: string): Promise<void> {
    let email: string;
    try { boundedSecret(password); email = emailValue(value); } catch (error) { return Promise.reject(error); }
    return this.run(async (epoch, generation) => {
      const state = await this.preflight(epoch, generation); if (!state.hasPassword) throw new Error();
      const raw = await this.client.request('setRecoveryEmailAddress', { password, new_recovery_email_address: email });
      await this.accept(raw, epoch, generation);
    });
  }
  confirmEmail(value: string): Promise<void> {
    const code = value.trim();
    try { boundedSecret(code); } catch (error) { return Promise.reject(error); }
    return this.run(async (epoch, generation) => {
      if (!(await this.preflight(epoch, generation)).pendingEmail) throw new Error();
      const raw = await this.client.request('checkRecoveryEmailAddressCode', { code });
      await this.accept(raw, epoch, generation);
    });
  }
  resendEmail(): Promise<void> {
    return this.run(async (epoch, generation) => {
      if (!(await this.preflight(epoch, generation)).pendingEmail) throw new Error();
      const raw = await this.client.request('resendRecoveryEmailAddressCode');
      await this.accept(raw, epoch, generation);
    });
  }
  cancelEmail(): Promise<void> {
    return this.run(async (epoch, generation) => {
      if (!(await this.preflight(epoch, generation)).pendingEmail) throw new Error();
      const raw = await this.client.request('cancelRecoveryEmailAddressVerification');
      await this.accept(raw, epoch, generation);
    });
  }
  requestRecovery(): Promise<void> {
    return this.run(async (epoch, generation) => {
      const state = await this.preflight(epoch, generation);
      if (!state.hasPassword || !state.hasRecoveryEmail) throw new Error();
      const raw = await this.client.request('requestPasswordRecovery'); this.guard(epoch, generation);
      const pattern = codeInfo(raw);
      if (await this.readOwner(epoch, generation) !== this.owner) throw new Error();
      this.recoveryPattern = pattern; this.notice = '恢复验证码已发送，请填写新密码';
    });
  }
  recover(code: string, newPassword: string, repeat: string, hint: string): Promise<void> {
    try { boundedSecret(code.trim()); boundedSecret(newPassword); if (newPassword !== repeat || newPassword === hint || hint.length > 256) throw new Error('请核对新密码'); }
    catch (error) { return Promise.reject(error); }
    return this.run(async (epoch, generation) => {
      await this.preflight(epoch, generation);
      if (!this.recoveryPattern) throw new Error();
      const raw = await this.client.request('recoverPassword', { recovery_code: code.trim(), new_password: newPassword, new_hint: hint });
      await this.accept(raw, epoch, generation); this.recoveryPattern = '';
    });
  }
  requestReset(): Promise<void> {
    return this.run(async (epoch, generation) => {
      if (!(await this.preflight(epoch, generation)).hasPassword) throw new Error();
      const raw = await this.client.request('resetPassword'); this.guard(epoch, generation);
      if (!['resetPasswordResultOk', 'resetPasswordResultPending', 'resetPasswordResultDeclined'].includes(raw['@type'])) throw new Error();
      const updated = await this.client.request('getPasswordState');
      await this.accept(updated, epoch, generation);
      if (raw['@type'] === 'resetPasswordResultPending') this.notice = 'Telegram 已安排密码重置，请按显示时间重新确认';
      if (raw['@type'] === 'resetPasswordResultDeclined') {
        if (!Number.isInteger(raw.retry_date) || Number(raw.retry_date) <= 0) throw new Error();
        this.notice = `Telegram 允许重试的时间为 ${new Date(Number(raw.retry_date) * 1000).toLocaleString()}`;
      }
    });
  }
  cancelReset(): Promise<void> {
    return this.run(async (epoch, generation) => {
      if (!(await this.preflight(epoch, generation)).pendingResetDate) throw new Error();
      const raw = await this.client.request('cancelPasswordReset'); this.guard(epoch, generation);
      if (raw['@type'] !== 'ok') throw new Error();
      const state = await this.client.request('getPasswordState'); await this.accept(state, epoch, generation);
    });
  }
  suspend(): void { ++this.epoch; this.owner = 0; this.state = undefined; this.recoveryPattern = ''; this.error = ''; this.notice = ''; this.changed(); }
  stop(): void { this.closed = true; this.suspend(); this.unsubscribe(); this.listeners.clear(); }
}
