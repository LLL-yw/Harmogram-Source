import { LoginCodeSnapshot } from '../core/LoginCodes';

@Component
export struct LoginCodePanel {
  @Prop state: LoginCodeSnapshot;
  @Prop value: string = '';
  @Prop busy: boolean = false;
  onInput: (value: string) => void = () => {};
  onSubmit: () => void = () => {};
  onResend: () => void = () => {};
  onRefresh: () => void = () => {};
  private inputController: TextInputController = new TextInputController();
  build() {
    Column({ space: 12 }) {
      Text(this.state.phoneHint).id('auth-code-phone').fontSize(13).fontColor('#718298').width('100%')
      Text(`当前方式：${this.state.delivery}`).id('auth-code-delivery').fontSize(16).fontColor('#233650').width('100%')
      if (this.state.input) {
        TextInput({ text: this.value, placeholder: this.state.input === 'digits' ? `请输入 ${this.state.length} 位数字` : '输入当前方式要求的内容', controller: this.inputController })
          .id('auth-code-input').maxLength(128).type(this.state.input === 'digits' ? InputType.Number : this.state.input === 'caller' ? InputType.PhoneNumber : InputType.Normal)
          .enabled(!this.busy && !this.state.busy).onChange(value => this.onInput(value))
        Button('继续').id('auth-code-submit').width('100%').backgroundColor('#187CFF')
          .enabled(!this.busy && this.state.canSubmit && !!this.value).onClick(() => { this.inputController.stopEditing(); this.onSubmit(); })
      } else { Text('当前方式需要尚未接入的平台能力，可查看下一种方式或刷新状态。').fontSize(13).fontColor('#A85D28').width('100%') }
      Text(this.state.nextDelivery ? `下一种方式：${this.state.nextDelivery}` : '暂无其他验证码方式').id('auth-code-next').fontSize(13).fontColor('#62758E').width('100%')
      Text(!this.state.nextDelivery ? '暂无可重发方式' : this.state.remaining > 0 ? `重新请求还需等待 ${this.state.remaining} 秒` : this.state.canResend ? '可重新请求验证码' : '请查看当前验证方式或刷新状态')
        .id('auth-code-countdown').fontSize(13).fontColor('#718298').width('100%')
      Button('重发验证码').id('auth-code-resend').width('100%').backgroundColor('#EAF2FF').fontColor('#187CFF')
        .enabled(!this.busy && this.state.canResend).onClick(() => { this.inputController.stopEditing(); this.onResend(); })
      Button('刷新验证码状态').id('auth-code-refresh').width('100%').backgroundColor(Color.Transparent).fontColor('#187CFF')
        .enabled(!this.busy && !this.state.busy).onClick(() => { this.inputController.stopEditing(); this.onRefresh(); })
      if (this.state.notice) { Text(this.state.notice).id('auth-code-notice').fontSize(13).fontColor('#187CFF').width('100%') }
      if (this.state.error) { Text(this.state.error).id('auth-code-error').fontSize(13).fontColor('#A63B2E').width('100%') }
    }.width('100%')
  }
}
