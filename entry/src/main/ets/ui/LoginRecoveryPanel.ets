import { LoginPasswordRecovery, LoginRecoverySnapshot } from '../core/LoginPasswordRecovery';
import { AppSession } from '../platform/AppSession';

@Component
export struct LoginRecoveryPanel {
  @State private state: LoginRecoverySnapshot = { active: false, revision: 0, hint: '', emailPattern: '', hasEmail: false, requested: false, busy: false, uncertain: false, error: '' };
  @State private code: string = '';
  @State private password: string = '';
  @State private repeat: string = '';
  @State private hint: string = '';
  @State private confirmation: boolean = false;
  @State private error: string = '';
  private actor: LoginPasswordRecovery | undefined;
  private unsubscribe: (() => void) | undefined;
  private active: boolean = false;
  aboutToAppear(): void {
    this.active = true; this.actor = AppSession.current?.loginPasswordRecovery;
    this.unsubscribe = this.actor?.subscribe(() => this.refresh());
    this.refresh(); this.perform('refresh');
  }
  private clearFields(): void { this.code = ''; this.password = ''; this.repeat = ''; this.hint = ''; this.confirmation = false; }
  private refresh(): void {
    if (!this.active || !this.actor) return;
    const state = this.actor.snapshot();
    if (state.revision !== this.state.revision) this.clearFields();
    this.state = state;
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); this.actor?.suspend(); this.actor = undefined; this.clearFields(); }
  private async perform(action: string): Promise<void> {
    const actor = this.actor;
    if (!this.active || !actor || this.state.busy) return;
    const current = (): boolean => this.active && AppSession.visible && AppSession.current?.loginPasswordRecovery === actor;
    this.error = '';
    try {
      if (action === 'request') await actor.request(current);
      else if (action === 'recover') await actor.recover(this.code, this.password, this.repeat, this.hint, current);
      else await actor.refresh(current);
    } catch (error) { if (this.active) this.error = (error as Error).message; }
    finally { this.clearFields(); }
  }
  build() {
    Column({ space: 12 }) {
      if (this.state.hint) { Text(`密码提示 ${this.state.hint}`).fontSize(14).fontColor('#718298').width('100%') }
      if (this.error || this.state.error) { Text(this.error || this.state.error).fontSize(14).fontColor('#A63B2E').width('100%') }
      if (this.state.hasEmail) {
        if (this.state.emailPattern) { Text(`恢复邮箱 ${this.state.emailPattern}`).fontSize(14).fontColor('#718298').width('100%') }
        if (this.state.requested) {
          TextInput({ text: this.code, placeholder: '邮箱验证码' }).maxLength(128).enabled(!this.state.busy && !this.confirmation).onChange((value: string) => { this.code = value; })
          TextInput({ text: this.password, placeholder: '新两步验证密码' }).maxLength(1024).type(InputType.Password).enabled(!this.state.busy && !this.confirmation).onChange((value: string) => { this.password = value; })
          TextInput({ text: this.repeat, placeholder: '重复新密码' }).maxLength(1024).type(InputType.Password).enabled(!this.state.busy && !this.confirmation).onChange((value: string) => { this.repeat = value; })
          TextInput({ text: this.hint, placeholder: '新密码提示（可选）' }).maxLength(256).enabled(!this.state.busy && !this.confirmation).onChange((value: string) => { this.hint = value; })
          if (this.confirmation) {
            Text('确认通过邮箱验证码重新设置密码并登录？').fontSize(14).fontColor('#233650').width('100%')
            Button('确认恢复并登录').id('login-recovery-confirm').width('100%').enabled(!this.state.busy && !this.state.uncertain).onClick(() => this.perform('recover'))
            Button('返回修改').enabled(!this.state.busy).onClick(() => { this.confirmation = false; })
          } else {
            Button('恢复密码…').width('100%').enabled(!this.state.busy && !this.state.uncertain && !!this.code.trim() && !!this.password && this.password === this.repeat)
              .onClick(() => { this.confirmation = true; })
          }
        }
        Button(this.state.requested ? '重新发送恢复邮件' : '忘记密码，发送恢复邮件').id('login-recovery-request').width('100%')
          .enabled(this.state.active && !this.state.busy && !this.state.uncertain && !this.confirmation).onClick(() => this.perform('request'))
      } else if (this.state.active) {
        Text('账号未设置恢复邮箱，可在已登录设备中处理密码重置。').fontSize(14).fontColor('#718298').width('100%')
      }
    }.width('100%')
  }
}
