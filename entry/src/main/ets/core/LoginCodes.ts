import { asObject } from './Models';
import type { TdObject } from './Models';
import { TdClient, TdError } from './TdClient';
interface Delivery { label: string; input: string; length: number; supported: boolean; }
export type AuthenticationDelivery = Delivery;
interface Challenge { phone: string; current: Delivery; next: Delivery; timeout: number; key: string; }
export interface LoginCodeSnapshot {
  active: boolean; phoneHint: string; delivery: string; nextDelivery: string; input: string; length: number;
  remaining: number; canSubmit: boolean; canResend: boolean; busy: boolean; uncertain: boolean; error: string; notice: string; inputRevision: number;
}
export function emptyLoginCodeSnapshot(): LoginCodeSnapshot { return { active: false, phoneHint: '', delivery: '', nextDelivery: '', input: '', length: 0,
  remaining: 0, canSubmit: false, canResend: false, busy: false, uncertain: false, error: '', notice: '', inputRevision: 0 }; }
class LoginCodeError extends Error {}
function delivery(value: unknown): Delivery {
  const raw = asObject(value), type = raw['@type'], length = typeof raw.length === 'number' && Number.isInteger(raw.length) && raw.length > 0 && raw.length <= 32 ? raw.length : 0;
  const names: { [key: string]: string } = { authenticationCodeTypeTelegramMessage: 'Telegram 已登录设备中的消息', authenticationCodeTypeSms: '短信验证码',
    authenticationCodeTypeCall: '语音来电验证码', authenticationCodeTypeMissedCall: '未接来电号码末尾数字', authenticationCodeTypeFragment: 'Fragment 验证码' };
  if (typeof names[type] === 'string') return { label: names[type], input: length ? 'digits' : '', length, supported: length > 0 };
  if (type === 'authenticationCodeTypeSmsWord' || type === 'authenticationCodeTypeSmsPhrase') return { label: type === 'authenticationCodeTypeSmsWord' ? '短信中的单词' : '短信中的短语', input: 'words', length: 0, supported: true };
  if (type === 'authenticationCodeTypeFlashCall') return { label: '完整的验证来电号码', input: 'caller', length: 0, supported: true };
  if (type === 'authenticationCodeTypeFirebaseAndroid' || type === 'authenticationCodeTypeFirebaseIos') return { label: '需要其他平台验证能力的验证码', input: '', length: 0, supported: false };
  return { label: type ? '暂未支持的验证码方式' : '', input: '', length: 0, supported: false };
}
export { delivery as authenticationCodeDelivery };
function challenge(value: unknown): Challenge | undefined {
  const info = asObject(value), phone = info.phone_number, timeout = info.timeout;
  if (info['@type'] !== 'authenticationCodeInfo' || typeof phone !== 'string' || !/^\+?\d{5,15}$/.test(phone) ||
    typeof timeout !== 'number' || !Number.isInteger(timeout) || timeout < 0 || timeout > 86400) return undefined;
  const current = delivery(info.type), next = delivery(info.next_type);
  return { phone, current, next, timeout, key: JSON.stringify([phone, asObject(info.type)['@type'], current.input, current.length, asObject(info.next_type)['@type'], next.length]) };
}
export class LoginCodes {
  private client: TdClient;
  private onState: (state: TdObject) => void;
  private now: () => number;
  private listeners = new Set<() => void>();
  private info: Challenge | undefined;
  private active: boolean = false;
  private revision: number = 0;
  private inputRevision: number = 0;
  private until: number = 0;
  private floodUntil: number = 0;
  private stopped: boolean = false;
  private uncertain: boolean = false;
  private error: string = '';
  private notice: string = '';
  private flight: Promise<void> | undefined;
  private operation: string = '';
  constructor(client: TdClient, onState: (state: TdObject) => void = () => {}, now: () => number = () => Date.now()) { this.client = client; this.onState = onState; this.now = now; }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  observe(state: TdObject): void {
    if (this.stopped) return;
    ++this.revision;
    const active = state['@type'] === 'authorizationStateWaitCode', info = active ? challenge(state.code_info) : undefined;
    const until = info && info.timeout > 0 ? this.now() + info.timeout * 1000 : 0;
    if (info?.key !== this.info?.key || active !== this.active || until > this.until + 1500) { ++this.inputRevision; this.notice = ''; }
    this.info = info; this.active = active; this.until = until; this.uncertain = false; this.error = active && !info ? '验证码信息尚未完整读取，请刷新状态' : '';
    if (!active) { this.floodUntil = 0; this.notice = ''; }
    this.changed();
  }
  snapshot(): LoginCodeSnapshot {
    const remaining = Math.max(0, Math.ceil((Math.max(this.until, this.floodUntil) - this.now()) / 1000)), info = this.info, busy = !!this.flight;
    return { active: this.active, phoneHint: info ? `号码：••••${info.phone.slice(-4)}` : '', delivery: info?.current.label || '验证码方式暂不可用',
      nextDelivery: info?.next.label || '', input: info?.current.input || '', length: info?.current.length || 0, remaining,
      canSubmit: !this.stopped && this.active && !!info?.current.supported && !busy && !this.uncertain,
      canResend: this.resendReady() && !busy, busy, uncertain: this.uncertain, error: this.error, notice: this.notice, inputRevision: this.inputRevision };
  }
  value(input: string): string {
    const snapshot = this.snapshot(), value = input.trim();
    if (!snapshot.canSubmit) throw new Error('当前验证码步骤不可提交，请刷新状态');
    if (!value || Array.from(value).length > 128 || /[\u0000-\u001f\u007f]/.test(value) ||
      snapshot.input === 'digits' && (!/^\d+$/.test(value) || value.length !== snapshot.length) || snapshot.input === 'caller' && !/^\+?\d{1,32}$/.test(value)) {
      throw new Error(snapshot.input === 'digits' ? `请输入 ${snapshot.length} 位数字验证码` : '请输入当前验证方式要求的内容');
    }
    return value;
  }
  private resendReady(): boolean { return !this.stopped && this.active && !!this.info?.next.supported && !this.uncertain && this.now() >= Math.max(this.until, this.floodUntil); }
  private async read(): Promise<void> {
    const revision = this.revision;
    const state = await this.client.request('getAuthorizationState');
    if (this.stopped || revision !== this.revision) throw new LoginCodeError('登录步骤已更新，请查看当前状态');
    if (typeof state['@type'] !== 'string' || !/^authorizationState[A-Za-z]+$/.test(state['@type'])) throw new LoginCodeError('授权状态读取不完整，请刷新');
    this.observe(state); this.onState(state);
  }
  private run(operation: string, action: () => Promise<void>): Promise<void> {
    if (this.stopped) return Promise.reject(new Error('连接已关闭'));
    if (this.flight) return operation === this.operation ? this.flight : Promise.reject(new Error('验证码操作正在进行'));
    this.error = ''; this.operation = operation;
    const work = action().catch(error => {
      if (this.stopped) throw new Error('连接已关闭');
      this.error = error instanceof LoginCodeError ? error.message : '验证码操作未完成，请刷新状态后重试'; throw new Error(this.error);
    }).finally(() => { if (this.flight === work) { this.flight = undefined; this.operation = ''; this.changed(); } });
    this.flight = work; this.changed(); return work;
  }
  refresh(): Promise<void> { return this.run('refresh', () => this.read()); }
  submit(input: string): Promise<void> {
    let code: string;
    try { code = this.value(input); } catch (error) { return Promise.reject(error); }
    return this.run('submit', async () => {
      try {
        const response = await this.client.request('checkAuthenticationCode', { code });
        if (response['@type'] !== 'ok') throw new Error('Unexpected acknowledgement');
        if (this.active && !this.stopped) { this.uncertain = true; this.notice = '验证码已提交，请等待登录状态或刷新'; }
      } catch (error) {
        if (error instanceof TdError && error.code >= 400 && error.code < 500 && error.code !== 408 && error.code !== 429) throw new LoginCodeError('验证码未通过，请核对当前方式并使用最新验证码');
        this.uncertain = true; throw new LoginCodeError('验证结果尚未确认，请刷新登录状态，勿重复提交');
      }
    });
  }
  resend(): Promise<void> {
    if (this.flight) return this.operation === 'resend' ? this.flight : Promise.reject(new Error('验证码操作正在进行'));
    if (!this.resendReady()) return Promise.reject(new Error('暂不能重发，请按当前方式或倒计时操作'));
    return this.run('resend', async () => {
      const key = this.info!.key; await this.read();
      if (key !== this.info?.key) throw new LoginCodeError('验证码方式已更新，请重新查看后操作');
      if (!this.resendReady()) throw new LoginCodeError('请等待服务器当前倒计时结束');
      const revision = this.revision;
      try {
        const result = await this.client.request('resendAuthenticationCode', { reason: { '@type': 'resendCodeReasonUserRequest' } });
        if (result['@type'] !== 'ok') throw new Error('Unexpected acknowledgement');
      } catch (error) {
        if (error instanceof TdError && error.code === 429) {
          const match = /(?:retry after |FLOOD_WAIT_)(\d+)/i.exec(error.message), seconds = match ? Number(match[1]) : 0;
          if (Number.isSafeInteger(seconds) && seconds > 0 && seconds <= 86400) this.floodUntil = this.now() + seconds * 1000; else this.uncertain = true;
          throw new LoginCodeError('请求过于频繁，请等待或刷新状态');
        }
        this.uncertain = true; throw new LoginCodeError('重发结果尚未确认，请刷新状态，勿重复请求');
      }
      if (this.stopped) return;
      if (revision === this.revision && this.active) {
        try { await this.read(); } catch (_) { if (this.active && !this.stopped) { this.uncertain = true; this.error = '重发请求已确认，但新状态读取未完成，请刷新'; } }
      }
      if (this.active) this.notice = '重发请求已确认，请使用最新验证码';
    });
  }
  stop(): void { this.stopped = true; ++this.revision; this.info = undefined; this.active = false; this.until = 0; this.floodUntil = 0; this.uncertain = false; this.error = ''; this.notice = ''; this.changed(); this.listeners.clear(); }
}
