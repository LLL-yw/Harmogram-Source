import { AccountDevices, AccountDevicesSnapshot, AccountDevice, DeviceTerminationPlan } from '../core/AccountDevices';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';

@Component
export struct DevicesPanel {
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: AccountDevicesSnapshot = { items: [], ttlDays: 0, botState: 'unknown', loaded: false, stale: false, busy: false, error: '', notice: '' };
  @State private detailId: string = '';
  @State private plan: DeviceTerminationPlan | undefined = undefined;
  @State private acting: boolean = false;
  @State private error: string = '';
  @State private visibleCount: number = 100;
  private devices: AccountDevices | undefined;
  private unsubscribe: (() => void) | undefined;
  private active: boolean = false;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.devices = AppSession.current?.devices;
    this.onBackHandler(() => this.back());
    this.unsubscribe = this.devices?.subscribe(() => { if (this.active) this.state = this.devices!.snapshot(); });
    this.perform(async () => { if (!this.devices) throw new Error('请先登录账号'); await this.devices.refresh(); });
  }
  aboutToDisappear(): void {
    this.active = false; this.onBackHandler(undefined); this.unsubscribe?.(); this.devices?.cancelPlan();
    this.plan = undefined; this.detailId = ''; this.devices = undefined;
  }
  private async perform(action: () => Promise<void>): Promise<void> {
    if (this.acting || this.state.busy) return;
    this.acting = true; this.error = '';
    try { await action(); } catch (error) { if (this.active) this.error = (error as Error).message; }
    finally { if (this.active) this.acting = false; }
  }
  private back(): void {
    if (this.acting || this.state.busy) return;
    this.error = '';
    if (this.plan) { this.devices?.cancelPlan(); this.plan = undefined; }
    else if (this.detailId) this.detailId = '';
    else { this.devices?.cancelPlan(); this.onClose(); }
  }
  private when(value: number): string {
    if (!value) return '未知';
    const date = new Date(value * 1000), pad = (value: number): string => value.toString().padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
  private choose(kind: string, id: string = ''): void {
    this.perform(async () => { const plan = await this.devices!.prepare(kind, id); if (this.active) this.plan = plan; });
  }
  private ready(): boolean { return this.state.loaded && !this.state.stale && !this.state.busy && !this.acting; }
  @Builder private deviceCard(item: AccountDevice) {
    Column({ space: 8 }) {
      Row({ space: 8 }) {
        Text(item.current ? '当前设备' : item.unconfirmed ? '待确认的会话' : item.passwordPending ? '待完成密码验证' : '其他设备')
          .id(`device-status-${item.id}`).fontSize(12).fontColor(item.current ? '#187CFF' : item.unconfirmed ? '#A85D28' : '#63758C').layoutWeight(1)
        Text(item.official ? '官方应用' : '第三方应用').fontSize(11).fontColor('#78889C')
      }.width('100%')
      Text(item.model || '未知设备').id(`device-model-${item.id}`).fontSize(17).fontWeight(FontWeight.Medium).width('100%')
      Text(`${item.application || '未知应用'} ${item.version}`).fontSize(13).fontColor('#63758C').width('100%')
      Text(`${item.location || '位置未知'} · ${item.current ? '当前会话' : `最近活跃 ${this.when(item.activeDate)}`}`).fontSize(12).fontColor('#78889C').width('100%')
      Button('查看详情').id(`device-detail-${item.id}`).height(32).fontSize(12).backgroundColor('#EAF2FF').fontColor('#187CFF')
        .enabled(!this.state.busy && !this.acting).onClick(() => { this.detailId = item.id; this.error = ''; })
    }.padding(16).width('100%').attributeModifier(this.glass)
  }
  @Builder private details(item: AccountDevice) {
    Column({ space: 12 }) {
      Text(item.model || '未知设备').id('device-detail-model').fontSize(22).fontWeight(FontWeight.Medium).width('100%')
      Text(item.current ? '当前设备' : item.unconfirmed ? '待确认的会话' : '其他设备').id('device-detail-status').fontSize(14).fontColor('#187CFF').width('100%')
      Text(`应用：${item.application || '未知'} ${item.version}`).fontSize(14).width('100%')
      Text(`系统：${item.platform || '未知'} ${item.system}`).fontSize(14).width('100%')
      Text(`登录时间：${this.when(item.loginDate)}`).fontSize(14).width('100%')
      Text(`最近活跃：${this.when(item.activeDate)}`).fontSize(14).width('100%')
      Text(`IP：${item.ip || '未知'}`).id('device-detail-ip').fontSize(14).width('100%')
      Text(`位置：${item.location || '未知'}`).id('device-detail-location').fontSize(14).width('100%')
      Text('位置由 Telegram 根据连接 IP 推断，设备名称由登录应用提供。').fontSize(12).fontColor('#78889C').width('100%')
      Text(`接收来电：${item.acceptsCalls ? '允许' : '关闭'} · 接收秘密聊天：${item.acceptsSecretChats ? '允许' : '关闭'}`)
        .fontSize(12).fontColor('#78889C').width('100%')
      if (!item.current) {
        Button('结束此设备会话').id('device-terminate-one').width('100%').backgroundColor('#FDEAE7').fontColor('#A53B30')
          .enabled(this.ready()).onClick(() => this.choose('one', item.id))
      }
    }.padding(20).width('100%').attributeModifier(this.glass)
  }
  @Builder private confirmation(plan: DeviceTerminationPlan) {
    Column({ space: 14 }) {
      Text(plan.kind === 'bot' ? '断开企业机器人？' : plan.kind === 'others' ? '结束所有其他设备会话？' : '结束此设备会话？')
        .id('devices-confirm-title').fontSize(21).fontWeight(FontWeight.Medium).width('100%')
      Text(plan.kind === 'bot' ? `将断开企业机器人 ID ${plan.bot?.userId}，不结束设备会话。` : plan.kind === 'others' ?
        `当前列表有 ${plan.items.length} 个其他会话。将结束执行时的所有其他会话，包括确认后新登录的设备；当前设备保留。企业机器人连接需单独断开。` :
        '仅结束下方设备的登录会话，当前设备保留。该设备下次使用 Telegram 需要重新登录。')
        .id('devices-confirm-scope').fontSize(14).fontColor('#63758C').width('100%')
      ForEach(plan.items.slice(0, 20), (item: AccountDevice) => {
        Text(`${item.model || '未知设备'} · ${item.application || '未知应用'} · ${item.location || '位置未知'}`)
          .fontSize(13).fontColor('#3E5878').width('100%')
      }, (item: AccountDevice) => item.id)
      if (plan.items.length > 20) { Text(`另有 ${plan.items.length - 20} 个会话，可返回设备列表逐项查看。`).fontSize(12).fontColor('#78889C').width('100%') }
      if (this.state.botState === 'unknown' && plan.kind === 'others') { Text('企业机器人状态暂不可用，请稍后刷新核对。').fontSize(12).fontColor('#A85D28').width('100%') }
      Button(this.acting ? '正在执行…' : plan.kind === 'bot' ? '确认断开机器人' : '确认结束会话').id('devices-confirm-submit')
        .width('100%').backgroundColor('#B64B3E').fontColor(Color.White).enabled(!this.acting && !this.state.busy && !this.state.stale)
        .onClick(() => this.perform(async () => { const job = this.plan!; this.plan = undefined; await this.devices!.commit(job); if (this.active) this.detailId = ''; }))
      Button('取消').id('devices-confirm-cancel').width('100%').backgroundColor('#EAF2FF').fontColor('#187CFF')
        .enabled(!this.acting && !this.state.busy).onClick(() => this.back())
    }.padding(20).width('100%').attributeModifier(this.glass)
  }
  @Builder private list() {
    Column({ space: 12 }) {
      Text(this.demo ? '离线演示 · 所有设备、IP 与机器人均为合成，退出后重置' : '设备列表来自 Telegram 当前账号')
        .id('devices-mode').fontSize(12).fontColor('#78889C').width('100%')
      if (this.state.botState === 'connected' && this.state.bot) {
        Column({ space: 8 }) {
          Text('已连接企业机器人').id('devices-business-bot').fontSize(17).fontWeight(FontWeight.Medium).width('100%')
          Text(`机器人 ID ${this.state.bot.userId}`).fontSize(13).fontColor('#63758C').width('100%')
          Text(`${this.state.bot.model || '连接设备未知'} · ${this.state.bot.location || '位置未知'}`).fontSize(12).fontColor('#78889C').width('100%')
          Text('企业机器人连接独立于登录设备，结束其他设备会话后仍需单独核对。').fontSize(12).fontColor('#78889C').width('100%')
          Button('断开机器人').id('devices-bot-remove').fontSize(12).height(34).enabled(this.ready()).onClick(() => this.choose('bot', String(this.state.bot!.userId)))
        }.padding(16).width('100%').attributeModifier(this.glass)
      } else if (this.state.loaded && this.state.botState === 'none') { Text('未连接企业机器人').id('devices-no-bot').fontSize(12).fontColor('#78889C').width('100%') }
      else if (this.state.loaded) { Text('企业机器人状态暂不可用，请刷新核对').id('devices-bot-unknown').fontSize(12).fontColor('#A85D28').width('100%') }
      Text(`登录会话：${this.state.items.length} 个`).id('devices-count').fontSize(14).width('100%')
      if (this.state.ttlDays) { Text(`连续 ${this.state.ttlDays} 天未使用的会话将由 Telegram 自动结束`).id('devices-ttl').fontSize(12).fontColor('#78889C').width('100%') }
      Button('结束所有其他会话').id('devices-terminate-others').width('100%').backgroundColor('#FDEAE7').fontColor('#A53B30')
        .enabled(this.ready() && this.state.items.some(item => !item.current)).onClick(() => this.choose('others'))
      ForEach(this.state.items.slice(0, this.visibleCount), (item: AccountDevice) => { this.deviceCard(item) }, (item: AccountDevice) => item.id)
      if (this.visibleCount < this.state.items.length) { Button('显示更多设备').id('devices-more').onClick(() => this.visibleCount += 100) }
    }.width('100%')
  }
  build() {
    Column({ space: 12 }) {
      Row() {
        Button('返回').id('devices-back').fontSize(14).fontColor('#187CFF').backgroundColor(Color.Transparent)
          .enabled(!this.state.busy && !this.acting).onClick(() => this.back())
        Text(this.plan ? '确认操作' : this.detailId ? '设备详情' : '登录设备').fontSize(23).fontWeight(FontWeight.Bold).layoutWeight(1)
        if (!this.plan) { Button('刷新').id('devices-refresh').fontSize(13).fontColor('#187CFF').backgroundColor(Color.Transparent)
          .enabled(!this.state.busy && !this.acting).onClick(() => this.perform(async () => { await this.devices!.refresh(); })) }
      }.width('100%')
      if (this.state.busy) { Text('正在读取或更新设备…').id('devices-loading').fontSize(12).fontColor('#78889C').width('100%') }
      if (this.error || this.state.error) { Text(this.error || this.state.error).id('devices-error').fontSize(13).fontColor('#9F3E32').width('100%') }
      if (this.state.notice) { Text(this.state.notice).id('devices-notice').fontSize(13).fontColor('#187CFF').width('100%') }
      if (this.state.stale) { Text('列表需要刷新后才能继续结束会话').id('devices-stale').fontSize(12).fontColor('#A85D28').width('100%') }
      Scroll() {
        Column() {
          if (this.plan) { this.confirmation(this.plan) }
          else if (this.detailId) {
            ForEach(this.state.items.filter(item => item.id === this.detailId), (item: AccountDevice) => { this.details(item) }, (item: AccountDevice) => item.id)
            if (!this.state.items.some(item => item.id === this.detailId)) { Text('此会话已不在当前列表中').fontSize(14) }
          } else { this.list() }
        }.width('100%').constraintSize({ maxWidth: 600 })
      }.layoutWeight(1).width('100%')
    }.padding({ left: 18, right: 18, top: 12, bottom: 12 }).width('100%').height('100%')
  }
}
