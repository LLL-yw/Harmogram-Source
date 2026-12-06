import { ProxyImportController, ProxyImportSnapshot } from '../core/ProxyImportController';
import { DEMO_SOCKS_LINK, DEMO_MTPROTO_LINK } from '../core/ProxyLinks';
import { AppSession } from '../platform/AppSession';
import { TelegramScanner } from '../platform/TelegramScanner';
import { GlassStyle } from './GlassStyle';

@Component
export struct ProxyImportPanel {
  @Prop demo: boolean = false;
  @Prop initialLink: string = '';
  onConsumed: () => void = () => {};
  onClose: () => void = () => {};
  onSaved: () => void = () => {};
  onBusyChange: (busy: boolean) => void = () => {};
  @State private input: string = '';
  @State private state: ProxyImportSnapshot = { ready: false, busy: false, saved: false, kind: '', server: '', port: 0, hasAuth: false, error: '' };
  @State private scanning: boolean = false;
  @State private error: string = '';
  private importer: ProxyImportController | undefined = undefined;
  private unsubscribe: (() => void) | undefined = undefined;
  private active: boolean = false;
  private inputController: TextInputController = new TextInputController();
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true;
    const proxies = AppSession.current?.proxies;
    if (!proxies) { this.error = '请先启动 Telegram 连接'; return; }
    this.importer = new ProxyImportController(proxies);
    this.unsubscribe = this.importer.subscribe(() => { if (this.active) this.state = this.importer!.snapshot(); });
    if (this.initialLink) { this.preview(this.initialLink); this.onConsumed(); }
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); this.importer?.stop(); this.input = ''; }
  private preview(value: string): void {
    this.inputController.stopEditing(); this.error = '';
    try { if (!this.importer) throw new Error('连接不可用'); this.importer.preview(value); this.input = ''; }
    catch (error) { this.error = error instanceof Error ? error.message : '代理链接无效'; }
  }
  private async scan(): Promise<void> {
    if (this.scanning || this.state.busy) return;
    const context = this.getUIContext().getHostContext();
    if (!context) { this.error = '页面上下文不可用'; return; }
    this.scanning = true; this.onBusyChange(true); this.error = ''; this.inputController.stopEditing();
    try { const value = await TelegramScanner.scan(context); if (this.active && value) this.preview(value); }
    catch (error) { if (this.active) this.error = error instanceof Error ? error.message : '扫码失败，请重试'; }
    finally { if (this.active) { this.scanning = false; this.onBusyChange(false); } }
  }
  private async confirm(enable: boolean): Promise<void> {
    if (this.state.busy) return;
    this.onBusyChange(true);
    this.error = '';
    try { await this.importer?.confirm(enable); if (this.active && this.importer?.snapshot().saved) this.onSaved(); }
    catch (error) { if (this.active) this.error = error instanceof Error ? error.message : '导入失败，请返回列表核对'; }
    finally { if (this.active) this.onBusyChange(false); }
  }
  build() {
    Column({ space: 14 }) {
      Row() {
        Button('返回').id('proxy-import-back').fontSize(14).backgroundColor(Color.Transparent).fontColor('#187CFF')
          .enabled(!this.state.busy && !this.scanning).onClick(() => { this.importer?.cancel(); this.input = ''; this.onClose(); })
        Text('导入代理').fontSize(24).fontWeight(FontWeight.Bold).layoutWeight(1)
        Button('完成输入').id('proxy-import-end-input').fontSize(12).backgroundColor(Color.Transparent).fontColor('#187CFF')
          .onClick(() => this.inputController.stopEditing())
      }.width('100%')
      if (this.error || this.state.error) { Text(this.error || this.state.error).id('proxy-import-error').fontSize(13).fontColor('#9F3E32').width('100%') }
      Scroll() {
        Column({ space: 16 }) {
          if (this.demo) { Text('离线演示 · 导入配置和连接均为模拟').fontSize(12).fontColor('#78889C').width('100%') }
          if (!this.state.ready) {
            Text('链接或二维码').fontSize(21).fontWeight(FontWeight.Medium).width('100%')
            TextInput({ text: this.input, placeholder: '粘贴 Telegram 代理链接', controller: this.inputController })
              .id('proxy-link-input').type(InputType.Password).maxLength(2048).height(48).enabled(!this.state.busy && !this.scanning)
              .onChange((value: string) => { this.input = value; })
            Text('支持 t.me/socks、t.me/proxy 及 tg:// 代理链接。认证信息在预览中隐藏。').fontSize(12).fontColor('#78889C').width('100%')
            Button('预览代理').id('proxy-import-preview').width('100%').enabled(!!this.input.trim() && !this.state.busy && !this.scanning)
              .onClick(() => this.preview(this.input))
            Button(this.scanning ? '等待扫码结果…' : '扫描代理二维码').id('proxy-import-scan').width('100%').enabled(!this.state.busy && !this.scanning)
              .backgroundColor('#EAF2FF').fontColor('#187CFF').onClick(() => this.scan())
            if (this.demo) {
              Button('演示 SOCKS5 链接').id('proxy-import-demo-socks').width('100%').enabled(!this.state.busy && !this.scanning).onClick(() => this.preview(DEMO_SOCKS_LINK))
              Button('演示 MTProto 链接').id('proxy-import-demo-mtproto').width('100%').enabled(!this.state.busy && !this.scanning).onClick(() => this.preview(DEMO_MTPROTO_LINK))
            }
          } else {
            Text('代理预览').id('proxy-import-title').fontSize(21).fontWeight(FontWeight.Medium).width('100%')
            Text(this.state.kind.toUpperCase()).id('proxy-import-kind').fontSize(16).width('100%')
            Text(`${this.state.server}:${this.state.port}`).id('proxy-import-endpoint').fontSize(16).width('100%')
            Text(this.state.hasAuth ? '认证信息：已提供，内容隐藏' : '认证信息：无需账号密码').id('proxy-import-auth').fontSize(13).fontColor('#78889C').width('100%')
            Text('尚未保存或启用。确认后才改变代理配置。').fontSize(13).fontColor('#78889C').width('100%')
            Button(this.state.busy ? '导入中…' : '确认添加并启用').id('proxy-import-confirm').width('100%').enabled(!this.state.busy)
              .onClick(() => this.confirm(true))
            Button('仅保存，不启用').id('proxy-import-save-only').width('100%').enabled(!this.state.busy)
              .backgroundColor('#EAF2FF').fontColor('#187CFF').onClick(() => this.confirm(false))
            Button('取消预览').id('proxy-import-cancel').width('100%').enabled(!this.state.busy)
              .backgroundColor(Color.Transparent).fontColor('#78889C').onClick(() => { this.importer?.cancel(); this.input = ''; this.error = ''; })
          }
        }.padding(20).width('100%').constraintSize({ maxWidth: 600 }).attributeModifier(this.glass)
      }.width('100%').layoutWeight(1)
    }.width('100%').height('100%')
  }
}
