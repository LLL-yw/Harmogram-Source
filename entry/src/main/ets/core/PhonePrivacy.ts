import { asObject, numberValue } from './Models';
import type { TdObject } from './Models';
import { TdError } from './TdClient';
import type { TdClient } from './TdClient';
import { decodePhonePrivacyRules, phonePrivacyKey, phonePrivacySetting, replacePhonePrivacyMode, validatePhonePrivacyMode } from './PhonePrivacyRules';
import type { PhonePrivacyRules } from './PhonePrivacyRules';
export interface PhonePrivacyItem { key: string; loaded: boolean; stale: boolean; error: string; rules?: PhonePrivacyRules; }
export interface PhonePrivacySnapshot { busy: boolean; error: string; notice: string; items: PhonePrivacyItem[]; planToken: number; }
export interface PhonePrivacyPlan { token: number; key: string; before: string; next: string; exceptions: string[]; expiresAt: number; }
interface PendingPrivacyPlan { public: PhonePrivacyPlan; fingerprint: string; userId: number; }
export class PhonePrivacy {
  private client: TdClient;
  private allowed: () => boolean;
  private now: () => number;
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  private state: PhonePrivacySnapshot = { busy: false, error: '', notice: '', items: ['number', 'finding'].map(key => ({ key, loaded: false, stale: false, error: '' })), planToken: 0 };
  private epoch: number = 0;
  private userId: number = 0;
  private serial: number = 0;
  private versions = new Map<string, number>();
  private live = new Map<string, { revision: number; rules: PhonePrivacyRules }>();
  private pending: PendingPrivacyPlan | undefined;
  private stopped: boolean = false;
  constructor(client: TdClient, allowed: () => boolean = () => true, now: () => number = Date.now) {
    this.client = client; this.allowed = allowed; this.now = now;
    this.unsubscribe = client.subscribe(update => this.update(update));
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): PhonePrivacySnapshot { return JSON.parse(JSON.stringify(this.state)) as PhonePrivacySnapshot; }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  cancelPlan(): void { this.pending = undefined; this.state.planToken = 0; this.changed(); }
  clear(): void {
    ++this.epoch; this.userId = 0; this.versions.clear(); this.live.clear(); this.pending = undefined;
    this.state = { busy: false, error: '', notice: '', items: ['number', 'finding'].map(key => ({ key, loaded: false, stale: false, error: '' })), planToken: 0 }; this.changed();
  }
  stop(): void { this.stopped = true; this.clear(); this.unsubscribe(); this.listeners.clear(); }
  private guard(epoch: number): void { if (this.stopped || !this.allowed() || epoch !== this.epoch) throw new Error('隐私操作已失效，请重新登录'); }
  private begin(): number {
    if (this.stopped || !this.allowed()) throw new Error('请先登录账号');
    if (this.state.busy) throw new Error('隐私操作进行中，请稍候');
    this.state.busy = true; this.state.error = ''; this.state.notice = ''; this.changed(); return this.epoch;
  }
  private finish(epoch: number): void { if (!this.stopped && epoch === this.epoch) { this.state.busy = false; this.changed(); } }
  private item(key: string): PhonePrivacyItem { return this.state.items.find(item => item.key === key)!; }
  private patch(key: string, patch: Partial<PhonePrivacyItem>): void { this.state.items = this.state.items.map(item => item.key === key ? { ...item, ...patch } : item); }
  private async account(epoch: number): Promise<void> {
    const me = await this.client.request('getMe'); this.guard(epoch);
    const id = numberValue(me.id); if (me['@type'] !== 'user' || id <= 0) throw new Error('账号资料无效');
    if (this.userId && id !== this.userId) { this.clear(); throw new Error('账号已变化，请重新打开隐私设置'); }
    this.userId = id;
  }
  private async read(key: string, epoch: number): Promise<{ rules: PhonePrivacyRules; revision: number }> {
    const requested = this.versions.get(key) || 0;
    const raw = await this.client.request('getUserPrivacySettingRules', { setting: phonePrivacySetting(key) }); this.guard(epoch);
    const current = this.live.get(key), rules = current && current.revision > requested ? current.rules : decodePhonePrivacyRules(key, raw);
    this.patch(key, { loaded: true, stale: false, error: '', rules });
    return { rules, revision: this.versions.get(key) || 0 };
  }
  async refresh(): Promise<void> {
    const epoch = this.begin(); this.cancelPlan();
    try {
      await this.account(epoch);
      await Promise.allSettled(['number', 'finding'].map(async key => {
        try { await this.read(key, epoch); } catch (_) { if (!this.stopped && epoch === this.epoch) this.patch(key, { stale: true, error: '此项读取失败，请刷新' }); }
      })); this.guard(epoch);
    } catch (_) { if (!this.stopped && epoch === this.epoch) { this.state.error = '隐私设置读取失败，请刷新后重试'; this.state.items = this.state.items.map(item => ({ ...item, stale: true })); } }
    finally { this.finish(epoch); }
  }
  async prepare(key: string, mode: string): Promise<PhonePrivacyPlan> {
    validatePhonePrivacyMode(key, mode); const epoch = this.begin(); this.cancelPlan();
    try {
      await this.account(epoch); const current = await this.read(key, epoch); this.guard(epoch);
      if (!current.rules.canEdit || mode === current.rules.mode || current.revision !== (this.versions.get(key) || 0)) throw new Error('当前规则不可编辑或已变化');
      const plan = { token: ++this.serial, key, before: current.rules.mode, next: mode, exceptions: [...current.rules.exceptions], expiresAt: this.now() + 300000 };
      this.pending = { public: plan, fingerprint: current.rules.fingerprint, userId: this.userId }; this.state.planToken = plan.token;
      return JSON.parse(JSON.stringify(plan)) as PhonePrivacyPlan;
    } catch (_) { throw new Error('无法准备此隐私变更，当前规则可能已变化或不能安全编辑，请刷新'); }
    finally { this.finish(epoch); }
  }
  async commit(plan: PhonePrivacyPlan): Promise<void> {
    const expected = this.pending;
    if (!expected || JSON.stringify(plan) !== JSON.stringify(expected.public) || this.now() > expected.public.expiresAt) { this.cancelPlan(); throw new Error('隐私确认已过期或变化，请重新选择'); }
    const epoch = this.begin(); this.cancelPlan();
    try {
      await this.account(epoch); const current = await this.read(plan.key, epoch); this.guard(epoch);
      if (this.userId !== expected.userId || !current.rules.canEdit || current.rules.fingerprint !== expected.fingerprint || current.revision !== (this.versions.get(plan.key) || 0)) throw new Error('隐私规则已变化');
      const response = await this.client.request('setUserPrivacySettingRules', { setting: phonePrivacySetting(plan.key), rules: replacePhonePrivacyMode(current.rules, plan.next) }); this.guard(epoch);
      if (response['@type'] !== 'ok') throw new Error('隐私更新响应无效');
      this.state.notice = '隐私更新请求已确认，请核对当前范围与保留例外';
      try { await this.read(plan.key, epoch); } catch (_) { this.guard(epoch); this.patch(plan.key, { stale: true, error: '请求已确认，但刷新失败，请手动刷新' }); }
    } catch (error) {
      if (!this.stopped && epoch === this.epoch) { this.patch(plan.key, { stale: true }); this.state.error = error instanceof TdError && error.code === 408 ? '隐私更新结果尚未确认，请刷新核对，不会自动重试' : '隐私更新未完成，请刷新并重新确认'; }
      throw new Error(this.stopped || epoch !== this.epoch ? '隐私操作已失效' : this.state.error);
    } finally { this.finish(epoch); }
  }
  private update(update: TdObject): void {
    if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') { this.clear(); return; }
    if (this.stopped || !this.allowed() || update['@type'] !== 'updateUserPrivacySettingRules') return;
    const key = phonePrivacyKey(update.setting); if (!key) return;
    try {
      const rules = decodePhonePrivacyRules(key, asObject(update.rules)), old = this.item(key).rules;
      if (old?.canEdit && rules.canEdit && old.fingerprint === rules.fingerprint) { this.patch(key, { loaded: true, stale: false, error: '', rules }); this.changed(); return; }
      const revision = (this.versions.get(key) || 0) + 1; this.versions.set(key, revision); this.live.set(key, { revision, rules });
      if (this.pending?.public.key === key) this.cancelPlan();
      this.patch(key, { loaded: true, stale: false, error: '', rules }); this.changed();
    } catch (_) {
      const rules: PhonePrivacyRules = { key, mode: 'custom', canEdit: false, exceptions: [], prefix: [], fingerprint: '' };
      const revision = (this.versions.get(key) || 0) + 1; this.versions.set(key, revision); this.live.set(key, { revision, rules });
      if (this.pending?.public.key === key) this.cancelPlan(); this.patch(key, { stale: true, error: '规则更新无法识别，请刷新', rules }); this.changed();
    }
  }
}
