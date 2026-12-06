import { PhoneNumberChange, PhoneNumberSnapshot } from '../core/PhoneNumberChange';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';

@Component
export struct PhoneNumberChangePanel {
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: PhoneNumberSnapshot = { revision: 0, busy: false, loaded: false, currentHint: '', targetHint: '', delivery: '',
    input: '', length: 0, remaining: 0, canConfirm: false, canResend: false, notice: '', error: '' };
  @State private phone: string = '';
  @State private code: string = '';
  @State private confirmation: string = '';
  @State private acting: boolean = false;
  @State private revealed: boolean = false;
  @State private error: string = '';
  private actor: PhoneNumberChange | undefined;
  private unsubscribe: (() => void) | undefined;
  private unservice: (() => void) | undefined;
  private active: boolean = false;
  private timer: number = -1;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true;
    const service = AppSession.current;
    this.actor = service?.phoneNumberChange;
    this.unsubscribe = this.actor?.subscribe(() => this.refresh());
    this.unservice = service?.subscribe(() => this.refresh());
    this.onBackHandler(() => this.back());
    this.refresh(); this.perform('refresh');
  }
  private refresh(): void {
    if (!this.active) return;
    if (this.timer !== -1) clearTimeout(this.timer);
    this.timer = -1;
    this.revealed = !!this.actor && AppSession.current?.phoneNumberChange === this.actor && AppSession.visible && AppSession.current?.auth.state === 'authorizationStateReady';
    const state = this.actor?.snapshot();
    if (!this.revealed || state && state.revision !== this.state.revision) { this.phone = ''; this.code = ''; this.confirmation = ''; }
    if (state) this.state = state;
    if (this.revealed && this.state.remaining > 0) this.timer = setTimeout(() => { this.timer = -1; this.refresh(); }, 1000);
  }
  private back(): void {
    if (this.acting || this.state.busy) return;
    if (this.confirmation) this.confirmation = ''; else this.onClose();
  }
  aboutToDisappear(): void {
    this.active = false; this.unsubscribe?.(); this.unservice?.(); if (this.timer !== -1) clearTimeout(this.timer);
    this.actor?.suspend(); this.actor = undefined; this.phone = ''; this.code = ''; this.onBackHandler(undefined);
  }
  private async perform(action: string): Promise<void> {
    const actor = this.actor;
    if (!actor || !this.active || !this.revealed || this.acting || this.state.busy) return;
    this.acting = true; this.error = ''; this.confirmation = '';
    try {
      if (action === 'send') await actor.send(this.phone);
      else if (action === 'confirm') await actor.confirm(this.code);
      else if (action === 'resend') await actor.resend();
      else await actor.refresh();
    } catch (error) { if (this.active) this.error = (error as Error).message; }
    finally { this.code = ''; if (this.active) { this.acting = false; this.refresh(); } }
  }
  build() {
    Column({ space: 12 }) {
      Row() {
        Button('返回').enabled(!this.acting && !this.state.busy).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.back())
        Text('更换手机号').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.width('100%').padding(12).attributeModifier(this.glass)
      Scroll() {
        Column({ space: 14 }) {
          if (!this.revealed) { Text('手机号设置已隐藏').fontColor('#718298') }
          else {
            if (this.demo) { Text('离线演示 · 验证码 24680').fontSize(13).fontColor('#A85D28').width('100%') }
            if (this.error || this.state.error) { Text(this.error || this.state.error).fontSize(14).fontColor('#A63B2E').width('100%') }
            if (this.state.notice) { Text(this.state.notice).fontSize(14).fontColor('#187CFF').width('100%') }
            if (this.state.loaded) {
              Text(`当前号码 ${this.state.currentHint}`).fontSize(18).fontColor('#233650').width('100%')
              if (!this.state.targetHint) {
                TextInput({ text: this.phone, placeholder: '新手机号，包含 + 和国家区号' }).id('phone-change-number').maxLength(16)
                  .enabled(!this.acting && !this.confirmation).onChange((value: string) => { this.phone = value; })
                Text('换绑后账号将使用新号码登录，现有聊天与联系人随账号保留。').fontSize(14).fontColor('#718298').width('100%')
                Button('验证新号码').width('100%').enabled(!this.acting && !this.confirmation && !!this.phone.trim())
                  .onClick(() => { this.confirmation = 'send'; })
              } else {
                Text(`正在验证 ${this.state.targetHint}`).fontSize(16).fontColor('#233650').width('100%')
                Text(this.state.delivery).fontSize(14).fontColor('#718298').width('100%')
                TextInput({ text: this.code, placeholder: this.state.length ? `${this.state.length} 位验证码` : '验证码' }).id('phone-change-code').maxLength(128)
                  .type(this.state.input === 'digits' ? InputType.Number : InputType.Normal).enabled(!this.acting && !this.confirmation && this.state.canConfirm)
                  .onChange((value: string) => { this.code = value; })
                Button('确认换绑…').width('100%').enabled(!this.acting && !this.confirmation && this.state.canConfirm && !!this.code.trim())
                  .onClick(() => { this.confirmation = 'confirm'; })
                Button(this.state.remaining > 0 ? `${this.state.remaining} 秒后可重发` : '重新发送验证码').width('100%')
                  .enabled(!this.acting && !this.confirmation && this.state.canResend).onClick(() => this.perform('resend'))
              }
              if (this.confirmation) {
                Text(this.confirmation === 'send' ? `向 ${this.phone.trim()} 发送验证码？` : `将账号号码换成 ${this.state.targetHint}？`)
                  .fontSize(15).fontColor('#233650').width('100%')
                Button('确认').id('phone-change-confirm').width('100%').enabled(!this.acting).onClick(() => this.perform(this.confirmation))
                Button('取消').width('100%').enabled(!this.acting).onClick(() => { this.confirmation = ''; })
              }
            }
            Button(this.state.busy ? '正在核对…' : this.state.targetHint ? '重新读取号码并结束本页验证' : '重新读取当前号码').width('100%')
              .enabled(!this.acting && !this.state.busy && !this.confirmation).onClick(() => this.perform('refresh'))
          }
        }.width('100%').padding(18).attributeModifier(this.glass)
      }.width('100%').layoutWeight(1)
    }.width('100%').constraintSize({ maxWidth: 680 }).height('100%')
  }
}
