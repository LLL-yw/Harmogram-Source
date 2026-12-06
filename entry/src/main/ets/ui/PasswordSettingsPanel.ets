import { PasswordSettings, PasswordSettingsSnapshot } from '../core/PasswordSettings';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';

@Component
export struct PasswordSettingsPanel {
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: PasswordSettingsSnapshot = { revision: 0, busy: false, recoveryPattern: '', notice: '', error: '' };
  @State private mode: string = '';
  @State private password: string = '';
  @State private newPassword: string = '';
  @State private repeatPassword: string = '';
  @State private hint: string = '';
  @State private email: string = '';
  @State private code: string = '';
  @State private changeEmail: boolean = false;
  @State private confirmed: boolean = false;
  @State private acting: boolean = false;
  @State private revealed: boolean = false;
  @State private error: string = '';
  private actor: PasswordSettings | undefined;
  private unsubscribe: (() => void) | undefined;
  private unservice: (() => void) | undefined;
  private active: boolean = false;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true;
    const service = AppSession.current;
    this.actor = service?.passwordSettings;
    this.unsubscribe = this.actor?.subscribe(() => this.refresh());
    this.unservice = service?.subscribe(() => this.refresh());
    this.onBackHandler(() => this.back());
    this.refresh();
    this.perform('refresh');
  }
  private clearFields(): void { this.password = ''; this.newPassword = ''; this.repeatPassword = ''; this.hint = ''; this.email = ''; this.code = ''; this.confirmed = false; }
  private refresh(): void {
    if (!this.active) return;
    this.revealed = !!this.actor && AppSession.current?.passwordSettings === this.actor && AppSession.visible && AppSession.current?.auth.state === 'authorizationStateReady';
    const state = this.actor?.snapshot();
    if (state && state.revision !== this.state.revision || !this.revealed) { this.clearFields(); this.mode = ''; }
    if (state) this.state = state;
  }
  private select(mode: string): void {
    this.clearFields(); this.error = ''; this.mode = mode;
    this.changeEmail = mode === 'password' && !this.state.state?.hasPassword;
  }
  private back(): void {
    if (this.acting || this.state.busy) return;
    if (this.confirmed) this.confirmed = false;
    else if (this.mode) { this.clearFields(); this.mode = ''; }
    else this.onClose();
  }
  aboutToDisappear(): void {
    this.active = false; this.unsubscribe?.(); this.unservice?.();
    this.actor?.suspend(); this.actor = undefined; this.clearFields(); this.onBackHandler(undefined);
  }
  private async perform(action: string): Promise<void> {
    const actor = this.actor;
    if (!this.active || !this.revealed || !actor || this.acting || this.state.busy) return;
    this.acting = true; this.error = '';
    try {
      switch (action) {
        case 'refresh': await actor.refresh(); break;
        case 'password': await actor.savePassword(this.password, this.newPassword, this.repeatPassword, this.hint, this.changeEmail ? this.email : undefined); break;
        case 'email': await actor.saveRecoveryEmail(this.password, this.email); break;
        case 'verify': await actor.confirmEmail(this.code); break;
        case 'resend': await actor.resendEmail(); break;
        case 'cancelEmail': await actor.cancelEmail(); break;
        case 'requestRecovery': await actor.requestRecovery(); break;
        case 'recover': await actor.recover(this.code, this.newPassword, this.repeatPassword, this.hint); break;
        case 'disable': await actor.removePassword(this.password); break;
        case 'reset': await actor.requestReset(); break;
        case 'cancelReset': await actor.cancelReset(); break;
      }
      if (this.active && AppSession.current?.passwordSettings === actor) {
        this.mode = actor.snapshot().state?.pendingEmail ? 'verify' : actor.snapshot().recoveryPattern ? 'recover' : '';
      }
    } catch (error) { if (this.active) this.error = (error as Error).message; }
    finally { this.clearFields(); if (this.active) { this.acting = false; this.refresh(); } }
  }
  private submitEnabled(): boolean {
    if (!this.revealed || this.acting || this.state.busy) return false;
    if (this.mode === 'password' || this.mode === 'recover') return !!this.newPassword && this.newPassword === this.repeatPassword &&
      (this.mode === 'recover' ? !!this.code.trim() : (!this.state.state?.hasPassword || !!this.password) && (!this.changeEmail || !!this.email.trim()));
    if (this.mode === 'verify') return !!this.code.trim();
    if (this.mode === 'email' || this.mode === 'disable') return !!this.password;
    return !!this.mode;
  }
  @Builder private newPasswordFields() {
    TextInput({ text: this.newPassword, placeholder: '新密码' }).type(InputType.Password).maxLength(1024).enabled(!this.acting && !this.confirmed)
      .onChange((value: string) => { this.newPassword = value; })
    TextInput({ text: this.repeatPassword, placeholder: '重复新密码' }).type(InputType.Password).maxLength(1024).enabled(!this.acting && !this.confirmed)
      .onChange((value: string) => { this.repeatPassword = value; })
    TextInput({ text: this.hint, placeholder: '密码提示（可选）' }).maxLength(256).enabled(!this.acting && !this.confirmed)
      .onChange((value: string) => { this.hint = value; })
  }
  build() {
    Column({ space: 12 }) {
      Row() {
        Button('返回').enabled(!this.acting && !this.state.busy).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.back())
        Text('两步验证').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.width('100%').padding(12).attributeModifier(this.glass)
      Scroll() {
        Column({ space: 14 }) {
          if (!this.revealed) { Text('账号安全设置已隐藏').fontColor('#718298') }
          else {
            if (this.demo) { Text('离线演示 · 邮箱验证码 246810').fontSize(13).fontColor('#A85D28').width('100%') }
            if (this.error || this.state.error) { Text(this.error || this.state.error).fontSize(14).fontColor('#A63B2E').width('100%') }
            if (this.state.notice) { Text(this.state.notice).fontSize(14).fontColor('#187CFF').width('100%') }
            if (this.state.state) {
              Text(this.state.state.hasPassword ? '两步验证已开启' : '两步验证尚未开启').fontSize(20).fontColor('#233650').width('100%')
              if (this.state.state.hint) { Text(`密码提示 ${this.state.state.hint}`).fontSize(14).fontColor('#718298').width('100%') }
              Text(this.state.state.hasRecoveryEmail ? '已设置恢复邮箱' : '尚未设置恢复邮箱').fontSize(14).fontColor('#718298').width('100%')
              if (this.state.state.pendingEmail) { Text(`等待验证 ${this.state.state.pendingEmail}`).fontSize(14).fontColor('#718298').width('100%') }
              if (this.state.state.pendingResetDate) { Text(`密码重置时间 ${new Date(this.state.state.pendingResetDate * 1000).toLocaleString()}`).fontSize(14).fontColor('#718298').width('100%') }
              if (!this.mode) {
                Button(this.state.state.hasPassword ? '修改两步验证密码' : '开启两步验证').width('100%').enabled(!this.acting).onClick(() => this.select('password'))
                if (this.state.state.hasPassword) {
                  Button('修改恢复邮箱').width('100%').enabled(!this.acting).onClick(() => this.select('email'))
                  Button('停用两步验证').width('100%').enabled(!this.acting).onClick(() => this.select('disable'))
                  if (this.state.state.hasRecoveryEmail) {
                    Button('通过恢复邮箱找回密码').width('100%').enabled(!this.acting).onClick(() => this.perform('requestRecovery'))
                  }
                  Button('无法使用密码和邮箱').width('100%').enabled(!this.acting).onClick(() => this.select('reset'))
                }
                if (this.state.state.pendingEmail) {
                  Button('填写邮箱验证码').width('100%').enabled(!this.acting).onClick(() => this.select('verify'))
                  Button('取消邮箱验证').width('100%').enabled(!this.acting).onClick(() => this.select('cancelEmail'))
                }
                if (this.state.state.pendingResetDate) {
                  Button('取消密码重置').width('100%').enabled(!this.acting).onClick(() => this.select('cancelReset'))
                }
              } else {
                if ((this.mode === 'password' && this.state.state.hasPassword) || this.mode === 'email' || this.mode === 'disable') {
                  TextInput({ text: this.password, placeholder: '当前两步验证密码' }).type(InputType.Password).maxLength(1024).enabled(!this.acting && !this.confirmed)
                    .onChange((value: string) => { this.password = value; })
                }
                if (this.mode === 'password' || this.mode === 'recover') { this.newPasswordFields() }
                if (this.mode === 'password') {
                  Row() {
                    Text('同时设置恢复邮箱').fontSize(14).fontColor('#233650').layoutWeight(1)
                    Toggle({ type: ToggleType.Switch, isOn: this.changeEmail }).enabled(!this.acting && !this.confirmed).onChange((value: boolean) => { this.changeEmail = value; })
                  }
                }
                if (this.mode === 'email' || this.mode === 'password' && this.changeEmail) {
                  TextInput({ text: this.email, placeholder: this.mode === 'email' ? '恢复邮箱，留空可移除' : '恢复邮箱' }).maxLength(320).enabled(!this.acting && !this.confirmed)
                    .onChange((value: string) => { this.email = value; })
                }
                if (this.mode === 'verify' || this.mode === 'recover') {
                  TextInput({ text: this.code, placeholder: '邮箱验证码' }).maxLength(128).enabled(!this.acting && !this.confirmed).onChange((value: string) => { this.code = value; })
                }
                if (this.mode === 'verify') {
                  Button('重新发送验证码').width('100%').enabled(!this.acting).onClick(() => this.perform('resend'))
                }
                if (this.mode === 'disable') {
                  Text(this.state.state.hasPassportData ? '停用会降低账号保护，请确认已处理与密码关联的 Telegram Passport 数据。' : '停用后登录时将不再要求两步验证密码。')
                    .fontSize(14).fontColor('#A63B2E').width('100%')
                }
                if (this.mode === 'reset') { Text('Telegram 会决定等待时间，等待结束后需要再次确认重置。').fontSize(14).fontColor('#718298').width('100%') }
                if (this.confirmed) {
                  Text('确认提交本次账号安全变更？').fontSize(15).fontColor('#233650').width('100%')
                  Button(this.acting ? '正在提交…' : '确认提交').id('password-settings-confirm').width('100%').enabled(this.submitEnabled()).onClick(() => this.perform(this.mode))
                  Button('返回修改').width('100%').enabled(!this.acting).onClick(() => { this.confirmed = false; })
                } else {
                  Button('下一步').width('100%').enabled(this.submitEnabled()).onClick(() => { this.confirmed = true; })
                }
              }
            }
            Button(this.state.busy ? '正在核对…' : '重新读取安全状态').width('100%').enabled(!this.acting && !this.state.busy).onClick(() => this.perform('refresh'))
          }
        }.width('100%').padding(18).attributeModifier(this.glass)
      }.width('100%').layoutWeight(1)
    }.width('100%').constraintSize({ maxWidth: 680 }).height('100%')
  }
}
