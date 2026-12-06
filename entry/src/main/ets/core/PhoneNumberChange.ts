import { asObject } from './Models';
import type { TdObject } from './Models';
import { authenticationCodeDelivery } from './LoginCodes';
import type { AuthenticationDelivery } from './LoginCodes';
import { TdClient, TdError } from './TdClient';

export interface PhoneNumberSnapshot {
  revision: number; busy: boolean; loaded: boolean; currentHint: string; targetHint: string;
  delivery: string; input: string; length: number; remaining: number; canConfirm: boolean; canResend: boolean; notice: string; error: string;
}
export class PhoneNumberChange {
  private client: TdClient;
  private allowed: () => boolean;
  private now: () => number;
  private mode: boolean;
  private generation = 0;
  private epoch = 0;
  private owner = 0;
  private phone = '';
  private target = '';
  private delivery?: AuthenticationDelivery;
  private nextSupported = false;
  private until = 0;
  private error = '';
  private notice = '';
  private closed = false;
  private flight?: Promise<void>;
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  constructor(client: TdClient, allowed: () => boolean, now: () => number = () => Date.now()) {
    this.client = client; this.allowed = allowed; this.now = now; this.mode = client.synthetic;
    this.unsubscribe = client.subscribe(update => {
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady' ||
        update['@type'] === 'updateConnectionState' && asObject(update.state)['@type'] !== 'connectionStateReady') this.suspend();
    });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  snapshot(): PhoneNumberSnapshot {
    const available = !this.closed && this.allowed() && this.client.synthetic === this.mode && this.client.connectionGeneration > 0 &&
      (!this.owner || this.generation === this.client.connectionGeneration);
    const remaining = Math.max(0, Math.ceil((this.until - this.now()) / 1000));
    return { revision: this.epoch, busy: !!this.flight, loaded: available && !!this.owner,
      currentHint: available && this.phone ? `••••${this.phone.slice(-4)}` : '', targetHint: available && this.target ? `••••${this.target.slice(-4)}` : '',
      delivery: available ? this.delivery?.label || '' : '', input: this.delivery?.input || '', length: this.delivery?.length || 0, remaining,
      canConfirm: available && !!this.target && this.delivery?.supported === true && !this.flight,
      canResend: available && !!this.target && this.nextSupported && !this.flight && !remaining,
      notice: available ? this.notice : '', error: available ? this.error : '' };
  }
  private guard(epoch: number, generation: number): void {
    if (this.closed || !this.allowed() || this.client.synthetic !== this.mode || epoch !== this.epoch || generation <= 0 || this.client.connectionGeneration !== generation) throw new Error();
  }
  private async account(epoch: number, generation: number, original: boolean): Promise<TdObject> {
    const user = await this.client.request('getMe'); this.guard(epoch, generation);
    if (user['@type'] !== 'user' || typeof user.id !== 'number' || !Number.isSafeInteger(user.id) || user.id <= 0 ||
      typeof user.phone_number !== 'string' || !/^\d{5,15}$/.test(user.phone_number) ||
      original && (generation !== this.generation || user.id !== this.owner || user.phone_number !== this.phone)) throw new Error();
    return user;
  }
  private run(action: (epoch: number, generation: number) => Promise<void>): Promise<void> {
    if (this.closed || !this.allowed() || this.flight) return Promise.reject(new Error('请等待当前手机号操作结束'));
    const epoch = this.epoch, generation = this.client.connectionGeneration;
    this.error = ''; this.notice = '';
    const job = Promise.resolve().then(() => { this.guard(epoch, generation); return action(epoch, generation); })
      .catch(error => {
        if (epoch === this.epoch && !this.closed) {
          const flood = error instanceof TdError && error.code === 429 ? /(?:retry after |FLOOD_WAIT_)(\d+)/i.exec(error.message) : null;
          const seconds = flood ? Number(flood[1]) : 0;
          if (this.target && Number.isSafeInteger(seconds) && seconds > 0 && seconds <= 86400) {
            this.until = this.now() + seconds * 1000; this.error = '请求过于频繁，请等待倒计时结束';
          } else {
            this.owner = 0; this.phone = ''; this.target = ''; this.delivery = undefined; this.nextSupported = false;
            this.error = '操作结果需要核对，请重新读取当前号码'; ++this.epoch;
          }
        }
        throw new Error('手机号操作未确认，请核对当前状态');
      }).finally(() => { if (this.flight === job) this.flight = undefined; this.changed(); });
    this.flight = job; this.changed(); return job;
  }
  refresh(): Promise<void> {
    if (this.flight) return Promise.reject(new Error('请等待当前手机号操作结束'));
    this.suspend();
    return this.run(async (epoch, generation) => {
      const user = await this.account(epoch, generation, false);
      this.owner = Number(user.id); this.phone = String(user.phone_number); this.generation = generation;
    });
  }
  private acceptChallenge(raw: TdObject, target: string): void {
    if (raw['@type'] !== 'authenticationCodeInfo' || typeof raw.phone_number !== 'string' || raw.phone_number.replace(/^\+/, '') !== target.replace(/^\+/, '') ||
      !Number.isInteger(raw.timeout) || Number(raw.timeout) < 0 || Number(raw.timeout) > 86400) throw new Error();
    this.target = target;
    this.delivery = authenticationCodeDelivery(raw.type);
    this.nextSupported = authenticationCodeDelivery(raw.next_type).supported;
    this.until = this.now() + Number(raw.timeout) * 1000;
    this.notice = '请填写新号码收到的验证码，确认后完成换绑';
  }
  send(value: string): Promise<void> {
    const target = value.trim();
    if (!/^\+[1-9]\d{5,14}$/.test(target) || target.slice(1) === this.phone || !this.owner) return Promise.reject(new Error('请填写与当前号码不同的国际格式手机号'));
    return this.run(async (epoch, generation) => {
      await this.account(epoch, generation, true);
      this.target = ''; this.delivery = undefined; this.nextSupported = false;
      const raw = await this.client.request('sendPhoneNumberCode', { phone_number: target, settings: null, type: { '@type': 'phoneNumberCodeTypeChange' } });
      this.guard(epoch, generation); await this.account(epoch, generation, true);
      this.acceptChallenge(raw, target);
    });
  }
  resend(): Promise<void> {
    if (!this.snapshot().canResend) return Promise.reject(new Error('请等待当前重发倒计时结束'));
    const target = this.target;
    return this.run(async (epoch, generation) => {
      await this.account(epoch, generation, true);
      const raw = await this.client.request('resendPhoneNumberCode', { reason: { '@type': 'resendCodeReasonUserRequest' } });
      this.guard(epoch, generation); await this.account(epoch, generation, true);
      this.acceptChallenge(raw, target);
    });
  }
  confirm(value: string): Promise<void> {
    const code = value.trim(), delivery = this.delivery, target = this.target;
    if (!this.snapshot().canConfirm || !delivery || !code || code.length > 128 || /[\u0000-\u001f\u007f]/.test(code) ||
      delivery.input === 'digits' && (!/^\d+$/.test(code) || code.length !== delivery.length) ||
      delivery.input === 'caller' && !/^\+?\d{1,32}$/.test(code)) return Promise.reject(new Error('请输入当前验证方式要求的验证码'));
    return this.run(async (epoch, generation) => {
      await this.account(epoch, generation, true);
      const raw = await this.client.request('checkPhoneNumberCode', { code }); this.guard(epoch, generation);
      if (raw['@type'] !== 'ok') throw new Error();
      const user = await this.account(epoch, generation, false);
      if (user.id !== this.owner || user.phone_number !== target.slice(1)) throw new Error();
      this.phone = String(user.phone_number); this.target = ''; this.delivery = undefined; this.nextSupported = false;
      this.notice = 'Telegram 已确认手机号变更';
    });
  }
  suspend(): void { ++this.epoch; this.owner = 0; this.generation = 0; this.phone = ''; this.target = ''; this.delivery = undefined; this.nextSupported = false; this.until = 0; this.error = ''; this.notice = ''; this.changed(); }
  stop(): void { this.closed = true; this.suspend(); this.unsubscribe(); this.listeners.clear(); }
}
