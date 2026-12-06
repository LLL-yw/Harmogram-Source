import { NotificationScopesSnapshot, NotificationScopeRow, emptyNotificationScopes } from '../core/NotificationScopes';
import { TelegramService } from '../core/TelegramService';
import { ContentScope } from '../core/ContentProtection';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';

@Component
export struct NotificationDefaultsPanel {
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: NotificationScopesSnapshot = emptyNotificationScopes();
  @State private revealed: boolean = false;
  @State private error: string = '';
  private service: TelegramService | undefined;
  private content: ContentScope | undefined;
  private active = false;
  private unsubscribers: (() => void)[] = [];
  private timer: number = 0;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.service = AppSession.current;
    this.content = AppSession.content?.open(); this.content?.update([0]);
    const service = this.service;
    if (service) this.unsubscribers = [service.subscribe(() => this.refresh()), service.notificationScopes.subscribe(() => this.refresh())];
    this.unsubscribers.push(AppSession.privacy.subscribe(() => this.refresh()));
    this.timer = setInterval(() => this.refresh(), 1000);
    this.onBackHandler(() => this.onClose()); this.refresh(); this.read();
  }
  aboutToDisappear(): void {
    this.active = false; clearInterval(this.timer); this.unsubscribers.forEach(fn => fn()); this.unsubscribers = [];
    this.content?.close(); this.service = undefined; this.state = emptyNotificationScopes(); this.onBackHandler(undefined);
  }
  private refresh(): void {
    if (!this.active) return;
    if (!this.service || this.service !== AppSession.current) { this.state = emptyNotificationScopes(); this.revealed = false; return; }
    if (!AppSession.visible) { this.state = emptyNotificationScopes(); this.revealed = false; return; }
    this.state = this.service.notificationScopes.snapshot();
    this.revealed = AppSession.visible && this.service.auth.state === 'authorizationStateReady' && AppSession.privacy.snapshot().canRevealProtected;
  }
  private async read(): Promise<void> {
    this.error = ''; const service = this.service;
    try { if (!service || service !== AppSession.current) throw new Error(); await service.notificationScopes.refresh(); }
    catch (_) { if (this.active) this.error = '默认通知设置未能完整读取，请等待连接就绪后重试'; }
  }
  private title(row: NotificationScopeRow): string { return row.scope === 'private' ? '私聊' : row.scope === 'group' ? '群组' : '频道'; }
  private mute(row: NotificationScopeRow): string {
    const seconds = row.remainingMute;
    if (seconds === null) return '通知时效待核对';
    if (!seconds) return '通知未静音';
    if (seconds >= 366 * 86400) return '长期静音';
    return `静音中 · 约 ${seconds >= 86400 ? Math.ceil(seconds / 86400) + ' 天' : seconds >= 3600 ? Math.ceil(seconds / 3600) + ' 小时' : Math.ceil(seconds / 60) + ' 分钟'}`;
  }
  build() {
    Column({ space: 12 }) {
      Row({ space: 8 }) {
        Button('返回设置').id('notification-defaults-back').fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.onClose())
        Text('默认通知').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.width('100%').padding(10).attributeModifier(this.glass)
      Text(this.demo ? '离线合成设置 · 只读' : '当前账号默认设置 · 只读').id('notification-defaults-scope').fontSize(12).fontColor('#8B713F').width('100%')
      if (this.error || this.state.error) { Text(this.error || this.state.error).id('notification-defaults-error').fontSize(13).fontColor('#A74A24').width('100%') }
      Scroll() {
        Column({ space: 14 }) {
          if (!this.revealed) { Text('正在保护通知设置…').id('notification-defaults-protected').fontSize(15).fontColor('#718298').width('100%') }
          else if (!this.state.loaded) { Text(this.state.busy ? '正在读取三类默认设置…' : '请重新读取当前账号的默认设置').id('notification-defaults-empty').fontSize(15).fontColor('#718298').width('100%') }
          else {
            ForEach(this.state.rows, (row: NotificationScopeRow) => {
              Column({ space: 10 }) {
                Text(this.title(row)).fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
                Text(this.mute(row)).fontSize(15).fontColor('#718298').width('100%')
                Text(row.showPreview ? '内容预览：开启' : '内容预览：关闭').fontSize(14).fontColor('#718298').width('100%')
                Text(row.sound === 'off' ? '提醒声音：关闭' : row.sound === 'default' ? '提醒声音：应用默认' : '提醒声音：自定义').fontSize(14).fontColor('#718298').width('100%')
              }.padding(18).width('100%').backgroundColor('#A6FFFFFF').borderRadius(20)
            }, (row: NotificationScopeRow) => `${row.scope}:${row.remainingMute}:${row.sound}:${row.showPreview}`)
            Text('单个聊天若设置了自己的选项，会覆盖对应默认值。这里不会修改设置，也不代表系统通知或后台推送已开启。').id('notification-defaults-help').fontSize(13).fontColor('#718298').width('100%')
          }
        }.width('100%').padding(18).attributeModifier(this.glass)
      }.layoutWeight(1).width('100%').align(Alignment.Top)
      Button(this.state.busy ? '正在读取…' : '重新读取默认设置').id('notification-defaults-refresh').width('100%').height(46).enabled(!this.state.busy).onClick(() => this.read())
    }.width('100%').height('100%')
  }
}
