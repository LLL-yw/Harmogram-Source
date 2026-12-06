import { formatBytes } from '../core/Models';
import { ProxyDraft, ProxyService, ProxySnapshot, ProxySummary, emptyProxyDraft } from '../core/ProxyService';
import { RetentionSummary } from '../core/AttachmentRetention';
import { AttachmentFiles } from '../platform/AttachmentFiles';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';
import { ProxyImportPanel } from './ProxyImportPanel';
import { CachePanel } from './CachePanel';
import { DevicesPanel } from './DevicesPanel';
import { ProfilePanel } from './ProfilePanel';
import { BlockingPanel } from './BlockingPanel';
import { PhonePrivacyPanel } from './PhonePrivacyPanel';
import { APP_VERSION } from '../core/AppVersion';
import { SavedAnimationsPanel } from './SavedAnimationsPanel';
import { AccountPanel } from './AccountPanel';
import { PasswordSettingsPanel } from './PasswordSettingsPanel';
import { PhoneNumberChangePanel } from './PhoneNumberChangePanel';
import { AppLockSettingsPanel } from './AppLockSettingsPanel';
import { ContentWindowState } from '../core/ContentWindowPolicy';
import { SystemNotificationSetupPanel } from './SystemNotificationSetupPanel';
import { NotificationDefaultsPanel } from './NotificationDefaultsPanel';
import { NotificationSoundsPanel } from './NotificationSoundsPanel';

@Component
export struct SettingsPanel {
  onProfiles: () => void = () => {};
  @Prop demo: boolean = false;
  @Prop connected: boolean = false;
  @Prop authorized: boolean = false;
  @Prop connection: string = '未连接';
  @Prop autoScroll: boolean = true;
  attachments: AttachmentFiles | undefined = undefined;
  onClose: () => void = () => {};
  onDisconnect: () => Promise<void> = async () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  private childBack: (() => void) | undefined;
  onSave: (autoScroll: boolean) => Promise<void> = async () => {};
  @State private snapshot: ProxySnapshot = { items: [], busy: false, loaded: false, error: '' };
  @State private storage: RetentionSummary = { bytes: 0, reclaimableBytes: 0, reclaimableCount: 0, protectedBytes: 0 };
  @State private screen: string = 'settings';
  @State private form: ProxyDraft = emptyProxyDraft();
  @State private portText: string = '1080';
  @State private editingId: number = 0;
  @State private enableOnSave: boolean = true;
  @State private busy: boolean = false;
  @State private notice: string = '';
  @State private privacy: ContentWindowState = AppSession.privacy.snapshot();
  @State private manualPrivacy: boolean = AppSession.privacy.has('manual');
  private privacyUnsubscribe: (() => void) | undefined;
  @State private error: string = '';
  @State private removeId: number = 0;
  private proxies: ProxyService | undefined = undefined;
  private unsubscribe: (() => void) | undefined = undefined;
  private active: boolean = false;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  private inputs: TextInputController[] = [new TextInputController(), new TextInputController(), new TextInputController(),
    new TextInputController(), new TextInputController(), new TextInputController()];
  private bytes(value: number): string { return value === 0 ? '0 B' : formatBytes(value); }
  aboutToAppear(): void {
    this.active = true; this.proxies = AppSession.current?.proxies;
    this.privacy = AppSession.privacy.snapshot();
    this.manualPrivacy = AppSession.privacy.has('manual');
    this.privacyUnsubscribe = AppSession.privacy.subscribe(() => { if (this.active) { this.privacy = AppSession.privacy.snapshot(); this.manualPrivacy = AppSession.privacy.has('manual'); } });
    this.onBackHandler(() => { if (['appLock', 'devices', 'profile', 'blocking', 'phonePrivacy', 'phoneNumber', 'account', 'password', 'animations', 'notifications', 'notificationDefaults', 'notificationSounds'].includes(this.screen)) this.childBack?.(); else this.back(); });
    this.unsubscribe = this.proxies?.subscribe(() => { if (this.active) this.snapshot = this.proxies!.snapshot(); });
    this.perform(async () => { const summary = await this.attachments?.summary(); if (this.active && summary) this.storage = summary; });
  }
  aboutToDisappear(): void { this.active = false; this.onBackHandler(undefined); this.unsubscribe?.(); this.privacyUnsubscribe?.(); this.form = emptyProxyDraft(); this.proxies = undefined; }
  private async perform(action: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true; this.error = ''; this.notice = '';
    try { await action(); }
    catch (error) { if (this.active) this.error = error instanceof Error ? error.message : '操作失败，请重试'; }
    finally { if (this.active) this.busy = false; }
  }
  private openProxies(): void {
    this.screen = 'proxies'; this.removeId = 0;
    this.perform(async () => { if (!this.proxies) throw new Error('请先启动连接'); await this.proxies.refresh(); });
  }
  private edit(id: number): void {
    this.error = ''; this.notice = ''; this.editingId = id;
    this.form = id ? this.proxies!.draft(id) : emptyProxyDraft(); this.portText = `${this.form.port}`;
    this.enableOnSave = !id || this.snapshot.items.some(item => item.id === id && item.enabled); this.screen = 'edit';
  }
  private back(): void {
    if (this.busy || this.snapshot.busy) return;
    this.error = ''; this.notice = ''; this.removeId = 0;
    if (this.screen === 'cache') this.screen = 'settings';
    else if (this.screen === 'import') this.screen = 'proxies';
    else if (this.screen === 'edit') { this.form = emptyProxyDraft(); this.screen = 'proxies'; }
    else if (this.screen === 'proxies') this.screen = 'settings';
    else this.onClose();
  }
  @Builder private settings() {
    Column({ space: 16 }) {
      Text('连接与偏好').fontSize(21).fontWeight(FontWeight.Medium).alignSelf(ItemAlign.Start)
      Button('多账号配置').id('settings-accounts').width('100%').enabled(!this.busy).onClick(() => this.onProfiles())
      Button('应用锁').id('settings-app-lock').width('100%').enabled(!this.busy).onClick(() => { this.screen = 'appLock'; })
      Text(this.connected ? this.demo ? '离线演示 · 无网络连接' : this.connection : '尚未启动连接').fontSize(14).fontColor('#63758C').width('100%')
      Column({ space: 9 }) {
        Text('屏幕隐私保护').fontSize(17).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
        Text(this.privacy.error || (this.manualPrivacy ? '系统已确认窗口保护开启' : this.privacy.required ? '当前内容已自动保护' : this.privacy.busy ? '正在关闭窗口保护' : '窗口保护未开启')).id('settings-screen-privacy-status').fontSize(13).fontColor('#63758C').width('100%')
        Text('开启后保护整个应用窗口，限制截屏、录屏和最近任务预览。本次应用运行期间有效，断开连接后仍保留。').fontSize(12).fontColor('#78889C').width('100%')
        Text('受保护或来源未确认的消息会自动保护窗口；手动开关只调整额外保护。').fontSize(12).fontColor('#78889C').width('100%')
        Text('手动开启时，系统音乐标题与艺术家也会隐藏；受保护或来源未确认的音频会自动隐藏。').fontSize(12).fontColor('#78889C').width('100%')
        Button(this.manualPrivacy ? '关闭屏幕保护' : '开启屏幕保护').id('settings-screen-privacy').width('100%')
          .enabled(!this.privacy.busy).backgroundColor('#EAF2FF').fontColor('#187CFF')
          .onClick(() => AppSession.privacy.require('manual', !this.manualPrivacy))
      }.width('100%').padding(16).borderRadius(20).backgroundColor('#AFFFFFFF')
      Button('保存的动图').id('settings-saved-animations').width('100%').enabled(this.authorized && !this.busy)
        .onClick(() => { this.screen = 'animations'; })
      Button('账号与连接').id('settings-account').width('100%').enabled(this.authorized && !this.busy)
        .backgroundColor('#EAF2FF').fontColor('#187CFF').onClick(() => { this.screen = 'account'; this.error = ''; this.notice = ''; })
      Button('个人资料').id('settings-profile').width('100%').enabled(this.authorized && !this.busy)
        .backgroundColor('#EAF2FF').fontColor('#187CFF').onClick(() => { this.screen = 'profile'; this.error = ''; this.notice = ''; })
      Button('登录设备').id('settings-devices').width('100%').enabled(this.authorized && !this.busy)
        .backgroundColor('#EAF2FF').fontColor('#187CFF').onClick(() => { this.screen = 'devices'; this.error = ''; this.notice = ''; })
      Button('两步验证与恢复邮箱').id('settings-password').width('100%').enabled(this.authorized && !this.busy)
        .backgroundColor('#EAF2FF').fontColor('#187CFF').onClick(() => { this.screen = 'password'; this.error = ''; this.notice = ''; })
      Button('更换手机号').id('settings-phone-number').width('100%').enabled(this.authorized && !this.busy)
        .backgroundColor('#EAF2FF').fontColor('#187CFF').onClick(() => { this.screen = 'phoneNumber'; this.error = ''; this.notice = ''; })
      Button('屏蔽列表').id('settings-blocked').width('100%').enabled(this.authorized && !this.busy)
        .backgroundColor('#EAF2FF').fontColor('#187CFF').onClick(() => { this.screen = 'blocking'; this.error = ''; this.notice = ''; })
      Button('手机号隐私').id('settings-phone-privacy').width('100%').enabled(this.authorized && !this.busy)
        .backgroundColor('#EAF2FF').fontColor('#187CFF').onClick(() => { this.screen = 'phonePrivacy'; this.error = ''; this.notice = ''; })
      Button('代理管理').id('settings-proxies').width('100%').enabled(this.connected && !this.busy)
        .backgroundColor('#EAF2FF').fontColor('#187CFF').onClick(() => this.openProxies())
      Button('系统通知').id('settings-system-notifications').width('100%').enabled(!this.busy)
        .backgroundColor('#EAF2FF').fontColor('#187CFF').onClick(() => { this.screen = 'notifications'; this.error = ''; this.notice = ''; })
      Button('默认通知设置').id('settings-notification-defaults').width('100%').enabled(this.authorized && !this.busy)
        .backgroundColor('#EAF2FF').fontColor('#187CFF').onClick(() => { this.screen = 'notificationDefaults'; this.error = ''; this.notice = ''; })
      Button('通知声音目录').id('settings-notification-sounds').width('100%').enabled(this.authorized && !this.busy)
        .backgroundColor('#EAF2FF').fontColor('#187CFF').onClick(() => { this.screen = 'notificationSounds'; this.error = ''; this.notice = ''; })
      if (!this.connected) { Text('启动 Telegram 连接后，可在输入手机号前配置代理。').fontSize(12).fontColor('#78889C').width('100%') }
      Button(this.autoScroll ? '新消息自动滚动：开' : '新消息自动滚动：关').id('settings-autoscroll').width('100%')
        .backgroundColor('#EAF2FF').fontColor('#187CFF').enabled(!this.busy)
        .onClick(() => this.perform(async () => { await this.onSave(!this.autoScroll); if (this.active) this.notice = '偏好已保存到本机'; }))
      Text('仅在当前已位于消息底部时跟随新消息；正在阅读旧消息时保持位置。').fontSize(12).fontColor('#78889C').width('100%')
      Divider()
      Button('下载缓存管理').id('settings-cache').width('100%').enabled(this.connected && !this.busy)
        .backgroundColor('#EAF2FF').fontColor('#187CFF').onClick(() => { this.screen = 'cache'; this.notice = ''; this.error = ''; })
      Text('附件空间').fontSize(21).fontWeight(FontWeight.Medium).alignSelf(ItemAlign.Start)
      Text(`已用 ${this.bytes(this.storage.bytes)} / 512 MiB`).id('settings-storage-total').fontSize(14).width('100%')
      Text(`可回收 ${this.storage.reclaimableCount} 个 · ${this.bytes(this.storage.reclaimableBytes)}`).id('settings-storage-reclaimable').fontSize(14).width('100%')
      Text(`保留 ${this.bytes(this.storage.protectedBytes)}`).id('settings-storage-protected').fontSize(14).width('100%')
      Text('回收上次中断留下的未提交附件。当前草稿、已提交及旧版本未知文件会保留，上传和重试使用的文件不会自动删除。')
        .fontSize(12).fontColor('#78889C').width('100%')
      Button('清理未提交附件').id('settings-cleanup').width('100%').backgroundColor('#EAF2FF').fontColor('#187CFF')
        .enabled(!this.busy && !!this.attachments).onClick(() => this.perform(async () => {
          const count = await this.attachments!.cleanup(); const summary = await this.attachments!.summary();
          if (this.active) { this.storage = summary; this.notice = `已清理 ${count} 个未提交附件`; }
        }))
      Text(`Harmogram ${APP_VERSION}`).fontSize(12).fontColor('#78889C')
    }.padding(20).width('100%').attributeModifier(this.glass)
  }
  @Builder private proxyList() {
    Column({ space: 14 }) {
      Text(this.demo ? '演示代理配置 · 测速为模拟数值，退出后重置' : '代理配置由 Telegram 本地加密数据库保存').fontSize(12).fontColor('#78889C').width('100%')
      Text(this.demo ? '无网络连接' : this.connection).fontSize(14).fontColor('#63758C').width('100%')
      Row({ space: 8 }) {
        Button('添加代理').id('proxy-add').layoutWeight(1).enabled(!this.busy && !this.snapshot.busy && this.snapshot.loaded).onClick(() => this.edit(0))
        Button('刷新').id('proxy-refresh').enabled(!this.busy && !this.snapshot.busy).onClick(() => this.perform(async () => { await this.proxies!.refresh(); }))
      }
      Button('链接 / 扫码导入').id('proxy-import-open').width('100%').enabled(!this.busy && !this.snapshot.busy)
        .backgroundColor('#EAF2FF').fontColor('#187CFF').onClick(() => { this.screen = 'import'; this.error = ''; this.notice = ''; })
      Button('关闭代理，直接连接').id('proxy-disable').width('100%').enabled(!this.busy && !this.snapshot.busy && this.snapshot.loaded)
        .backgroundColor('#EAF2FF').fontColor('#187CFF').onClick(() => this.perform(async () => {
          await this.proxies!.disable(); if (this.active) this.notice = this.demo ? '演示代理已关闭' : '已关闭代理，连接状态见上方';
        }))
      if (this.snapshot.loaded && this.snapshot.items.length === 0) { Text('暂无代理').fontSize(14).fontColor('#78889C') }
      ForEach(this.snapshot.items, (item: ProxySummary) => {
        Column({ space: 8 }) {
          Text(`${item.enabled ? '已启用' : '未启用'} · ${item.kind.toUpperCase()}`).fontSize(15).fontWeight(FontWeight.Medium).width('100%')
          Text(`${item.server}:${item.port}`).id(`proxy-endpoint-${item.id}`).fontSize(14).width('100%')
          if (item.comment) { Text(item.comment).fontSize(12).fontColor('#78889C').width('100%') }
          Row({ space: 6 }) {
            Button('启用').id(`proxy-enable-${item.id}`).fontSize(12).enabled(!this.busy && !this.snapshot.busy && !item.enabled)
              .onClick(() => this.perform(async () => { await this.proxies!.enable(item.id); }))
            Button('测速').id(`proxy-ping-${item.id}`).fontSize(12).enabled(!this.busy && !this.snapshot.busy)
              .onClick(() => this.perform(async () => { const ms = await this.proxies!.ping(item.id); if (this.active) this.notice = `${this.demo ? '模拟延迟' : 'Telegram 响应延迟'}：${ms} ms`; }))
            Button('编辑').id(`proxy-edit-${item.id}`).fontSize(12).enabled(!this.busy && !this.snapshot.busy).onClick(() => this.edit(item.id))
            Button('删除').id(`proxy-remove-${item.id}`).fontSize(12).enabled(!this.busy && !this.snapshot.busy).onClick(() => { this.removeId = item.id; })
          }.width('100%')
          if (this.removeId === item.id) {
            Row({ space: 8 }) {
              Button('确认删除代理').id('proxy-confirm-remove').fontSize(12).enabled(!this.busy)
                .onClick(() => this.perform(async () => { await this.proxies!.remove(item.id); if (this.active) this.removeId = 0; }))
              Button('取消删除').fontSize(12).enabled(!this.busy).onClick(() => { this.removeId = 0; })
            }
          }
        }.padding(16).width('100%').attributeModifier(this.glass)
      }, (item: ProxySummary) => `${item.id}:${item.kind}:${item.server}:${item.port}:${item.enabled}:${item.comment}`)
    }.width('100%')
  }
  @Builder private proxyForm() {
    Column({ space: 12 }) {
      Row({ space: 6 }) {
        ForEach(['socks5', 'http', 'mtproto'], (kind: string) => {
          Button(kind.toUpperCase()).id(`proxy-type-${kind}`).fontSize(12).layoutWeight(1).backgroundColor(this.form.kind === kind ? '#4B7EE4' : '#DCE7F8')
            .fontColor(this.form.kind === kind ? Color.White : '#233650').enabled(!this.busy)
            .onClick(() => { this.form.kind = kind; this.form.username = ''; this.form.password = ''; this.form.secret = ''; this.form.httpOnly = false; })
        })
      }
      TextInput({ placeholder: '服务器域名或 IP', text: this.form.server, controller: this.inputs[0] }).id('proxy-server').maxLength(253).onChange((value: string) => { this.form.server = value; })
      TextInput({ placeholder: '端口', text: this.portText, controller: this.inputs[1] }).id('proxy-port').type(InputType.Number).maxLength(5).onChange((value: string) => { this.portText = value; })
      if (this.form.kind === 'mtproto') {
        TextInput({ placeholder: '十六进制密钥', text: this.form.secret, controller: this.inputs[2] }).id('proxy-secret').type(InputType.Password).maxLength(398).onChange((value: string) => { this.form.secret = value; })
      } else {
        TextInput({ placeholder: '用户名（可选）', text: this.form.username, controller: this.inputs[3] }).id('proxy-username').maxLength(256).onChange((value: string) => { this.form.username = value; })
        TextInput({ placeholder: '密码（可选）', text: this.form.password, controller: this.inputs[4] }).id('proxy-password').type(InputType.Password).maxLength(256).onChange((value: string) => { this.form.password = value; })
      }
      if (this.form.kind === 'http') {
        Button(this.form.httpOnly ? 'HTTP 模式：仅 HTTP' : 'HTTP 模式：CONNECT').id('proxy-http-only').enabled(!this.busy).onClick(() => { this.form.httpOnly = !this.form.httpOnly; })
      }
      TextInput({ placeholder: '备注（可选）', text: this.form.comment, controller: this.inputs[5] }).id('proxy-comment').maxLength(100).onChange((value: string) => { this.form.comment = value; })
      Button(this.enableOnSave ? '保存后启用：是' : '保存后启用：否').id('proxy-enable-save').enabled(!this.busy).onClick(() => { this.enableOnSave = !this.enableOnSave; })
      Button(this.busy ? '保存中…' : '保存代理').id('proxy-save').width('100%').enabled(!this.busy && !this.snapshot.busy).onClick(() => this.perform(async () => {
        if (!/^\d{1,5}$/.test(this.portText)) throw new Error('代理端口应为 1 至 65535');
        const draft: ProxyDraft = { kind: this.form.kind, server: this.form.server, port: Number(this.portText),
          username: this.form.username, password: this.form.password, secret: this.form.secret,
          httpOnly: this.form.httpOnly, comment: this.form.comment };
        await this.proxies!.save(draft, this.enableOnSave, this.editingId);
        if (this.active) { this.form = emptyProxyDraft(); this.screen = 'proxies'; this.notice = '代理配置已保存'; }
      }))
    }.padding(20).width('100%').attributeModifier(this.glass)
  }
  build() {
    Column({ space: 12 }) {
      if (this.screen === 'notificationSounds') {
        NotificationSoundsPanel({ onClose: () => { this.screen = 'settings'; },
          onBackHandler: (handler: (() => void) | undefined) => { this.childBack = handler; } })
      } else if (this.screen === 'notificationDefaults') {
        NotificationDefaultsPanel({ demo: this.demo, onClose: () => { this.screen = 'settings'; },
          onBackHandler: (handler: (() => void) | undefined) => { this.childBack = handler; } })
      } else if (this.screen === 'notifications') {
        SystemNotificationSetupPanel({ onClose: () => { this.screen = 'settings'; },
          onBackHandler: (handler: (() => void) | undefined) => { this.childBack = handler; } })
      } else if (this.screen === 'animations') {
        SavedAnimationsPanel({ demo: this.demo, onClose: () => { this.screen = 'settings'; },
          onBackHandler: (handler: (() => void) | undefined) => { this.childBack = handler; } })
      } else if (this.screen === 'account') {
        AccountPanel({ demo: this.demo, onClose: () => { this.screen = 'settings'; }, onDisconnect: this.onDisconnect,
          onBackHandler: (handler: (() => void) | undefined) => { this.childBack = handler; } })
      } else if (this.screen === 'appLock') {
        AppLockSettingsPanel({ onClose: () => this.screen = 'settings', onBackHandler: (handler: (() => void) | undefined) => this.childBack = handler })
      } else if (this.screen === 'phoneNumber') {
        PhoneNumberChangePanel({ demo: this.demo, onClose: () => { this.screen = 'settings'; },
          onBackHandler: (handler: (() => void) | undefined) => { this.childBack = handler; } })
      } else if (this.screen === 'password') {
        PasswordSettingsPanel({ demo: this.demo, onClose: () => { this.screen = 'settings'; },
          onBackHandler: (handler: (() => void) | undefined) => { this.childBack = handler; } })
      } else if (this.screen === 'phonePrivacy') {
        PhonePrivacyPanel({ demo: this.demo, onClose: () => { this.screen = 'settings'; },
          onBackHandler: (handler: (() => void) | undefined) => { this.childBack = handler; } })
      } else if (this.screen === 'blocking') {
        BlockingPanel({ demo: this.demo, onClose: () => { this.screen = 'settings'; },
          onBackHandler: (handler: (() => void) | undefined) => { this.childBack = handler; } })
      } else if (this.screen === 'profile') {
        ProfilePanel({ demo: this.demo, onClose: () => { this.screen = 'settings'; },
          onBackHandler: (handler: (() => void) | undefined) => { this.childBack = handler; } })
      } else if (this.screen === 'devices') {
        DevicesPanel({ demo: this.demo, onClose: () => { this.screen = 'settings'; },
          onBackHandler: (handler: (() => void) | undefined) => { this.childBack = handler; } })
      } else if (this.screen === 'cache') {
        CachePanel({ demo: this.demo, onClose: () => { this.screen = 'settings'; } })
      } else if (this.screen === 'import') {
        ProxyImportPanel({ demo: this.demo, onClose: () => { this.screen = 'proxies'; },
          onBusyChange: (busy: boolean) => { this.busy = busy; },
          onSaved: () => { this.screen = 'proxies'; this.snapshot = this.proxies!.snapshot(); this.notice = '代理已导入，可在列表核对状态'; }
        })
      } else {
      Row() {
        Button('返回').id('settings-back').fontSize(14).backgroundColor(Color.Transparent).fontColor('#187CFF')
          .enabled(!this.busy && !this.snapshot.busy).onClick(() => this.back())
        Text(this.screen === 'settings' ? '设置' : this.screen === 'proxies' ? '代理管理' : this.editingId ? '编辑代理' : '添加代理')
          .fontSize(24).fontWeight(FontWeight.Bold).layoutWeight(1)
        if (this.screen === 'edit') {
          Button('完成输入').id('proxy-end-input').fontSize(12).backgroundColor(Color.Transparent).fontColor('#187CFF')
            .onClick(() => { this.inputs.forEach((input: TextInputController) => input.stopEditing()); })
        }
      }.width('100%')
      if (this.error || this.snapshot.error) { Text(this.error || this.snapshot.error).id('settings-error').fontSize(13).fontColor('#9F3E32').width('100%') }
      if (this.notice) { Text(this.notice).id('settings-notice').fontSize(13).fontColor('#187CFF').width('100%') }
      Scroll() {
        Column() {
          if (this.screen === 'settings') { this.settings() }
          else if (this.screen === 'proxies') { this.proxyList() }
          else { this.proxyForm() }
        }.width('100%').constraintSize({ maxWidth: 600 })
      }.layoutWeight(1).width('100%')
      }
    }.padding({ left: 18, right: 18, top: 12, bottom: 12 }).width('100%').height('100%')
  }
}
