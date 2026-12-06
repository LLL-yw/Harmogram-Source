import { NotificationSoundsSnapshot, NotificationSoundRow, emptyNotificationSounds } from '../core/SavedNotificationSounds';
import { TelegramService } from '../core/TelegramService';
import { ContentScope } from '../core/ContentProtection';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';
import { formatBytes } from '../core/Models';

@Component
export struct NotificationSoundsPanel {
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: NotificationSoundsSnapshot = emptyNotificationSounds();
  @State private revealed: boolean = false;
  @State private demo: boolean = false;
  @State private clearingCache: boolean = false;
  @State private clearConfirmKey: string = '';
  @State private actionError: string = '';
  @State private actionNotice: string = '';
  @State private query: string = '';
  @State private renderLimit: number = 50;
  @State private prepareConfirmKey: string = '';
  @State private prepareSupported: boolean = false;
  @State private preparedCount: number = 0;
  @State private preparedCleanup: boolean = false;
  @State private clearingPrepared: boolean = false;
  @State private clearPreparedConfirm: boolean = false;
  @State private resourceManager: boolean = false;
  @State private retainedCount: number = 0;
  @State private leasedCount: number = 0;
  @State private removePreparedConfirmKey: string = '';
  private service: TelegramService | undefined;
  private content: ContentScope | undefined;
  private active: boolean = false;
  private unsubscribers: (() => void)[] = [];
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.service = AppSession.current; this.demo = this.service?.synthetic === true;
    this.content = AppSession.content?.open(); this.content?.update([0]);
    const service = this.service;
    if (service) this.unsubscribers = [service.subscribe(() => this.refresh()), AppSession.privacy.subscribe(() => this.refresh())];
    this.onBackHandler(() => {
      if (this.clearingCache) return;
      if (this.clearingPrepared) return;
      if (this.state.busy) { this.onClose(); return; }
      if (this.prepareConfirmKey) { this.prepareConfirmKey = ''; return; }
      if (this.clearPreparedConfirm) { this.clearPreparedConfirm = false; return; }
      if (this.removePreparedConfirmKey) { this.removePreparedConfirmKey = ''; return; }
      if (this.resourceManager) { this.resourceManager = false; return; }
      if (this.clearConfirmKey) this.clearConfirmKey = '';
      else if (this.state.detail) this.service?.savedNotificationSounds.dismissDetail(); else this.onClose();
    }); this.refresh();
  }
  aboutToDisappear(): void {
    this.active = false; this.unsubscribers.forEach(fn => fn()); this.unsubscribers = [];
    this.service?.savedNotificationSounds.suspend(); this.content?.close(); this.service = undefined;
    this.state = emptyNotificationSounds(); this.onBackHandler(undefined);
    this.query = '';
    this.prepareConfirmKey = ''; this.clearPreparedConfirm = false;
    this.resourceManager = false;
    this.removePreparedConfirmKey = '';
  }
  private refresh(): void {
    if (!this.active) return;
    this.revealed = !!this.service && this.service === AppSession.current && AppSession.visible &&
      this.service.auth.state === 'authorizationStateReady' && AppSession.privacy.snapshot().canRevealProtected;
    this.state = this.revealed && this.service ? this.service.savedNotificationSounds.snapshot() : emptyNotificationSounds();
    const prepared = this.revealed ? AppSession.preparedSoundSnapshot() : undefined;
    this.prepareSupported = prepared?.supported === true; this.preparedCount = prepared?.prepared || 0; this.preparedCleanup = prepared?.cleanupRequired === true;
    this.retainedCount = prepared?.retained || 0; this.leasedCount = prepared?.leases || 0;
    if (this.prepareConfirmKey && this.state.detail?.key !== this.prepareConfirmKey) this.prepareConfirmKey = '';
    if (this.removePreparedConfirmKey && this.state.detail?.key !== this.removePreparedConfirmKey) this.removePreparedConfirmKey = '';
  }
  private canAct(): boolean { return this.active && this.revealed && !this.state.busy && !this.clearingCache && !this.clearingPrepared; }
  private resetConfirmations(): void { this.clearConfirmKey = ''; this.prepareConfirmKey = ''; this.removePreparedConfirmKey = ''; this.clearPreparedConfirm = false; }
  @Builder
  private stage(label: string, complete: boolean) {
    Text(`${complete ? '✓' : '○'} ${label}`).fontSize(12).fontColor(complete ? '#2F805B' : '#718298')
      .padding({ left: 10, right: 10, top: 7, bottom: 7 }).margin({ right: 6, bottom: 6 }).borderRadius(12).backgroundColor(complete ? '#1637A877' : '#12718298')
  }
  private async prepareSound(): Promise<void> {
    const service = this.service, key = this.prepareConfirmKey;
    if (!this.canAct() || !service || service !== AppSession.current || !key || this.state.detail?.key !== key) return;
    this.prepareConfirmKey = ''; this.actionError = ''; this.actionNotice = '';
    try {
      await service.savedNotificationSounds.prepareSound(key);
      if (this.active && this.service === service && AppSession.current === service) this.actionNotice = '独立声音资源已准备；本版尚未接入真实消息提示音，也未播放。';
    } catch (_) { if (this.active && this.service === service && AppSession.current === service) this.actionError = '准备未确认，请重新核对声音与资源清理状态。'; }
    this.refresh();
  }
  private async clearPrepared(): Promise<void> {
    const service = this.service;
    if (!this.canAct() || !this.clearPreparedConfirm || !service || service !== AppSession.current) return;
    this.clearingPrepared = true; this.clearPreparedConfirm = false; this.actionError = ''; this.actionNotice = '';
    try { await AppSession.clearPreparedNotificationSounds(); if (this.active && AppSession.current === service) this.actionNotice = '本进程拥有的独立声音资源已清除，账号声音与原缓存保留。'; }
    catch (_) { if (this.active && AppSession.current === service) this.actionError = '部分独立资源未确认清除。关闭失败的文件需要退出应用后另行核对；未自动重试。'; }
    finally { this.clearingPrepared = false; this.refresh(); }
  }
  private async removePrepared(): Promise<void> {
    const service = this.service, key = this.removePreparedConfirmKey;
    if (!this.canAct() || !service || service !== AppSession.current || !key || this.state.detail?.key !== key) return;
    this.removePreparedConfirmKey = ''; this.actionError = ''; this.actionNotice = '';
    try { await service.savedNotificationSounds.removePrepared(key); if (this.active && AppSession.current === service) this.actionNotice = '此声音独立资源已清除，其他准备项、原缓存与账号声音保留。'; }
    catch (_) { if (this.active && AppSession.current === service) this.actionError = '此声音清理未确认，可重新读取详情或在资源管理中核对。'; }
    this.refresh();
  }
  private async read(): Promise<void> {
    this.renderLimit = 50;
    this.actionError = ''; this.actionNotice = ''; this.clearConfirmKey = '';
    const service = this.service;
    if (!this.canAct() || !service || service !== AppSession.current) return;
    try { await service.savedNotificationSounds.refresh(); } catch (_) {}
  }
  private async inspect(key: string): Promise<void> {
    this.actionError = ''; this.actionNotice = ''; this.clearConfirmKey = '';
    const service = this.service;
    if (!this.canAct() || !service || service !== AppSession.current) return;
    try { await service.savedNotificationSounds.inspect(key); } catch (_) {}
  }
  private async download(key: string): Promise<void> {
    this.actionError = ''; this.actionNotice = ''; this.clearConfirmKey = '';
    const service = this.service;
    if (!this.canAct() || !service || service !== AppSession.current) return;
    try { await service.savedNotificationSounds.download(key); } catch (_) {}
  }
  private matchingRows(): NotificationSoundRow[] {
    const query = this.query.trim().toLowerCase();
    return this.state.rows.filter(row => !query || row.title.toLowerCase().includes(query));
  }
  private visibleRows(): NotificationSoundRow[] { return this.matchingRows().slice(0, this.renderLimit); }
  private async inspectCache(key: string): Promise<void> {
    const service = this.service; this.actionError = ''; this.actionNotice = ''; this.clearConfirmKey = '';
    if (!this.canAct() || !service || service !== AppSession.current) return;
    try { await service.savedNotificationSounds.inspectCache(key); } catch (_) {}
  }
  private async verifyWav(key: string): Promise<void> {
    const service = this.service; this.actionError = ''; this.actionNotice = ''; this.clearConfirmKey = '';
    if (!this.canAct() || !service || service !== AppSession.current) return;
    try { await service.savedNotificationSounds.verifyWav(key); } catch (_) {}
  }
  private async clearCache(): Promise<void> {
    const service = this.service, key = this.clearConfirmKey;
    if (!this.canAct() || !service || service !== AppSession.current || !key || this.state.detail?.key !== key || !this.state.detail.downloaded) return;
    this.clearingCache = true; this.actionError = ''; this.actionNotice = '';
    const current = (): boolean => this.active && this.service === service && AppSession.current === service;
    try {
      await service.savedNotificationSounds.clearCache(key, async () => {
        if (!current()) throw new Error(); await AppSession.stopPlayback(); if (!current()) throw new Error();
      });
      if (current()) this.actionNotice = '声音本地缓存已清除，账号保存的声音仍保留。';
    } catch (_) { if (current()) this.actionError = '清理未确认，请等待传输结束并重新读取目录后核对。'; }
    finally { if (current()) { this.clearingCache = false; this.clearConfirmKey = ''; this.refresh(); } }
  }
  build() {
    Column({ space: 12 }) {
      Row({ space: 8 }) {
        Button('返回设置').id('notification-sounds-back').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.clearingCache && !this.clearingPrepared).onClick(() => this.onClose())
        Text('通知声音目录').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.width('100%').padding(10).attributeModifier(this.glass)
      Text(this.demo ? '离线合成目录 · 下载使用打包合成音频' : '当前账号已保存声音').id('notification-sounds-scope').fontSize(13).fontColor('#8B713F').width('100%')
      Text('查看目录不会自动下载。详情中可明确下载到应用缓存，不会试听、添加或删除账号声音，也不会改变通知设置。').fontSize(14).fontColor('#718298').width('100%')
      if (this.actionError || this.state.error) { Text(this.actionError || this.state.error).id('notification-sounds-error').fontSize(14).fontColor('#A74A24').width('100%') }
      if (this.actionNotice) { Text(this.actionNotice).id('notification-sounds-action-notice').fontSize(14).fontColor('#2F805B').width('100%') }
      Scroll() {
        Column({ space: 12 }) {
          if (!this.revealed) { Text('正在保护声音目录…').fontColor('#718298') }
          else if (this.state.busy) {
            LoadingProgress().width(32).height(32)
            Text(this.clearingCache ? '正在核对并清理本地缓存…' : '正在核对声音…').fontSize(13).fontColor('#718298')
          }
          else if (!this.state.loaded) { Text('点击下方按钮读取当前目录').fontColor('#718298') }
          else if (!this.state.rows.length) { Text('尚未保存通知声音').id('notification-sounds-empty').fontColor('#718298') }
          if (this.revealed) {
            Column({ space: 10 }) {
              Row({ space: 8 }) {
                Column({ space: 4 }) {
                  Text(this.prepareSupported ? `当前连接已准备 ${this.preparedCount} 项` : '独立声音准备暂不可用').fontSize(15).fontColor('#233650').width('100%')
                  Text(`本进程保留 ${this.retainedCount} 项 · 占用 ${this.leasedCount} 份`).fontSize(12).fontColor('#718298').width('100%')
                }.layoutWeight(1)
                Button(this.resourceManager ? '收起管理' : '管理资源').fontSize(12).backgroundColor(Color.Transparent).fontColor('#187CFF').enabled(this.canAct())
                  .onClick(() => { this.resourceManager = !this.resourceManager; this.resetConfirmations(); })
              }.width('100%')
              if (this.preparedCleanup) { Text('有资源清理失败，继续准备前请明确清理。').fontColor('#A74A24').fontSize(13) }
              if (this.resourceManager) {
                Text(this.prepareSupported ? '资源存于锁屏时也可能读取的应用目录。当前仅准备，尚未应用到真实消息，不会自动试听。' : '独立目录需要API18及以上。目录读取、缓存与WAV验证可独立使用。').fontSize(12).fontColor('#718298').width('100%')
              if (this.clearPreparedConfirm) {
                Text('确认清除本进程拥有的全部独立声音资源（含此前连接遗留项）？账号声音和原缓存保留；崩溃遗留的未知目录暂不处理。').fontSize(13).fontColor('#718298')
                Button('取消').enabled(!this.clearingPrepared).onClick(() => { this.clearPreparedConfirm = false; })
                Button('确认清除独立声音').id('notification-sounds-prepared-clear-confirm').width('100%').enabled(!this.state.busy && !this.clearingPrepared && !this.clearingCache).onClick(() => this.clearPrepared())
              } else {
                Button(this.clearingPrepared ? '正在清理独立声音…' : '清理独立声音资源…').id('notification-sounds-prepared-clear').width('100%').enabled(this.canAct()).onClick(() => { this.resetConfirmations(); this.clearPreparedConfirm = true; })
              }
              }
            }.padding(18).width('100%').attributeModifier(this.glass)
          }
          if (this.state.detail) {
            Column({ space: 12 }) {
              Text(this.state.detail.title).fontSize(22).fontColor('#233650').width('100%')
              Text(`${this.state.detail.duration} 秒 · ${formatBytes(this.state.detail.bytes)}`).fontSize(15).fontColor('#718298').width('100%')
              Flex({ wrap: FlexWrap.Wrap }) {
                this.stage('缓存完整', this.state.detail.downloaded === true)
                this.stage('格式已验', !!this.state.detail.validation)
                this.stage('资源准备', this.state.detail.prepared === true)
              }.width('100%')
              if (this.state.detail.prepared) { Text('此声音已准备 · 尚未应用到消息提示音').id('notification-sounds-prepared-state').fontSize(13).fontColor('#2F805B').width('100%') }
              if (this.state.detail.preparedRetained) {
                if (this.removePreparedConfirmKey === this.state.detail.key) {
                  Text(`清除“${this.state.detail.title}”的独立资源？其他准备项、原缓存与账号保存声音都会保留。`).fontSize(14).fontColor('#233650').width('100%')
                  Button('取消单条清理').enabled(this.canAct()).onClick(() => { this.removePreparedConfirmKey = ''; })
                  Button('确认仅清除此声音独立资源').id('notification-sounds-one-prepared-confirm').width('100%').enabled(this.canAct()).onClick(() => this.removePrepared())
                } else {
                  Button('仅清除此声音独立资源…').id('notification-sounds-one-prepared-clear').width('100%').enabled(this.canAct())
                    .onClick(() => { if (this.state.detail) { this.resetConfirmations(); this.removePreparedConfirmKey = this.state.detail.key; } })
                }
              }
              Text(this.state.detail.downloading ? '上次核对时已有下载在进行，可稍后再核对。' : this.state.detail.downloaded === true ? '已核对完整缓存，尚未试听或应用为通知声音。' : this.state.detail.downloaded === false ? '当前没有已确认的完整缓存。' : '本地缓存尚未核对。').fontSize(14).fontColor('#718298').width('100%')
              Button('仅核对缓存状态').id('notification-sounds-check-cache').width('100%').enabled(this.canAct())
                .onClick(() => { if (this.state.detail) this.inspectCache(this.state.detail.key); })
              Text('验证范围：常见采样率、单/双声道的PCM16 WAV。不播放音频，也不应用为系统通知声音。').fontSize(12).fontColor('#718298').width('100%')
              Button('验证本地WAV文件').id('notification-sounds-verify-wav').width('100%').enabled(this.canAct() && this.state.detail.downloaded === true)
                .onClick(() => { if (this.state.detail) this.verifyWav(this.state.detail.key); })
              if (this.state.detail.validation) {
                Text(`${this.state.detail.validation.format} · 实际 ${(this.state.detail.validation.durationMs / 1000).toFixed(3)} 秒 · ${this.state.detail.validation.channels} 声道 · ${this.state.detail.validation.sampleRate} Hz`)
                  .id('notification-sounds-wav-result').fontSize(13).fontColor('#2F805B').width('100%')
                if (this.prepareConfirmKey === this.state.detail.key) {
                  Text(`准备“${this.state.detail.title}”？将复制已验证的PCM音频约 ${formatBytes(this.state.detail.validation.bytes)} 到独立目录，锁屏时也可能读取。`).fontSize(14).fontColor('#233650').width('100%')
                  Button('取消准备').enabled(!this.state.busy).onClick(() => { this.prepareConfirmKey = ''; })
                  Button('确认准备独立声音').id('notification-sounds-prepare-confirm').width('100%').enabled(this.canAct()).onClick(() => this.prepareSound())
                } else {
                  Button(this.state.detail.prepared ? '重新准备独立声音…' : '准备独立通知声音…').id('notification-sounds-prepare-preview').width('100%').enabled(this.prepareSupported && this.canAct() && !this.preparedCleanup)
                    .onClick(() => { if (this.state.detail) { this.resetConfirmations(); this.prepareConfirmKey = this.state.detail.key; } })
                }
              }
              Text('离开页面只停止查看；已开始的下载可能继续。').fontSize(12).fontColor('#718298').width('100%')
              Button(this.state.detail.downloaded ? '缓存已核对' : '核对并下载声音').id('notification-sounds-download').width('100%')
                .enabled(this.canAct() && !this.state.detail.downloaded && !this.state.detail.downloading).onClick(() => { if (this.state.detail) this.download(this.state.detail.key); })
              if (this.clearConfirmKey === this.state.detail.key) {
                Text(`确认清除“${this.state.detail.title}”的本地缓存？约 ${formatBytes(this.state.detail.bytes)}。`).fontSize(15).fontColor('#233650').width('100%')
                Text('确认后停止当前媒体播放；上传或下载期间暂不清理。账号声音和聊天保留，已准备的独立声音需在资源管理中另行清除。').fontSize(13).fontColor('#718298').width('100%')
                Button('取消清理').id('notification-sounds-clear-cancel').enabled(this.canAct()).onClick(() => { this.clearConfirmKey = ''; })
                Button('确认清除本地缓存').id('notification-sounds-clear-confirm').width('100%').enabled(this.canAct() && this.state.detail.downloaded === true).onClick(() => this.clearCache())
              } else {
                Button('清除此声音本地缓存…').id('notification-sounds-clear-preview').width('100%').enabled(this.canAct() && this.state.detail.downloaded === true)
                  .onClick(() => { if (this.state.detail) { this.resetConfirmations(); this.clearConfirmKey = this.state.detail.key; this.actionError = ''; this.actionNotice = ''; } })
              }
              Button('返回声音目录').id('notification-sounds-detail-back').width('100%').enabled(this.canAct()).onClick(() => { this.clearConfirmKey = ''; this.service?.savedNotificationSounds.dismissDetail(); })
            }.padding(20).width('100%').attributeModifier(this.glass)
          } else {
            if (this.revealed && this.state.loaded && this.state.rows.length) {
              TextInput({ placeholder: '按声音名称筛选', text: this.query }).id('notification-sounds-filter').height(44).maxLength(80)
                .enabled(this.canAct()).onChange((value: string) => { if (this.active && this.revealed) { this.query = value; this.renderLimit = 50; } })
              Text(`匹配 ${this.matchingRows().length} 条 · 筛选仅作用于当前目录`).fontSize(12).fontColor('#718298').width('100%')
              if (this.query) { Button('清除筛选').id('notification-sounds-filter-clear').enabled(this.canAct()).onClick(() => { this.query = ''; this.renderLimit = 50; }) }
              if (!this.matchingRows().length) { Text('没有匹配的声音，试试其他名称。').fontColor('#718298') }
            }
            ForEach(this.visibleRows(), (row: NotificationSoundRow) => {
            Column({ space: 8 }) {
              Text(row.title).fontSize(17).fontColor('#233650').width('100%').maxLines(2).textOverflow({ overflow: TextOverflow.Ellipsis })
              Text(`${row.duration} 秒`).fontSize(13).fontColor('#718298').width('100%')
              Button('查看详情').fontSize(13).enabled(this.canAct()).onClick(() => this.inspect(row.key))
            }.padding(18).width('100%').attributeModifier(this.glass)
          }, (row: NotificationSoundRow) => row.key)
            if (this.renderLimit < this.matchingRows().length) {
              Button('再显示50条').id('notification-sounds-more').width('100%').enabled(this.canAct())
                .onClick(() => { this.renderLimit = Math.min(1000, this.renderLimit + 50); })
            }
          }
        }.width('100%')
      }.layoutWeight(1).width('100%').align(Alignment.Top)
      Button(this.state.busy ? '处理中…' : this.state.loaded ? '重新读取目录' : '读取声音目录').id('notification-sounds-read')
        .width('100%').height(48).enabled(this.canAct()).onClick(() => this.read())
    }.width('100%').constraintSize({ maxWidth: 680 }).height('100%')
  }
}
