import { asObject } from './Models';
import type { TdObject } from './Models';
import { TdClient } from './TdClient';

export interface RegistrationSnapshot {
  active: boolean;
  revision: number;
  terms: string;
  minimumAge: number;
  termsAvailable: boolean;
  busy: boolean;
  uncertain: boolean;
  error: string;
}

export class LoginRegistration {
  private client: TdClient;
  private allowed: () => boolean;
  private applyState: (state: TdObject) => void;
  private active = false;
  private closed = false;
  private revision = 0;
  private key = '';
  private terms = '';
  private minimumAge = 0;
  private termsAvailable = false;
  private uncertain = false;
  private error = '';
  private flight?: Promise<void>;
  private listeners = new Set<() => void>();

  constructor(client: TdClient, allowed: () => boolean, applyState: (state: TdObject) => void) {
    this.client = client;
    this.allowed = allowed;
    this.applyState = applyState;
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  observe(state: TdObject): void {
    if (this.closed) return;
    const active = state['@type'] === 'authorizationStateWaitRegistration';
    const raw = asObject(state.terms_of_service), text = asObject(raw.text);
    const absent = state.terms_of_service === null;
    const valid = absent || raw['@type'] === 'termsOfService' && text['@type'] === 'formattedText' &&
      typeof text.text === 'string' && text.text.length <= 131072 && typeof raw.min_user_age === 'number' &&
      Number.isInteger(raw.min_user_age) && raw.min_user_age >= 0 && raw.min_user_age <= 150 && typeof raw.show_popup === 'boolean';
    const key = active ? JSON.stringify([valid, absent, text.text, raw.min_user_age, raw.show_popup, text.entities]) : '';
    if (key !== this.key || active !== this.active) {
      ++this.revision;
      this.uncertain = false;
      this.error = '';
    }
    this.key = key;
    this.active = active;
    this.termsAvailable = active && valid;
    this.terms = active && valid && !absent ? String(text.text) : '';
    this.minimumAge = active && valid && !absent ? Number(raw.min_user_age) : 0;
    this.changed();
  }
  snapshot(): RegistrationSnapshot {
    return { active: !this.closed && this.active, revision: this.revision, terms: this.terms, minimumAge: this.minimumAge,
      termsAvailable: this.termsAvailable, busy: !!this.flight, uncertain: this.uncertain, error: this.error };
  }
  private ready(revision: number, generation: number, current: () => boolean): void {
    if (this.closed || !this.active || !this.termsAvailable || !this.allowed() || !current() ||
      revision !== this.revision || generation !== this.client.connectionGeneration) throw new Error('注册步骤已变化，请重新核对');
  }
  private async readState(): Promise<void> {
    const state = await this.client.request('getAuthorizationState');
    if (this.closed) throw new Error('连接已关闭');
    if (typeof state['@type'] !== 'string' || !/^authorizationState[A-Za-z]+$/.test(state['@type'])) throw new Error('登录状态不可用');
    this.applyState(state);
  }
  refresh(): Promise<void> {
    if (this.closed || this.flight || !this.allowed()) return Promise.reject(new Error('请等待当前注册操作结束'));
    const job = this.readState().then(() => { this.uncertain = false; this.error = ''; })
      .catch(() => { throw new Error('无法刷新注册状态，请检查连接'); })
      .finally(() => { if (this.flight === job) this.flight = undefined; this.changed(); });
    this.flight = job;
    this.changed();
    return job;
  }
  register(firstName: string, lastName: string, accepted: boolean, revision: number, notifyContacts: boolean, current: () => boolean): Promise<void> {
    const first = firstName.trim(), last = lastName.trim();
    if (!first || Array.from(first).length > 64 || Array.from(last).length > 64 || /[\u0000-\u001f\u007f-\u009f]/.test(first + last)) {
      return Promise.reject(new Error('请输入姓名，每项最多 64 个字符'));
    }
    if (this.flight || this.uncertain || typeof notifyContacts !== 'boolean' || (this.terms.length > 0 || this.minimumAge > 0) && accepted !== true) {
      return Promise.reject(new Error('请核对条款、年龄要求及当前注册状态'));
    }
    const generation = this.client.connectionGeneration;
    this.error = '';
    let dispatched = false;
    const job = Promise.resolve().then(async () => {
      this.ready(revision, generation, current);
      await this.readState();
      this.ready(revision, generation, current);
      dispatched = true;
      this.uncertain = true;
      const response = await this.client.request('registerUser', { first_name: first, last_name: last, disable_notification: !notifyContacts });
      if (response['@type'] !== 'ok') throw new Error();
      if (!this.closed && this.client.connectionGeneration === generation) await this.readState();
    }).catch(() => {
      this.error = dispatched ? '注册结果需要核对，请刷新登录状态' : '注册信息或条款已变化，请重新核对';
      throw new Error(this.error);
    }).finally(() => { if (this.flight === job) this.flight = undefined; this.changed(); });
    this.flight = job;
    this.changed();
    return job;
  }
  stop(): void {
    this.closed = true;
    this.active = false;
    this.terms = '';
    this.key = '';
    ++this.revision;
    this.listeners.clear();
  }
}
