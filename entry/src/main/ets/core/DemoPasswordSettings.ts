import type { TdObject } from './Models';
import { textValue } from './Models';

export class DemoPasswordSettings {
  private password = '';
  private hint = '';
  private email = '';
  private pending?: { password: string; hint: string; email: string };
  private recoveryRequested = false;
  private resetDate = 0;
  reset(): void { this.password = ''; this.hint = ''; this.email = ''; this.pending = undefined; this.recoveryRequested = false; this.resetDate = 0; }
  private code(): TdObject { return { '@type': 'emailAddressAuthenticationCodeInfo', email_address_pattern: 'd***@example.com', length: 6 }; }
  private state(): TdObject {
    return { '@type': 'passwordState', has_password: !!this.password, password_hint: this.hint, has_recovery_email_address: !!this.email,
      has_passport_data: false, recovery_email_address_code_info: this.pending ? this.code() : null, login_email_address_pattern: '', pending_reset_date: this.resetDate };
  }
  private error(): TdObject { return { '@type': 'error', code: 400, message: 'Synthetic password operation rejected' }; }
  handle(request: TdObject): TdObject | undefined {
    switch (request['@type']) {
      case 'getPasswordState': return this.state();
      case 'setPassword': {
        if (request.old_password !== this.password || typeof request.new_password !== 'string') return this.error();
        const next = { password: request.new_password, hint: textValue(request.new_hint), email: request.set_recovery_email_address ? textValue(request.new_recovery_email_address) : this.email };
        if (request.set_recovery_email_address && next.email) this.pending = next;
        else { this.password = next.password; this.hint = next.hint; this.email = next.email; this.pending = undefined; }
        return this.state();
      }
      case 'setRecoveryEmailAddress': {
        if (!this.password || request.password !== this.password) return this.error();
        const email = textValue(request.new_recovery_email_address);
        if (email) this.pending = { password: this.password, hint: this.hint, email };
        else { this.email = ''; this.pending = undefined; }
        return this.state();
      }
      case 'checkRecoveryEmailAddressCode': {
        if (!this.pending || request.code !== '246810') return this.error();
        this.password = this.pending.password; this.hint = this.pending.hint; this.email = this.pending.email; this.pending = undefined;
        return this.state();
      }
      case 'resendRecoveryEmailAddressCode': return this.pending ? this.state() : this.error();
      case 'cancelRecoveryEmailAddressVerification': this.pending = undefined; return this.state();
      case 'requestPasswordRecovery':
        if (!this.password || !this.email) return this.error();
        this.recoveryRequested = true; return this.code();
      case 'recoverPassword':
        if (!this.recoveryRequested || request.recovery_code !== '246810' || typeof request.new_password !== 'string') return this.error();
        this.password = request.new_password; this.hint = textValue(request.new_hint); this.recoveryRequested = false; this.resetDate = 0;
        return this.state();
      case 'resetPassword':
        if (!this.password) return this.error();
        if (this.resetDate && this.resetDate <= Math.floor(Date.now() / 1000)) { this.password = ''; this.resetDate = 0; return { '@type': 'resetPasswordResultOk' }; }
        this.resetDate = Math.floor(Date.now() / 1000) + 7 * 86400;
        return { '@type': 'resetPasswordResultPending', pending_reset_date: this.resetDate };
      case 'cancelPasswordReset': this.resetDate = 0; return { '@type': 'ok' };
      default: return undefined;
    }
  }
}
