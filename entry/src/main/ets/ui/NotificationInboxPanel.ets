import { NotificationGroupSettingsSnapshot, emptyNotificationGroupSettings } from '../core/NotificationGroupSettings';
import { NotificationGroupsSnapshot, NotificationGroupSummary } from '../core/NotificationGroups';
import { TelegramService } from '../core/TelegramService';
import { ContentScope } from '../core/ContentProtection';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';

@Component
export struct NotificationInboxPanel {
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  onSelect: (groupId: number, chatId: number) => Promise<void> = async () => {};
  @State private settings: NotificationGroupSettingsSnapshot = emptyNotificationGroupSettings();
  @State private inbox: NotificationGroupsSnapshot = { groups: [], restored: false, pending: false, unavailable: false };
  @State private revealed: boolean = false;
  @State private opening: boolean = false;
  @State private error: string = '';
  private active: boolean = false;
  private service: TelegramService | undefined;
  private content: ContentScope | undefined;
  private unsubscribers: (() => void)[] = [];
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.service = AppSession.current;
    this.content = AppSession.content?.open(); this.content?.update([0]);
    const service = this.service;
    if (service) this.unsubscribers = [service.subscribe(() => this.refresh()), service.notificationGroups.subscribe(() => this.refresh()), service.notificationGroupSettings.subscribe(() => this.refresh()), service.store.subscribe(() => this.refresh())];
    this.unsubscribers.push(AppSession.privacy.subscribe(() => this.refresh()));
    this.onBackHandler(() => { if (!this.opening) this.onClose(); });
    this.refresh(); this.read(false);
  }
  aboutToDisappear(): void {
    this.active = false; this.unsubscribers.forEach(fn => fn()); this.unsubscribers = [];
    this.service?.notificationGroupSettings.suspend(); this.content?.close(); this.onBackHandler(undefined);
    this.service = undefined; this.inbox = { groups: [], restored: false, pending: false, unavailable: false };
  }
  private refresh(): void {
    if (!this.active || !this.service || this.service !== AppSession.current) return;
    this.settings = this.service.notificationGroupSettings.snapshot(); this.inbox = this.service.notificationGroups.snapshot();
    this.revealed = AppSession.visible && this.service.auth.state === 'authorizationStateReady' && AppSession.privacy.snapshot().canRevealProtected;
  }
  private async read(enable: boolean): Promise<void> {
    this.error = ''; const service = this.service;
    try { if (!service || service !== AppSession.current) throw new Error(); if (enable) await service.notificationGroupSettings.enable(); else await service.notificationGroupSettings.refresh(); }
    catch (_) { if (this.active) this.error = '提醒暂不可读取，请稍后重试'; }
  }
  private title(group: NotificationGroupSummary): string { return this.service?.store.getChat(group.chatId)?.title || '尚未加载的会话'; }
  private kind(group: NotificationGroupSummary): string { return group.kind === 'mentions' ? '提及与回复' : group.kind === 'secret' ? '秘密聊天提醒' : group.kind === 'calls' ? '通话提醒' : '消息提醒'; }
  private async open(group: NotificationGroupSummary): Promise<void> {
    if (!this.revealed || this.opening || this.settings.busy || !this.settings.loaded || !this.settings.groupLimit) return;
    const current = this.service?.notificationGroups.snapshot();
    if (current?.unavailable || !current?.groups.some(item => item.id === group.id && item.chatId === group.chatId && ['messages', 'mentions'].includes(item.kind))) return;
    this.opening = true; this.error = '';
    try { await this.onSelect(group.id, group.chatId); } catch (_) { if (this.active) this.error = '提醒来源已变化或聊天暂不可用，请重新核对'; }
    finally { if (this.active) this.opening = false; }
  }
  build() {
    Column({ space: 12 }) {
      Row({ space: 8 }) {
        Button('返回聊天列表').id('notification-inbox-back').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.opening).onClick(() => this.onClose())
        Text('活动提醒').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.width('100%').padding(10).attributeModifier(this.glass)
      Text(this.demo ? '离线合成提醒 · 不连接 Telegram' : '应用内提醒 · 暂不提供后台推送').id('notification-inbox-scope').fontSize(12).fontColor('#8B713F').width('100%')
      if (this.error || this.settings.error) { Text(this.error || this.settings.error).id('notification-inbox-error').fontSize(13).fontColor('#A74A24').width('100%').padding(12).backgroundColor('#FFF1E5').borderRadius(16) }
      Scroll() {
        Column({ space: 14 }) {
          if (!this.revealed) {
            Text('正在保护提醒内容…').id('notification-inbox-protected').fontSize(15).fontColor('#718298').width('100%')
          } else if (!this.settings.loaded) {
            Text(this.settings.busy ? '正在读取提醒配置…' : '请重新读取提醒配置').fontSize(15).fontColor('#718298').width('100%')
          } else if (!this.settings.groupLimit) {
            Text('开启活动提醒读取').fontSize(22).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
            Text('读取当前账号已有的活动提醒，按聊天查看。不会发送系统通知，也不会清除提醒或改变聊天已读状态。').id('notification-inbox-disabled').fontSize(15).fontColor('#718298').width('100%')
            Button('启用提醒读取').id('notification-inbox-enable').width('100%').height(48).enabled(!this.settings.busy).onClick(() => this.read(true))
          } else if (this.inbox.unavailable) {
            Text('提醒状态暂不可确认，请先返回聊天列表。').id('notification-inbox-unavailable').fontSize(15).fontColor('#A74A24').width('100%')
          } else {
            Text(`${this.inbox.groups.length} 组活动提醒`).id('notification-inbox-count').fontSize(22).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
            if (this.inbox.pending) { Text('仍有提醒正在同步…').id('notification-inbox-pending').fontSize(13).fontColor('#718298').width('100%') }
            if (!this.inbox.groups.length) { Text(this.inbox.restored ? '当前没有活动提醒' : '尚未收到活动提醒数据').id('notification-inbox-empty').fontSize(15).fontColor('#718298').width('100%') }
            ForEach(this.inbox.groups, (group: NotificationGroupSummary) => {
              Column({ space: 10 }) {
                Text(this.title(group)).fontSize(18).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
                Text(`${this.kind(group)} · ${group.totalCount} 条`).fontSize(14).fontColor('#718298').width('100%')
                if (['messages', 'mentions'].includes(group.kind)) { Button(this.opening ? '正在打开…' : '查看聊天').id(`notification-inbox-open-${group.id}`).fontColor('#187CFF').backgroundColor('#E4EFFB').width('100%').enabled(!this.opening && !this.settings.busy).onClick(() => this.open(group)) }
              }.padding(16).width('100%').backgroundColor('#A6FFFFFF').borderRadius(20)
            }, (group: NotificationGroupSummary) => `${group.id}:${group.kind}:${group.totalCount}:${this.title(group)}`)
            Text('查看聊天后，已读状态按正常聊天流程更新。这里不显示消息正文。').fontSize(12).fontColor('#718298').width('100%')
          }
        }.width('100%').padding(18).attributeModifier(this.glass)
      }.layoutWeight(1).width('100%').align(Alignment.Top)
      Button(this.settings.busy ? '正在读取…' : '重新读取配置').id('notification-inbox-refresh').width('100%').height(46).enabled(!this.settings.busy && !this.opening).onClick(() => this.read(false))
    }.width('100%').height('100%').padding(12)
  }
}
