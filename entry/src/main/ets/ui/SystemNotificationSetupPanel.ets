import { common } from '@kit.AbilityKit';
import { SystemNotificationSetup, SystemNotificationSetupSnapshot, emptySystemNotificationSetup } from '../core/SystemNotificationSetup';
import { NativeSystemNotificationSetup } from '../platform/SystemNotificationSetupAdapter';
import { GlassStyle } from './GlassStyle';
import { AppSession } from '../platform/AppSession';
import { MessageNotificationDelivery, MessageNotificationDeliverySnapshot } from '../core/MessageNotificationDelivery';
import { DemoNotificationTriggerSnapshot, emptyDemoNotificationTrigger } from '../core/DemoNotificationTrigger';
import { TelegramService } from '../core/TelegramService';

@Component
export struct SystemNotificationSetupPanel {
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: SystemNotificationSetupSnapshot = emptySystemNotificationSetup();
  @State private deliveryState: MessageNotificationDeliverySnapshot = { enabled: false, busy: false, submitted: false, cleanupRequired: false, notice: '', error: '', queued: 0 };
  @State private demo: boolean = false;
  @State private soundSupported: boolean = false;
  @State private demoState: DemoNotificationTriggerSnapshot = emptyDemoNotificationTrigger();
  @State private retainedMessages: number = 0;
  @State private recoveringMessages: boolean = false;
  @State private recoveryNotice: string = '';
  private unrecovery: (() => void) | undefined;
  private demoService: TelegramService | undefined;
  private undemo: (() => void) | undefined;
  private delivery: MessageNotificationDelivery | undefined;
  private undelivery: (() => void) | undefined;
  private actor: SystemNotificationSetup | undefined;
  private unsubscribe: (() => void) | undefined;
  private active = false;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true;
    const refreshRecovery = (): void => { if (this.active) { const state = AppSession.messageRecoverySnapshot(); this.retainedMessages = state.retained; this.recoveringMessages = state.busy; } };
    this.unrecovery = AppSession.subscribeMessageRecovery(refreshRecovery); refreshRecovery();
    try {
      const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
      const native: NativeSystemNotificationSetup = new NativeSystemNotificationSetup(context);
      this.soundSupported = native.supportsSoundTest();
      this.actor = new SystemNotificationSetup(native);
      this.unsubscribe = this.actor.subscribe(() => { if (this.active && this.actor) this.state = this.actor.snapshot(); });
      this.perform('read');
      this.attachMessages(context);
    } catch (_) { this.state = { enabled: null, busy: false, notice: '', error: '系统通知设置暂不可用，请返回后重试' }; }
    this.onBackHandler(() => this.onClose());
  }
  private attachMessages(context: common.UIAbilityContext): void {
    if (AppSession.current?.auth.state !== 'authorizationStateReady') return;
    try {
      this.demo = AppSession.current?.synthetic === true;
      this.delivery = AppSession.messageNotifications(context);
      this.deliveryState = this.delivery.snapshot();
      this.undelivery = this.delivery.subscribe(() => { if (this.active && this.delivery) this.deliveryState = this.delivery.snapshot(); });
      const service = AppSession.current;
      if (service && this.demo) {
        this.demoService = service; this.demoState = service.demoNotifications.snapshot();
        this.undemo = service.demoNotifications.subscribe(() => { if (this.active && this.demoService === service) this.demoState = service.demoNotifications.snapshot(); });
      }
    } catch (_) {
      this.undemo?.(); this.undemo = undefined; this.demoService = undefined;
      this.undelivery?.(); this.undelivery = undefined; this.delivery = undefined;
      this.deliveryState = { enabled: false, busy: false, submitted: false, cleanupRequired: false, queued: 0, notice: '', error: '消息提醒暂无法初始化，系统许可和本地测试仍可单独使用。请返回后重试。' };
    }
  }
  aboutToDisappear(): void { this.active = false; this.unrecovery?.(); this.undemo?.(); this.demoService = undefined; this.undelivery?.(); this.delivery = undefined; this.unsubscribe?.(); this.actor?.stop(); this.actor = undefined; this.onBackHandler(undefined); }
  private async recoverMessages(): Promise<void> {
    if (!this.active || this.recoveringMessages) return;
    this.recoveryNotice = '';
    try {
      await AppSession.clearRetiredMessageNotifications();
      if (this.active) {
        this.recoveryNotice = '旧连接遗留提醒已清除；当前连接提醒和本地测试保持。';
        try { if (!this.delivery) this.attachMessages(this.getUIContext().getHostContext() as common.UIAbilityContext); }
        catch (_) { /* Old cleanup succeeded independently of current-page initialization. */ }
      }
    } catch (_) { if (this.active) this.recoveryNotice = '部分旧提醒未确认清除，已保留记录；未自动重试。'; }
  }
  private demoAction(cancel: boolean): void {
    const service = this.demoService, delivery = this.delivery;
    if (!service || !delivery || AppSession.current !== service) return;
    try {
      if (cancel) service.demoNotifications.cancel();
      else service.demoNotifications.schedule(() => AppSession.current === service && AppSession.messages === delivery && delivery.snapshot().enabled);
    } catch (_) { this.demoState = service.demoNotifications.snapshot(); }
  }
  private async messageAction(intent: string): Promise<void> {
    const delivery = this.delivery; if (!delivery) return;
    if (intent === 'disable' || intent === 'clear') this.demoService?.demoNotifications.cancel();
    try { if (intent === 'enable') await delivery.enable(); else if (intent === 'clear') await delivery.clear(); else await delivery.disable(); }
    catch (_) {
      if (!this.active || delivery !== this.delivery) return;
      const state = delivery.snapshot();
      this.deliveryState = { enabled: state.enabled, busy: state.busy, submitted: state.submitted, cleanupRequired: state.cleanupRequired,
        queued: state.queued, notice: state.notice, error: state.error || '当前连接或提醒状态已变化，请返回后重新打开。' };
    }
  }
  private async perform(intent: string): Promise<void> {
    const actor = this.actor; if (!actor) return;
    try { if (intent === 'permission') await actor.requestPermission(); else if (intent === 'settings') await actor.openSettings(); else if (intent === 'test') await actor.test(); else if (intent === 'sound') await actor.testSound(); else if (intent === 'clear-sound') await actor.clearSoundTest(); else if (intent === 'clear') await actor.clearTest(); else await actor.refresh(); }
    catch (_) { /* Sanitized state is supplied by the controller. */ }
  }
  build() {
    Column({ space: 12 }) {
      Row({ space: 8 }) {
        Button('返回设置').id('system-notification-back').fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.onClose())
        Text('系统通知').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.width('100%').padding(10).attributeModifier(this.glass)
      Scroll() {
        Column({ space: 18 }) {
          Text(this.state.enabled === null ? this.state.busy ? '正在核对通知许可' : '请重新读取通知许可' : this.state.enabled ? '系统通知已允许' : '系统通知尚未开启').id('system-notification-status').fontSize(23).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
          Text('先由你允许系统通知，再单独发送一条本地测试提醒。展示方式由系统通知设置决定。').fontSize(15).fontColor('#718298').width('100%')
          if (this.state.enabled === false) { Button('允许系统通知').id('system-notification-permission').width('100%').height(48).enabled(!this.state.busy).onClick(() => this.perform('permission')) }
          Button('打开系统通知设置').id('system-notification-open-settings').width('100%').height(44).fontColor('#187CFF').backgroundColor('#E4EFFB').enabled(!this.state.busy).onClick(() => this.perform('settings'))
          Button('发送本地测试提醒').id('system-notification-test').width('100%').height(48).enabled(this.state.enabled === true && !this.state.busy).onClick(() => this.perform('test'))
          Button('清除本地测试提醒').id('system-notification-clear').width('100%').height(44).fontColor('#187CFF').backgroundColor('#E4EFFB').enabled(!this.state.busy).onClick(() => this.perform('clear'))
          Text('测试提醒不包含账号、会话或消息内容，不连接 Telegram。点击提醒返回 Harmogram；它不代表后台消息推送已接通。').id('system-notification-scope').fontSize(13).fontColor('#718298').width('100%')
          Text('合成声音测试').fontSize(18).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
          Text('明确点击后发送一条使用打包短音频的本地提醒，可能响铃；系统静音和通知渠道仍会影响结果。不采集麦克风，不读取账号声音，也不修改系统声音设置。').fontSize(13).fontColor('#718298').width('100%')
          if (!this.soundSupported) { Text('当前系统暂不支持逐条声音测试。').fontSize(13).fontColor('#718298').width('100%') }
          Button('发送合成声音测试提醒').id('system-notification-sound-test').width('100%').height(48).enabled(this.soundSupported && this.state.enabled === true && !this.state.busy).onClick(() => this.perform('sound'))
          Button('清除合成声音测试提醒').id('system-notification-sound-clear').width('100%').height(44).enabled(!this.state.busy).onClick(() => this.perform('clear-sound'))
          if (this.retainedMessages > 0 || this.recoveryNotice) {
            Text(`旧连接遗留提醒：${this.retainedMessages} 项`).fontSize(16).fontColor('#233650').width('100%')
            Text('仅清理本进程保留的旧控制器所拥有的提醒和点击资源，不清除当前连接或本地测试，不重新发送。').fontSize(12).fontColor('#718298').width('100%')
            Button(this.recoveringMessages ? '正在清理旧连接提醒…' : '重试清理旧连接遗留提醒').id('message-notification-recover-old').width('100%').enabled(!this.recoveringMessages && this.retainedMessages > 0).onClick(() => this.recoverMessages())
            if (this.recoveryNotice) { Text(this.recoveryNotice).fontSize(13).fontColor('#718298').width('100%') }
          }
          if (this.delivery) {
            Text('通用消息提醒').fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
            Text(this.deliveryState.cleanupRequired ? '需要重试清理提醒' : this.deliveryState.busy ? '正在核对提醒状态…' : this.deliveryState.enabled ? '本次连接消息提醒已开启' : '消息提醒已关闭').id('message-notification-status').fontSize(17).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
            Text(this.demo ? '当前为离线演示，通知使用合成事件，不代表真实账号推送。' : '后台仅显示固定提示，不显示账号、聊天或消息正文。').id('message-notification-mode').fontSize(14).fontColor('#718298').width('100%')
            Text('开启后同时启用本次连接的应用内提醒读取。只处理之后的新提醒，前台不发布、旧提醒不补发；退出或切换账号后需重新开启，后台运行由系统决定。').fontSize(14).fontColor('#718298').width('100%')
            Text('自定义声音及旧系统逐条静默暂不支持时，仅保留应用内提醒。').fontSize(13).fontColor('#718298').width('100%')
            Text('点击有效提醒后核对来源并打开消息；正在编辑或处理附件时，完成当前操作后再查看。已失效的旧提醒只返回应用。').fontSize(13).fontColor('#718298').width('100%')
            Button(this.deliveryState.enabled ? '关闭本次连接的消息提醒' : '开启本次连接的消息提醒').id('message-notification-toggle').width('100%').height(48).enabled(this.deliveryState.enabled || !this.deliveryState.busy && !this.deliveryState.cleanupRequired && this.state.enabled === true).onClick(() => this.messageAction(this.deliveryState.enabled ? 'disable' : 'enable'))
            Button(this.deliveryState.cleanupRequired ? '重试清理通用消息提醒' : '清除通用消息提醒').id('message-notification-clear').width('100%').height(44).enabled(!this.deliveryState.busy).onClick(() => this.messageAction('clear'))
            if (this.demo) {
              Text('合成提醒演示').fontSize(17).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
              Text('先开启上方消息提醒，再明确触发一次演示。10秒内可将应用退到后台；前台只保留应用内提醒。不会创建或发送新消息，也不改变原消息、草稿和已读状态。').fontSize(13).fontColor('#718298').width('100%')
              if (!this.demoState.available) { Text('当前连接暂不支持合成提醒，请重新进入离线演示。').fontSize(13).fontColor('#A74A24').width('100%') }
              Button(this.demoState.pending ? '合成提醒等待触发…' : '10秒后模拟一条新提醒').id('message-notification-demo-schedule').width('100%').height(46).enabled(this.demoState.available && !this.demoState.pending && this.deliveryState.enabled && !this.deliveryState.busy).onClick(() => this.demoAction(false))
              if (this.demoState.pending) { Button('取消待触发的演示').id('message-notification-demo-cancel').width('100%').height(44).onClick(() => this.demoAction(true)) }
              if (this.demoState.notice) { Text(this.demoState.notice).id('message-notification-demo-notice').fontSize(13).fontColor('#2F805B').width('100%') }
              if (this.demoState.error) { Text(this.demoState.error).id('message-notification-demo-error').fontSize(13).fontColor('#A74A24').width('100%') }
            }
            if (this.deliveryState.notice) { Text(this.deliveryState.notice).id('message-notification-notice').fontSize(14).fontColor('#2F805B').width('100%') }
          }
          if (this.deliveryState.error) { Text(this.deliveryState.error).id('message-notification-error').fontSize(14).fontColor('#A74A24').width('100%') }
          if (this.state.notice) { Text(this.state.notice).id('system-notification-notice').fontSize(14).fontColor('#2F805B').width('100%') }
          if (this.state.error) { Text(this.state.error).id('system-notification-error').fontSize(14).fontColor('#A74A24').width('100%') }
        }.width('100%').padding(20).attributeModifier(this.glass)
      }.width('100%').layoutWeight(1).align(Alignment.Top)
      Button(this.state.busy ? '正在处理…' : '重新读取许可').id('system-notification-refresh').width('100%').height(46).enabled(!this.state.busy).onClick(() => this.perform('read'))
    }.width('100%').height('100%')
  }
}
