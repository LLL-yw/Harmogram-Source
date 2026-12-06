import { AccountLogout, LogoutSnapshot } from '../core/AccountLogout';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';

@Component
export struct AccountPanel {
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onDisconnect: () => Promise<void> = async () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: LogoutSnapshot = { busy: false, locked: false, completed: false, closed: false, notice: '', error: '' };
  @State private closing: boolean = false;
  private logout: AccountLogout | undefined;
  private unsubscribe: (() => void) | undefined;
  private active: boolean = false;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.logout = AppSession.current?.logout;
    this.state = this.logout?.snapshot() || this.state;
    this.unsubscribe = this.logout?.subscribe(() => { if (this.active) this.state = this.logout!.snapshot(); });
    this.onBackHandler(() => this.back());
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); this.logout?.cancel(); this.onBackHandler(undefined); }
  private back(): void { if (!this.state.busy && !this.state.locked && !this.closing) { this.logout?.cancel(); this.onClose(); } }
  private async perform(confirm: boolean): Promise<void> {
    try {
      if (!this.logout) throw new Error('账号状态不可用');
      if (confirm && this.state.plan) await this.logout.commit(this.state.plan); else if (!confirm) await this.logout.prepare();
    } catch (_) { if (this.active) this.state = { busy: this.state.busy, locked: this.state.locked, completed: this.state.completed,
      closed: this.state.closed, plan: this.state.plan, notice: this.state.notice, error: '操作不可用，请重新打开账号页面' }; }
  }
  build() {
    Column({ space: 14 }) {
      Row({ space: 10 }) {
        Button('返回').id('account-back').enabled(!this.state.busy && !this.state.locked && !this.closing).backgroundColor(Color.Transparent).fontColor('#187CFF').onClick(() => this.back())
        Text('账号与连接').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.width('100%').padding(12).attributeModifier(this.glass)
      Scroll() {
        Column({ space: 16 }) {
          if (this.demo) { Text('离线账号演示：不会退出任何真实 Telegram 账号。').id('account-demo-scope').fontSize(13).fontColor('#A85D28').width('100%') }
          Text(this.state.completed ? '已退出账号' : '管理当前连接').fontSize(24).fontWeight(FontWeight.Bold).fontColor('#233650').width('100%')
          if (this.state.notice) { Text(this.state.notice).id('account-notice').fontSize(15).fontColor('#187CFF').width('100%') }
          if (this.state.error) { Text(this.state.error).id('account-error').fontSize(14).fontColor('#B44739').width('100%') }
          if (this.state.plan) {
            Text(`退出 ${this.state.plan.name}？`).id('account-confirm-name').fontSize(19).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
            Text('退出会结束此设备上的账号会话。未发送内容和当前连接内的草稿会清理；已保存到相册或文件的内容会保留。再次使用需要重新登录。').fontSize(14).fontColor('#5F7188').width('100%')
            Button('确认退出账号').id('account-confirm-logout').width('100%').backgroundColor('#B44739').fontColor(Color.White).enabled(!this.state.busy)
              .onClick(() => this.perform(true))
            Button('取消退出').id('account-cancel-logout').width('100%').backgroundColor('#EAF2FF').fontColor('#187CFF').enabled(!this.state.busy).onClick(() => this.logout?.cancel())
          } else if (!this.state.locked && !this.state.closed) {
            Text('断开连接会保留登录会话，再次连接可读取已有授权状态。').fontSize(14).fontColor('#5F7188').width('100%')
            Text('如需结束此设备上的登录，请选择退出账号，并确认账号名称。').fontSize(14).fontColor('#5F7188').width('100%')
            Button(this.state.busy ? '正在确认账号…' : '退出账号').id('account-prepare-logout').width('100%').backgroundColor('#FCECE9').fontColor('#B44739').enabled(!this.state.busy).onClick(() => this.perform(false))
          }
          if (this.state.busy) { LoadingProgress().width(32).height(32) }
          Button(this.state.completed ? '返回登录页' : this.state.locked ? '关闭连接并返回' : '仅断开连接').id('account-disconnect').width('100%')
            .backgroundColor('#EAF2FF').fontColor('#187CFF').enabled(!this.state.busy && !this.closing).onClick(async () => { this.closing = true; await this.onDisconnect(); })
        }.padding(22).width('100%').constraintSize({ maxWidth: 580 }).attributeModifier(this.glass)
      }.width('100%').layoutWeight(1)
    }.width('100%').height('100%')
  }
}
