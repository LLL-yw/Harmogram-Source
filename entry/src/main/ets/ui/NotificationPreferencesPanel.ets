import { NotificationPreferencesSnapshot, emptyNotificationPreferences } from '../core/NotificationPreferences';
import { TelegramService } from '../core/TelegramService';
import { ContentScope } from '../core/ContentProtection';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';

@Component
export struct NotificationPreferencesPanel {
  @Prop chatId: number = 0;
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: NotificationPreferencesSnapshot = emptyNotificationPreferences();
  @State private revealed: boolean = false;
  @State private error: string = '';
  private active = false;
  private service: TelegramService | undefined;
  private content: ContentScope | undefined;
  private unsubscribers: (() => void)[] = [];
  private timer = 0;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.service = AppSession.current;
    this.content = AppSession.content?.open(); this.content?.update([0]);
    const service = this.service;
    if (service) this.unsubscribers = [service.subscribe(() => this.refresh()), service.notificationPreferences.subscribe(() => this.refresh())];
    this.unsubscribers.push(AppSession.privacy.subscribe(() => this.refresh()));
    this.timer = setInterval(() => this.refresh(), 1000); this.onBackHandler(() => this.onClose()); this.refresh(); this.read();
  }
  aboutToDisappear(): void {
    this.active = false; clearInterval(this.timer); this.unsubscribers.forEach(fn => fn()); this.unsubscribers = [];
    this.service?.notificationPreferences.suspend(); this.content?.close(); this.service = undefined;
    this.state = emptyNotificationPreferences(); this.onBackHandler(undefined);
  }
  private refresh(): void {
    if (!this.active) return;
    if (!this.service || this.service !== AppSession.current || !AppSession.visible) { this.state = emptyNotificationPreferences(); this.revealed = false; return; }
    this.state = this.service.notificationPreferences.snapshot();
    this.revealed = this.service.auth.state === 'authorizationStateReady' && AppSession.privacy.snapshot().canRevealProtected;
  }
  private async read(): Promise<void> {
    this.error = ''; const service = this.service;
    try { if (!service || service !== AppSession.current) throw new Error(); await service.notificationPreferences.open(this.chatId); }
    catch (_) { if (this.active) this.error = '聊天通知未能完整核对，请等待连接就绪后重读'; }
  }
  private scope(): string { return this.state.scope === 'private' ? '私聊' : this.state.scope === 'group' ? '群组' : '频道'; }
  private mute(): string {
    const seconds = this.state.remainingMute;
    if (seconds === null) return '时效未确认';
    if (!seconds) return '未静音';
    if (seconds >= 366 * 86400) return '长期静音';
    return `约 ${seconds >= 86400 ? Math.ceil(seconds / 86400) + ' 天' : seconds >= 3600 ? Math.ceil(seconds / 3600) + ' 小时' : Math.ceil(seconds / 60) + ' 分钟'}后结束静音`;
  }
  @Builder private item(title: string, value: string, inherited: boolean) {
    Column({ space: 8 }) {
      Text(title).fontSize(14).fontColor('#718298').width('100%')
      Text(value).fontSize(18).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
      Text(inherited ? `来自${this.scope()}默认设置` : '本聊天单独设置').fontSize(12).fontColor('#718298').width('100%')
    }.width('100%').padding(16).backgroundColor('#A6FFFFFF').borderRadius(20)
  }
  build() {
    Column({ space: 12 }) {
      Row({ space: 8 }) {
        Button('返回聊天').id('notification-preferences-back').fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.onClose())
        Text('实际通知设置').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.width('100%').padding(10).attributeModifier(this.glass)
      Text(this.demo ? '离线合成结果 · 只读' : '当前账号规则 · 只读').id('notification-preferences-scope').fontSize(12).fontColor('#8B713F').width('100%')
      if (this.error || this.state.error) { Text(this.error || this.state.error).id('notification-preferences-error').fontSize(13).fontColor('#A74A24').width('100%') }
      Scroll() {
        Column({ space: 14 }) {
          if (!this.revealed) { Text('正在保护聊天通知设置…').fontSize(15).fontColor('#718298').width('100%') }
          else if (!this.state.loaded) { Text(this.state.busy ? '正在核对聊天与默认规则…' : '请重新读取当前聊天的设置').id('notification-preferences-empty').fontSize(15).fontColor('#718298').width('100%') }
          else {
            Text(this.state.title).id('notification-preferences-chat').fontSize(23).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
            this.item('静音', this.mute(), this.state.muteInherited)
            this.item('提醒声音', this.state.sound === 'off' ? '关闭' : this.state.sound === 'default' ? '应用默认' : '自定义', this.state.soundInherited)
            this.item('内容预览', this.state.showPreview ? '开启' : '关闭', this.state.previewInherited)
            this.item('置顶提醒', this.state.pinnedAsMessages ? '按普通消息处理' : '单独提醒规则', this.state.pinnedInherited)
            this.item('提及提醒', this.state.mentionsAsMessages ? '按普通消息处理' : '单独提醒规则', this.state.mentionsInherited)
            Text('这里不修改设置，也不代表系统通知或后台推送已开启。话题和故事仍可能有自己的规则。').fontSize(13).fontColor('#718298').width('100%')
          }
        }.width('100%').padding(18).attributeModifier(this.glass)
      }.layoutWeight(1).width('100%').align(Alignment.Top)
      Button(this.state.busy ? '正在核对…' : '重新读取实际设置').id('notification-preferences-refresh').width('100%').height(46).enabled(!this.state.busy).onClick(() => this.read())
    }.width('100%').height('100%').padding(12)
  }
}
