import { BlockSender, BlockPlan, BlockEntry, BlockingSnapshot, MessageBlocking } from '../core/MessageBlocking';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';

@Component
export struct BlockingPanel {
  @Prop kind: string = '';
  @Prop senderId: number = 0;
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  onBusyChange: (busy: boolean) => void = () => {};
  @State private state: BlockingSnapshot = { items: [], total: 0, loaded: false, exhausted: false, limited: false, stale: false, busy: false, error: '', notice: '', planToken: 0 };
  @State private plan: BlockPlan | undefined = undefined;
  @State private acting: boolean = false;
  @State private error: string = '';
  private blocking: MessageBlocking | undefined;
  private unsubscribe: (() => void) | undefined;
  private active: boolean = false;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.blocking = AppSession.current?.blocking;
    this.onBackHandler(() => this.back());
    this.unsubscribe = this.blocking?.subscribe(() => { if (this.active) this.state = this.blocking!.snapshot(); });
    this.refresh();
  }
  aboutToDisappear(): void {
    this.active = false; this.onBackHandler(undefined); this.onBusyChange(false); this.unsubscribe?.(); this.blocking?.cancelPlan(); this.plan = undefined; this.blocking = undefined;
  }
  private async perform(action: () => Promise<void>): Promise<void> {
    if (this.acting || this.state.busy) return;
    this.acting = true; this.onBusyChange(true); this.error = '';
    try { await action(); } catch (error) { if (this.active) this.error = (error as Error).message; }
    finally { if (this.active) { this.acting = false; this.onBusyChange(false); } }
  }
  private refresh(): void {
    this.plan = undefined;
    this.perform(async () => {
      if (!this.blocking) throw new Error('请先登录账号');
      if (this.kind) await this.blocking.inspect({ kind: this.kind, id: this.senderId }); else await this.blocking.refresh();
    });
  }
  private back(): void {
    if (this.acting || this.state.busy) return;
    this.error = '';
    if (this.plan) { this.blocking?.cancelPlan(); this.plan = undefined; }
    else this.onClose();
  }
  private prepare(sender: BlockSender, blocked: boolean): void {
    this.perform(async () => { const plan = await this.blocking!.prepare(sender, blocked); if (this.active) this.plan = plan; });
  }
  @Builder private confirmation(plan: BlockPlan) {
    Column({ space: 14 }) {
      Text(plan.blocked ? '屏蔽此发送者？' : '取消屏蔽此发送者？').id('blocking-confirm-title').fontSize(21).fontWeight(FontWeight.Medium).width('100%')
      Text(plan.target.title).id('blocking-confirm-target').fontSize(18).width('100%')
      Text(`${plan.target.kind === 'user' ? '用户' : '超级群/频道'} ID ${plan.target.id}`).id('blocking-confirm-id').fontSize(12).fontColor('#78889C').width('100%')
      Text(plan.blocked ? '此发送者将不能向我发消息、查看我的状态、头像和动态。联系人和聊天记录继续保留。' :
        '将解除对此发送者的消息及动态屏蔽。联系人和聊天记录继续保留。').id('blocking-confirm-scope').fontSize(14).fontColor('#63758C').width('100%')
      if (plan.target.list === 'stories') { Text('当前仅向此发送者隐藏动态，将改为完整屏蔽。').fontSize(13).fontColor('#A85D28').width('100%') }
      if (this.state.planToken !== plan.token) { Text('屏蔽状态已变化，请返回刷新后重新选择').id('blocking-plan-expired').fontSize(13).fontColor('#A85D28').width('100%') }
      Button(plan.blocked ? '确认屏蔽' : '确认取消屏蔽').id('blocking-confirm-submit').width('100%')
        .enabled(!this.acting && !this.state.busy && this.state.planToken === plan.token)
        .onClick(() => this.perform(async () => { const prepared = this.plan!; this.plan = undefined; await this.blocking!.commit(prepared); }))
      Button('取消').id('blocking-confirm-cancel').width('100%').backgroundColor('#EAF2FF').fontColor('#187CFF')
        .enabled(!this.acting && !this.state.busy).onClick(() => this.back())
    }.padding(20).width('100%').attributeModifier(this.glass)
  }
  @Builder private target() {
    if (this.state.target && this.state.target.kind === this.kind && this.state.target.id === this.senderId) {
      Column({ space: 14 }) {
        Text(this.state.target.title).id('blocking-target-name').fontSize(22).fontWeight(FontWeight.Medium).width('100%')
        Text(this.state.target.list === 'main' ? '已屏蔽此发送者' : this.state.target.list === 'stories' ? '仅向此发送者隐藏动态' : this.state.target.list === 'none' ? '当前未屏蔽' : '屏蔽状态未知')
          .id('blocking-target-status').fontSize(15).fontColor('#3E5878').width('100%')
        Text('屏蔽设置会同步到 Telegram 账号。聊天记录和联系人仍保留，可在这里取消屏蔽。').fontSize(13).fontColor('#78889C').width('100%')
        if (this.state.target.list !== 'unknown') {
          Button(this.state.target.list === 'main' ? '取消屏蔽' : '屏蔽此发送者').id('blocking-toggle').width('100%')
            .enabled(!this.acting && !this.state.busy).onClick(() => this.prepare(this.state.target!, this.state.target!.list !== 'main'))
        }
      }.padding(20).width('100%').attributeModifier(this.glass)
    }
  }
  @Builder private entry(item: BlockEntry) {
    Column({ space: 8 }) {
      Text(item.title).id(`blocked-name-${item.kind}-${item.id}`).fontSize(17).fontWeight(FontWeight.Medium).width('100%')
      Text(item.kind === 'user' ? '用户 · 消息与动态屏蔽' : '超级群/频道发送者 · 消息与动态屏蔽').fontSize(12).fontColor('#78889C').width('100%')
      Button('取消屏蔽').id(`blocked-remove-${item.kind}-${item.id}`).fontSize(12).height(34).enabled(!this.acting && !this.state.busy && !this.state.stale)
        .onClick(() => this.prepare(item, false))
    }.padding(16).width('100%').attributeModifier(this.glass)
  }
  @Builder private list() {
    Column({ space: 12 }) {
      Text(`已加载 ${this.state.items.length} 个发送者 · 服务器约 ${this.state.total} 个`).id('blocked-count').fontSize(14).width('100%')
      if (this.state.stale) { Text('屏蔽列表已变化，请刷新后继续操作').id('blocked-stale').fontSize(12).fontColor('#A85D28').width('100%') }
      if (this.state.loaded && !this.state.items.length && !this.state.error) { Text('暂无被屏蔽的发送者').id('blocked-empty').fontSize(15).width('100%') }
      ForEach(this.state.items, (item: BlockEntry) => { this.entry(item) }, (item: BlockEntry) => `${item.kind}:${item.id}`)
      if (this.state.loaded && !this.state.exhausted && !this.state.limited) {
        Button('加载更多').id('blocked-more').width('100%').enabled(!this.acting && !this.state.busy && !this.state.stale)
          .onClick(() => this.perform(async () => { await this.blocking!.more(); }))
      }
      if (this.state.limited) { Text('本页最多显示 200 个发送者，可刷新重新读取').id('blocked-limited').fontSize(12).fontColor('#78889C').width('100%') }
    }.width('100%')
  }
  build() {
    Column({ space: 12 }) {
      Row() {
        Button('返回').id('blocking-back').fontSize(14).fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.busy && !this.acting).onClick(() => this.back())
        Text(this.plan ? '确认操作' : this.kind ? '屏蔽设置' : '屏蔽列表').fontSize(23).fontWeight(FontWeight.Bold).layoutWeight(1)
        if (!this.plan) { Button('刷新').id('blocking-refresh').fontSize(13).fontColor('#187CFF').backgroundColor(Color.Transparent)
          .enabled(!this.state.busy && !this.acting).onClick(() => this.refresh()) }
      }.width('100%')
      Text(this.demo ? '离线演示 · 发送者和屏蔽状态均为合成' : '消息屏蔽列表由 Telegram 账号同步').id('blocking-mode').fontSize(12).fontColor('#78889C').width('100%')
      if (this.state.busy) { Text('正在读取或更新屏蔽设置…').fontSize(12).fontColor('#78889C').width('100%') }
      if (this.error || this.state.error) { Text(this.error || this.state.error).id('blocking-error').fontSize(13).fontColor('#9F3E32').width('100%') }
      if (this.state.notice) { Text(this.state.notice).id('blocking-notice').fontSize(13).fontColor('#187CFF').width('100%') }
      Scroll() {
        Column() { if (this.plan) { this.confirmation(this.plan) } else if (this.kind) { this.target() } else { this.list() } }
          .width('100%').constraintSize({ maxWidth: 600 })
      }.layoutWeight(1).width('100%')
    }.padding({ left: 18, right: 18, top: 12, bottom: 12 }).width('100%').height('100%')
  }
}
