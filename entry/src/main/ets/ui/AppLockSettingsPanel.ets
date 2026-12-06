import { LockSnapshot, emptyLock } from '../core/AppLock';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';

@Component
export struct AppLockSettingsPanel {
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: LockSnapshot = emptyLock();
  @State private error: string = '';
  private active: boolean = false;
  private unsubscribe: (() => void) | undefined;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.state = AppSession.lock?.snapshot() || emptyLock();
    this.unsubscribe = AppSession.lock?.subscribe(() => { if (this.active) this.state = AppSession.lock!.snapshot(); });
    this.onBackHandler(() => { if (this.state.busy) AppSession.lock?.lock(); this.onClose(); });
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); if (this.state.busy) AppSession.lock?.lock(); this.onBackHandler(undefined); }
  private async change(): Promise<void> {
    const actor = AppSession.lock;
    try { this.error = ''; if (!actor) throw new Error('应用锁不可用'); await actor.change(!this.state.enabled, () => this.active && AppSession.lock === actor && AppSession.visible); }
    catch (_) { if (this.active) this.error = '未完成认证或保存，请核对后重试'; }
  }
  private async refresh(): Promise<void> { try { this.error = ''; await AppSession.lock?.load(); } catch (_) { if (this.active) this.error = '未能重新检查系统认证'; } }
  build() {
    Column({ space: 16 }) {
      Row() {
        Button('返回').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.busy).onClick(() => this.onClose())
        Text('应用锁').fontSize(22).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.width('100%').padding(12).attributeModifier(this.glass)
      Column({ space: 16 }) {
        Text(this.state.enabled ? '系统认证保护已开启' : '应用锁未开启').id('app-lock-setting-state').fontSize(21).fontColor('#233650').width('100%')
        Text('开启后，每次进入后台或重新启动都需要验证身份。使用系统锁屏密码、指纹或满足安全要求的人脸认证。').fontSize(15).fontColor('#62758E').width('100%')
        Text('密码和生物信息由系统处理。开启期间应用窗口保持隐私保护；锁定时关闭媒体播放并暂停页面操作。离线演示也受同一把锁保护。').fontSize(14).fontColor('#718298').width('100%')
        if (!this.state.available) { Text('当前没有可用的系统认证，请先在系统设置中配置锁屏密码或生物认证。').fontSize(14).fontColor('#A16E31').width('100%') }
        if (this.error || this.state.error) { Text(this.error || this.state.error).fontSize(13).fontColor('#B44739').width('100%') }
        Button(this.state.busy ? '正在验证…' : this.state.enabled ? '验证并关闭应用锁' : '验证并开启应用锁').id('app-lock-setting-toggle').width('100%')
          .enabled(this.state.ready && this.state.available && !this.state.busy).onClick(() => this.change())
        if (this.state.enabled) { Button('立即锁定').id('app-lock-now').width('100%').enabled(!this.state.busy).onClick(() => AppSession.lock?.lock()) }
        Button('重新检查系统认证').width('100%').enabled(!this.state.busy).onClick(() => this.refresh())
      }.width('100%').padding(20).attributeModifier(this.glass)
      Blank().layoutWeight(1)
    }.padding(12).constraintSize({ maxWidth: 680 }).width('100%').height('100%')
  }
}
