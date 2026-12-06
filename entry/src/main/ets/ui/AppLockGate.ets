import { LockSnapshot, emptyLock } from '../core/AppLock';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';
import { AmbientBackdrop } from './AmbientBackdrop';

@Component
export struct AppLockGate {
  @Prop state: LockSnapshot = emptyLock();
  @Prop privacyReady: boolean = false;
  @Prop privacyError: string = '';
  private glass: GlassStyle = new GlassStyle(false, false, 32);
  private async unlock(): Promise<void> { try { await AppSession.lock?.unlock(); } catch (_) {} }
  private async retry(): Promise<void> { try { await AppSession.lock?.load(); AppSession.privacy.retry(); } catch (_) {} }
  build() {
    Stack() {
      AmbientBackdrop({ dark: false })
      Column({ space: 18 }) {
        Text('Harmogram').fontSize(31).fontWeight(FontWeight.Medium).fontColor('#233650')
        Text(!this.state.ready ? '正在读取保护设置' : this.state.locked ? '应用已锁定' : '正在确认窗口保护').id('app-lock-status').fontSize(21).fontColor('#233650')
        Text(this.state.error || this.privacyError || (this.state.available ? '使用系统锁屏密码、指纹或人脸认证继续。' : '请在系统设置中配置锁屏密码或支持的生物认证，然后重新检查。'))
          .fontSize(14).fontColor('#718298').textAlign(TextAlign.Center)
        if (this.state.busy) { LoadingProgress().width(32).height(32) }
        Button(this.state.busy ? '等待系统认证…' : '验证并解锁').id('app-lock-unlock').width('100%')
          .enabled(this.state.ready && this.state.locked && this.state.available && !this.state.busy).onClick(() => this.unlock())
        if (this.state.busy) { Button('取消认证').id('app-lock-cancel').backgroundColor(Color.Transparent).fontColor('#187CFF').onClick(() => AppSession.lock?.lock()) }
        else { Button('重新检查').id('app-lock-retry').backgroundColor(Color.Transparent).fontColor('#187CFF').onClick(() => this.retry()) }
        Text('认证成功前聊天内容保持隐藏').fontSize(12).fontColor('#8996A7')
      }.padding(28).constraintSize({ maxWidth: 480 }).width('90%').attributeModifier(this.glass)
    }.width('100%').height('100%')
  }
}
