import { LoginRegistration, RegistrationSnapshot } from '../core/LoginRegistration';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';

@Component
export struct RegistrationPanel {
  @State private firstName: string = '';
  @State private lastName: string = '';
  @State private accepted: boolean = false;
  @State private notifyContacts: boolean = false;
  @State private state: RegistrationSnapshot = { active: false, revision: 0, terms: '', minimumAge: 0, termsAvailable: false, busy: false, uncertain: false, error: '' };
  @State private error: string = '';
  private actor: LoginRegistration | undefined;
  private unsubscribe: (() => void) | undefined;
  private active: boolean = false;
  private glass: GlassStyle = new GlassStyle(false, false, 24);
  aboutToAppear(): void {
    this.active = true;
    this.actor = AppSession.current?.registration;
    this.unsubscribe = this.actor?.subscribe(() => this.refresh());
    this.refresh();
  }
  private refresh(): void {
    if (!this.active || !this.actor || this.actor !== AppSession.current?.registration) return;
    const state = this.actor.snapshot();
    if (state.revision !== this.state.revision) { this.accepted = false; this.error = ''; }
    this.state = state;
  }
  private async register(): Promise<void> {
    const actor = this.actor;
    if (!actor || !this.active || this.state.busy || actor !== AppSession.current?.registration) return;
    this.error = '';
    try {
      await actor.register(this.firstName, this.lastName, this.accepted, this.state.revision, this.notifyContacts,
        () => this.active && AppSession.visible && AppSession.current?.registration === actor);
    } catch (error) { if (this.active) this.error = (error as Error).message; }
  }
  aboutToDisappear(): void {
    this.active = false;
    this.unsubscribe?.();
    this.actor = undefined;
    this.firstName = ''; this.lastName = ''; this.accepted = false;
  }
  build() {
    Column({ space: 14 }) {
      TextInput({ text: this.firstName, placeholder: '名字（必填）' }).id('registration-first-name').maxLength(64)
        .enabled(!this.state.busy && !this.state.uncertain).onChange((value: string) => { this.firstName = value; })
      TextInput({ text: this.lastName, placeholder: '姓氏（可选）' }).id('registration-last-name').maxLength(64)
        .enabled(!this.state.busy && !this.state.uncertain).onChange((value: string) => { this.lastName = value; })
      if (this.state.terms) {
        Text('Telegram 服务条款').fontSize(17).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
        Text(this.state.terms).id('registration-terms').fontSize(14).fontColor('#415976').copyOption(CopyOptions.LocalDevice).width('100%')
      }
      if (this.state.terms || this.state.minimumAge > 0) {
        Row({ space: 10 }) {
          Checkbox({ name: 'registration-consent' }).select(this.accepted).enabled(!this.state.busy && !this.state.uncertain)
            .onChange((checked: boolean) => { this.accepted = checked; })
          Text(this.state.minimumAge > 0 ? `我已阅读并同意条款，且已满 ${this.state.minimumAge} 周岁` : '我已阅读并同意以上条款')
            .fontSize(14).fontColor('#233650').layoutWeight(1)
        }.width('100%')
      }
      Row({ space: 10 }) {
        Text('通知已保存我号码的联系人').fontSize(14).fontColor('#233650').layoutWeight(1)
        Toggle({ type: ToggleType.Switch, isOn: this.notifyContacts }).enabled(!this.state.busy && !this.state.uncertain)
          .onChange((enabled: boolean) => { this.notifyContacts = enabled; })
      }.width('100%')
      if (!this.state.termsAvailable) { Text('注册条款尚未读取完整，请刷新登录状态').fontSize(14).fontColor('#A63B2E') }
      if (this.error || this.state.error) { Text(this.error || this.state.error).fontSize(14).fontColor('#A63B2E').width('100%') }
      Button(this.state.busy ? '正在创建账号…' : '创建 Telegram 账号').id('registration-submit').width('100%')
        .enabled(this.state.active && !this.state.busy && !this.state.uncertain && this.state.termsAvailable && !!this.firstName.trim() &&
          (!(this.state.terms || this.state.minimumAge > 0) || this.accepted)).onClick(() => this.register())
    }.width('100%').padding(18).attributeModifier(this.glass)
  }
}
