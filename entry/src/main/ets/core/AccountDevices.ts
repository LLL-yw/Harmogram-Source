import { asObject, numberValue, textValue } from './Models';
import type { TdObject } from './Models';
import { TdError } from './TdClient';
import type { TdClient } from './TdClient';
import { nonzeroInt64 } from './Int64';

export interface AccountDevice {
  id: string; current: boolean; passwordPending: boolean; unconfirmed: boolean;
  application: string; version: string; official: boolean; model: string; platform: string; system: string;
  loginDate: number; activeDate: number; ip: string; location: string; acceptsCalls: boolean; acceptsSecretChats: boolean;
}
export interface ConnectedBusinessBot { userId: number; model: string; location: string; connectionDate: number; }
export interface AccountDevicesSnapshot {
  items: AccountDevice[]; ttlDays: number; bot?: ConnectedBusinessBot; botState: string;
  loaded: boolean; stale: boolean; busy: boolean; error: string; notice: string;
}
export interface DeviceTerminationPlan { token: number; kind: string; items: AccountDevice[]; bot?: ConnectedBusinessBot; expiresAt: number; }
export function sessionId(value: unknown): string {
  return nonzeroInt64(value);
}
function label(value: unknown, limit: number = 128): string {
  return Array.from(textValue(value).replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').trim()).slice(0, limit).join('');
}
function date(value: unknown): number { const stamp = numberValue(value); return stamp > 0 && stamp <= 2147483647 ? stamp : 0; }
export function decodeAccountDevices(value: TdObject): { items: AccountDevice[]; ttlDays: number } {
  if (value['@type'] !== 'sessions' || !Array.isArray(value.sessions) || !value.sessions.length || value.sessions.length > 1000) throw new Error('设备列表格式无效');
  const seen = new Set<string>();
  const items = value.sessions.map(raw => {
    const item = asObject(raw), id = sessionId(item.id);
    if (item['@type'] !== 'session' || !id || seen.has(id) || typeof item.is_current !== 'boolean') throw new Error('设备标识无效');
    seen.add(id);
    return { id, current: item.is_current, passwordPending: item.is_password_pending === true, unconfirmed: item.is_unconfirmed === true,
      application: label(item.application_name), version: label(item.application_version), official: item.is_official_application === true,
      model: label(item.device_model), platform: label(item.platform), system: label(item.system_version),
      loginDate: date(item.log_in_date), activeDate: date(item.last_active_date), ip: label(item.ip_address), location: label(item.location),
      acceptsCalls: item.can_accept_calls === true, acceptsSecretChats: item.can_accept_secret_chats === true };
  });
  if (items.filter(item => item.current).length !== 1) throw new Error('无法确认当前设备');
  items.sort((a, b) => Number(b.current) - Number(a.current) || b.activeDate - a.activeDate || a.id.localeCompare(b.id));
  const ttl = numberValue(value.inactive_session_ttl_days);
  return { items, ttlDays: ttl >= 1 && ttl <= 366 ? ttl : 0 };
}
function identity(item: AccountDevice): string { return JSON.stringify([item.id, item.current, item.application, item.version, item.model, item.platform, item.system, item.loginDate, item.passwordPending]); }

// IDs, IP addresses and locations remain in RAM. Confirmation plans are bounded,
// single-use, short-lived and revalidated; no background polling or automatic retry.
export class AccountDevices {
  private client: TdClient;
  private allowed: () => boolean;
  private now: () => number;
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  private state: AccountDevicesSnapshot = { items: [], ttlDays: 0, botState: 'unknown', loaded: false, stale: false, busy: false, error: '', notice: '' };
  private pending: DeviceTerminationPlan | undefined;
  private sequence: number = 0;
  private epoch: number = 0;
  private revision: number = 0;
  private stopped: boolean = false;
  constructor(client: TdClient, allowed: () => boolean = () => true, now: () => number = Date.now) {
    this.client = client; this.allowed = allowed; this.now = now;
    this.unsubscribe = client.subscribe(update => {
      if (update['@type'] === 'updateUnconfirmedSession') { ++this.revision; this.cancelPlan(); this.state.stale = true; this.changed(); }
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') this.clear();
    });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): AccountDevicesSnapshot { return JSON.parse(JSON.stringify(this.state)) as AccountDevicesSnapshot; }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  cancelPlan(): void { this.pending = undefined; }
  clear(): void {
    ++this.epoch; this.pending = undefined;
    this.state = { items: [], ttlDays: 0, botState: 'unknown', loaded: false, stale: false, busy: false, error: '', notice: '' }; this.changed();
  }
  stop(): void { this.stopped = true; this.clear(); this.unsubscribe(); this.listeners.clear(); }
  private guard(epoch: number): void { if (this.stopped || !this.allowed() || epoch !== this.epoch) throw new Error('设备操作已失效，请重新登录或刷新'); }
  private begin(): number {
    if (this.stopped || !this.allowed()) throw new Error('请先登录 Telegram 账号');
    if (this.state.busy) throw new Error('设备操作进行中，请稍候');
    this.state.busy = true; this.state.error = ''; this.state.notice = ''; this.changed(); return this.epoch;
  }
  private finish(epoch: number): void { if (!this.stopped && epoch === this.epoch) { this.state.busy = false; this.changed(); } }
  private async readBot(epoch: number): Promise<{ bot?: ConnectedBusinessBot; botState: string }> {
    try {
      const raw = await this.client.request('getBusinessConnectedBot'); this.guard(epoch);
      const id = numberValue(asObject(raw.bot).bot_user_id);
      if (raw['@type'] !== 'businessConnectedBotInfo' || id <= 0) throw new Error('企业机器人资料无效');
      return { botState: 'connected', bot: { userId: id, model: label(raw.device_model), location: label(raw.location), connectionDate: date(raw.connection_date) } };
    } catch (error) { this.guard(epoch); return { botState: error instanceof TdError && error.code === 404 ? 'none' : 'unknown' }; }
  }
  private async read(epoch: number): Promise<void> {
    const revision = this.revision;
    // Await both branches even on a failure, so an old request cannot overlap a new operation.
    const results = await Promise.allSettled([this.client.request('getActiveSessions'), this.readBot(epoch)]); this.guard(epoch);
    if (revision !== this.revision) throw new Error('设备列表已变化，请刷新后重试');
    if (results[0].status !== 'fulfilled') throw new Error('设备列表读取失败');
    const decoded = decodeAccountDevices(results[0].value);
    const bot = results[1].status === 'fulfilled' ? results[1].value : { botState: 'unknown' };
    this.state = { ...this.state, ...decoded, bot: bot.bot, botState: bot.botState, loaded: true, stale: false };
  }
  async refresh(): Promise<void> {
    const epoch = this.begin(); this.cancelPlan();
    try { await this.read(epoch); }
    catch (_) { if (!this.stopped && epoch === this.epoch) { this.state.stale = true; this.state.error = '无法读取设备列表，请检查连接后刷新'; } }
    finally { this.finish(epoch); }
  }
  async prepare(kind: string, id: string = ''): Promise<DeviceTerminationPlan> {
    const epoch = this.begin(); this.cancelPlan();
    try {
      if (!['one', 'others', 'bot'].includes(kind)) throw new Error('设备操作类型无效');
      await this.read(epoch); this.guard(epoch);
      let items: AccountDevice[] = [], bot: ConnectedBusinessBot | undefined;
      if (kind === 'bot') {
        bot = this.state.bot; if (this.state.botState !== 'connected' || !bot || String(bot.userId) !== id) throw new Error('企业机器人连接已变化，请刷新');
      } else {
        items = this.state.items.filter(item => !item.current && (kind === 'others' || item.id === sessionId(id)));
        if (!items.length || kind === 'one' && items.length !== 1) throw new Error('此设备已结束或为当前会话');
      }
      this.pending = { token: ++this.sequence, kind, items, bot, expiresAt: this.now() + 300000 };
      return JSON.parse(JSON.stringify(this.pending)) as DeviceTerminationPlan;
    } finally { this.finish(epoch); }
  }
  async commit(plan: DeviceTerminationPlan): Promise<void> {
    const expected = this.pending;
    if (!expected || JSON.stringify(plan) !== JSON.stringify(expected) || this.now() > expected.expiresAt) { this.cancelPlan(); throw new Error('确认已过期或变化，请重新选择'); }
    const epoch = this.begin(); this.cancelPlan();
    try {
      await this.read(epoch); this.guard(epoch);
      if (expected.kind === 'bot') {
        if (this.state.botState !== 'connected' || JSON.stringify(this.state.bot) !== JSON.stringify(expected.bot)) throw new Error('企业机器人连接已变化，请重新确认');
      } else {
        const fresh = this.state.items.filter(item => !item.current && (expected.kind === 'others' || item.id === expected.items[0].id));
        if (fresh.length !== expected.items.length || fresh.some(item => !expected.items.some(old => identity(old) === identity(item)))) throw new Error('设备列表已变化，请重新确认');
      }
      const result = expected.kind === 'bot' ? await this.client.request('deleteBusinessConnectedBot', { bot_user_id: expected.bot!.userId }) :
        expected.kind === 'others' ? await this.client.request('terminateAllOtherSessions') : await this.client.request('terminateSession', { session_id: expected.items[0].id });
      this.guard(epoch); if (result['@type'] !== 'ok') throw new Error('设备操作响应无效');
      this.state.stale = true;
      this.state.notice = expected.kind === 'bot' ? '企业机器人断开请求已确认；请核对刷新后的连接状态' : '结束会话请求已确认；请核对刷新后的设备列表';
      try { await this.read(epoch); } catch (_) { this.guard(epoch); this.state.error = '请求已确认，但列表刷新失败，请手动刷新'; }
    } catch (error) {
      if (!this.stopped && epoch === this.epoch) {
        this.state.stale = true;
        this.state.error = error instanceof TdError && error.code === 408 ? '操作结果尚未确认，请先刷新列表核对；不会自动重试' : '无法完成设备操作，请刷新并重新确认；新登录设备可能需等待后才能结束旧会话';
      }
      throw new Error(this.stopped || epoch !== this.epoch ? '设备操作已失效' : this.state.error);
    } finally { this.finish(epoch); }
  }
}
