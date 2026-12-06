import type { JsonTransport } from './TdClient';
import { DemoTransport } from './DemoTransport';
import { asObject, textValue } from './Models';
import type { TdObject } from './Models';

export interface DemoLoginOptions {
  parameterFailures?: number;
  parameterDelayMs?: number;
}

// Explicit synthetic login mode. It never instantiates NativeTransport,
// contacts Telegram, or sends a real SMS/call; business fixtures remain DemoTransport.
export class DemoLoginTransport implements JsonTransport {
  readonly synthetic: boolean = true;
  private demo: DemoTransport;
  private callback: ((event: string) => void) | undefined;
  private state: string = 'authorizationStateWaitTdlibParameters';
  private phone: string = '+12025550123';
  private resendCount: number = 0;
  private until: number = 0;
  private now: () => number;
  private logoutTimer: ReturnType<typeof setTimeout> | undefined;
  private parameterFailures: number;
  private parameterFailuresRemaining: number = 0;
  private parameterDelayMs: number;
  private parameterTimers = new Set<ReturnType<typeof setTimeout>>();
  constructor(demo: DemoTransport = new DemoTransport(), now: () => number = () => Date.now(), options: DemoLoginOptions = {}) {
    this.demo = demo; this.now = now;
    this.parameterFailures = options.parameterFailures === 1 ? 1 : 0;
    this.parameterDelayMs = Math.min(5000, Math.max(0, options.parameterDelayMs || 0));
  }
  private clearParameterTimers(): void { this.parameterTimers.forEach(timer => clearTimeout(timer)); this.parameterTimers.clear(); }
  private current(): TdObject {
    if (this.state === 'authorizationStateWaitPassword') return { '@type': this.state, password_hint: '离线密码为 password_demo',
      has_recovery_email_address: true, has_passport_data: false, recovery_email_address_pattern: 'd***@example.com' };
    if (this.state === 'authorizationStateWaitRegistration') return { '@type': this.state,
      terms_of_service: { '@type': 'termsOfService', text: { '@type': 'formattedText', text: '这是一段离线注册条款样例，用于测试阅读与确认流程。', entities: [] }, min_user_age: 16, show_popup: true } };
    if (this.state !== 'authorizationStateWaitCode') return { '@type': this.state };
    return { '@type': this.state, code_info: { '@type': 'authenticationCodeInfo', phone_number: this.phone,
      type: { '@type': this.resendCount === 0 ? 'authenticationCodeTypeTelegramMessage' : this.resendCount === 1 ? 'authenticationCodeTypeSms' : 'authenticationCodeTypeCall', length: 5 },
      next_type: this.resendCount >= 2 ? null : { '@type': this.resendCount === 0 ? 'authenticationCodeTypeSms' : 'authenticationCodeTypeCall', length: 5 },
      timeout: this.resendCount >= 2 ? 0 : Math.max(0, Math.ceil((this.until - this.now()) / 1000)) } };
  }
  private emit(value: TdObject): void { this.callback?.(JSON.stringify(value)); }
  private transition(state: string): void { this.state = state; this.emit({ '@type': 'updateAuthorizationState', authorization_state: this.current() }); }
  start(callback: (event: string) => void): void {
    this.clearParameterTimers(); this.parameterFailuresRemaining = this.parameterFailures;
    if (this.logoutTimer !== undefined) clearTimeout(this.logoutTimer);
    this.callback = callback; this.state = 'authorizationStateWaitTdlibParameters'; this.resendCount = 0; this.until = 0; this.phone = '+12025550123';
    this.demo.start(event => { const value = asObject(JSON.parse(event)); if (value['@type'] !== 'updateAuthorizationState') this.callback?.(event); });
    this.emit({ '@type': 'updateAuthorizationState', authorization_state: this.current() });
  }
  send(payload: string): void {
    const request = asObject(JSON.parse(payload));
    const reply = (value: TdObject): void => this.emit({ ...value, '@extra': request['@extra'] });
    switch (request['@type']) {
      case 'getAuthorizationState': reply(this.current()); return;
      case 'setTdlibParameters': {
        const finish = (): void => {
          if (this.parameterFailuresRemaining > 0) {
            --this.parameterFailuresRemaining;
            reply({ '@type': 'error', code: 400, message: 'PRIVATE_SYNTHETIC_PARAMETER_FAILURE' }); return;
          }
          reply({ '@type': 'ok' }); this.transition('authorizationStateWaitPhoneNumber');
        };
        if (!this.parameterDelayMs) finish();
        else { const timer = setTimeout(() => { this.parameterTimers.delete(timer); finish(); }, this.parameterDelayMs); this.parameterTimers.add(timer); }
        return;
      }
      case 'setAuthenticationPhoneNumber':
        this.phone = textValue(request.phone_number); this.until = this.now() + 12000; this.resendCount = 0;
        reply({ '@type': 'ok' }); this.transition('authorizationStateWaitCode'); return;
      case 'resendAuthenticationCode':
        if (this.state !== 'authorizationStateWaitCode' || this.resendCount >= 2) { reply({ '@type': 'error', code: 400, message: 'No next demo method' }); return; }
        if (this.now() < this.until) { reply({ '@type': 'error', code: 429, message: `Too Many Requests: retry after ${Math.ceil((this.until - this.now()) / 1000)}` }); return; }
        ++this.resendCount; this.until = this.now() + 8000; reply({ '@type': 'ok' }); this.transition('authorizationStateWaitCode'); return;
      case 'checkAuthenticationCode':
        if (request.code === '86420') { reply({ '@type': 'ok' }); this.transition('authorizationStateWaitPassword'); return; }
        if (request.code === '13579') { reply({ '@type': 'ok' }); this.transition('authorizationStateWaitRegistration'); return; }
        if (request.code !== '24680') { reply({ '@type': 'error', code: 400, message: 'PHONE_CODE_INVALID' }); return; }
        reply({ '@type': 'ok' }); this.transition('authorizationStateReady'); return;
      case 'registerUser':
        if (this.state !== 'authorizationStateWaitRegistration' || !textValue(request.first_name).trim()) {
          reply({ '@type': 'error', code: 400, message: 'Registration unavailable' }); return;
        }
        reply({ '@type': 'ok' }); this.transition('authorizationStateReady'); return;
      case 'checkAuthenticationPassword':
        if (this.state !== 'authorizationStateWaitPassword' || request.password !== 'password_demo') { reply({ '@type': 'error', code: 400, message: 'Demo password invalid' }); return; }
        reply({ '@type': 'ok' }); this.transition('authorizationStateReady'); return;
      case 'requestAuthenticationPasswordRecovery':
        reply(this.state === 'authorizationStateWaitPassword' ? { '@type': 'ok' } : { '@type': 'error', code: 400, message: 'Demo recovery unavailable' }); return;
      case 'recoverAuthenticationPassword':
        if (this.state !== 'authorizationStateWaitPassword' || request.recovery_code !== '246810' || !textValue(request.new_password)) { reply({ '@type': 'error', code: 400, message: 'Demo recovery invalid' }); return; }
        reply({ '@type': 'ok' }); this.transition('authorizationStateReady'); return;
      case 'logOut':
        if (this.state !== 'authorizationStateReady') { reply({ '@type': 'error', code: 400, message: 'Demo is not authorized' }); return; }
        reply({ '@type': 'ok' }); this.transition('authorizationStateLoggingOut');
        this.logoutTimer = setTimeout(() => { this.logoutTimer = undefined; this.transition('authorizationStateClosed'); }, 80); return;
      default: this.demo.send(payload);
    }
  }
  async stop(): Promise<void> { this.clearParameterTimers(); if (this.logoutTimer !== undefined) clearTimeout(this.logoutTimer); this.logoutTimer = undefined; this.callback = undefined; this.phone = ''; this.state = 'authorizationStateClosed'; await this.demo.stop(); }
}
