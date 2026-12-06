import { PhonePrivacy, PhonePrivacySnapshot, PhonePrivacyItem, PhonePrivacyPlan } from '../core/PhonePrivacy';
import { phonePrivacyModeLabel } from '../core/PhonePrivacyRules';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';
@Component
export struct PhonePrivacyPanel {
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: PhonePrivacySnapshot = { busy: false, error: '', notice: '', items: [], planToken: 0 };
  @State private editing: string = '';
  @State private selected: string = '';
  @State private plan: PhonePrivacyPlan | undefined = undefined;
  @State private acting: boolean = false;
  @State private error: string = '';
  private privacy: PhonePrivacy | undefined;
  private unsubscribe: (() => void) | undefined;
  private active: boolean = false;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.privacy = AppSession.current?.phonePrivacy; this.onBackHandler(() => this.back());
    this.unsubscribe = this.privacy?.subscribe(() => { if (this.active) this.state = this.privacy!.snapshot(); });
    this.perform(async () => { if (!this.privacy) throw new Error('请先登录账号'); await this.privacy.refresh(); });
  }
  aboutToDisappear(): void { this.active = false; this.onBackHandler(undefined); this.unsubscribe?.(); this.privacy?.cancelPlan(); this.privacy = undefined; this.plan = undefined; }
  private async perform(action: () => Promise<void>): Promise<void> {
    if (this.acting || this.state.busy) return; this.acting = true; this.error = '';
    try { await action(); } catch (error) { if (this.active) this.error = (error as Error).message; }
    finally { if (this.active) this.acting = false; }
  }
  private back(): void {
    if (this.acting || this.state.busy) return; this.error = '';
    if (this.plan) { this.privacy?.cancelPlan(); this.plan = undefined; }
    else if (this.editing) { this.editing = ''; this.selected = ''; }
    else this.onClose();
  }
  private title(key: string): string { return key === 'number' ? '谁能看到我的手机号' : '谁能通过号码找到我'; }
  private current(): PhonePrivacyItem | undefined { return this.state.items.find(item => item.key === this.editing); }
  private edit(item: PhonePrivacyItem): void {
    if (!item.rules?.canEdit || item.stale || this.acting || this.state.busy) return;
    this.editing = item.key; this.selected = item.rules.mode; this.error = ''; this.plan = undefined;
  }
  @Builder private card(item: PhonePrivacyItem) {
    Column({ space: 12 }) {
      Text(this.title(item.key)).fontSize(19).fontWeight(FontWeight.Medium).width('100%')
      Text(item.loaded ? `默认范围：${phonePrivacyModeLabel(item.rules?.mode || 'custom')}` : '尚未读取')
        .id(`phone-privacy-${item.key}-mode`).fontSize(15).width('100%')
      if (item.error) { Text(item.error).fontSize(12).fontColor('#A63B2E').width('100%') }
      if (item.stale) { Text('当前范围需刷新核对').id(`phone-privacy-stale-${item.key}`).fontSize(12).fontColor('#A85D28').width('100%') }
      if (item.rules) {
        Text(item.rules.mode === 'custom' ? '例外规则未被完整解析，保持只读' : `保留 ${item.rules.exceptions.length} 条优先例外`).id(`phone-privacy-${item.key}-exceptions`).fontSize(13).fontColor('#63758C').width('100%')
        ForEach(item.rules.exceptions, (label: string, index: number) => { Text(`${index + 1}. ${label}`).fontSize(12).fontColor('#78889C').width('100%') }, (label: string, index: number) => `${index}:${label}`)
        if (!item.rules.canEdit) { Text('包含当前版本无法安全编辑的规则，保留只读').id(`phone-privacy-readonly-${item.key}`).fontSize(12).fontColor('#A85D28').width('100%') }
      }
      Text(item.key === 'finding' ? '仅在对方尚不知道你的号码时检查此设置；可选所有人或联系人。' : '优先例外先于默认范围生效；本版保留并只读显示这些例外。')
        .fontSize(12).fontColor('#78889C').width('100%')
      Button('调整默认范围').id(`phone-privacy-edit-${item.key}`).width('100%').enabled(!this.acting && !this.state.busy && item.loaded && !item.stale && item.rules?.canEdit === true)
        .onClick(() => this.edit(item))
    }.padding(20).width('100%').attributeModifier(this.glass)
  }
  @Builder private editor() {
    Column({ space: 14 }) {
      Text(this.title(this.editing)).id('phone-privacy-editor-title').fontSize(21).fontWeight(FontWeight.Medium).width('100%')
      Text('这里只调整默认范围，现有优先例外继续生效。').fontSize(13).fontColor('#63758C').width('100%')
      ForEach(this.editing === 'finding' ? ['all', 'contacts'] : ['all', 'contacts', 'none'], (mode: string) => {
        Button(`${this.selected === mode ? '◉' : '○'} ${phonePrivacyModeLabel(mode)}`).id(`phone-privacy-mode-${mode}`).width('100%')
          .enabled(!this.acting && !this.state.busy).backgroundColor(this.selected === mode ? '#DDEAFF' : '#EEF3FB').fontColor('#187CFF').onClick(() => this.selected = mode)
      }, (mode: string) => mode)
      Button('核对变更').id('phone-privacy-review').width('100%').enabled(!this.acting && !this.state.busy && this.current()?.rules?.canEdit === true && this.selected !== this.current()?.rules?.mode)
        .onClick(() => this.perform(async () => { const plan = await this.privacy!.prepare(this.editing, this.selected); if (this.active) this.plan = plan; }))
    }.padding(20).width('100%').attributeModifier(this.glass)
  }
  @Builder private confirmation(plan: PhonePrivacyPlan) {
    Column({ space: 14 }) {
      Text(this.title(plan.key)).id('phone-privacy-confirm-key').fontSize(21).fontWeight(FontWeight.Medium).width('100%')
      Text(`当前默认：${phonePrivacyModeLabel(plan.before)}`).id('phone-privacy-confirm-before').fontSize(14).width('100%')
      Text(`将改为：${phonePrivacyModeLabel(plan.next)}`).id('phone-privacy-confirm-next').fontSize(17).width('100%')
      Text(`保留 ${plan.exceptions.length} 条优先例外，默认范围不覆盖这些例外。`).id('phone-privacy-confirm-exceptions').fontSize(13).fontColor('#63758C').width('100%')
      ForEach(plan.exceptions, (label: string, index: number) => { Text(`${index + 1}. ${label}`).fontSize(12).fontColor('#78889C').width('100%') }, (label: string, index: number) => `${index}:${label}`)
      if (this.state.planToken !== plan.token) { Text('规则已变化，请返回重新核对').id('phone-privacy-plan-expired').fontSize(13).fontColor('#A85D28').width('100%') }
      Button('确认更新隐私范围').id('phone-privacy-confirm-submit').width('100%').enabled(!this.acting && !this.state.busy && this.state.planToken === plan.token)
        .onClick(() => this.perform(async () => { const prepared = this.plan!; this.plan = undefined; await this.privacy!.commit(prepared); if (this.active) { this.editing = ''; this.selected = ''; } }))
      Button('取消').id('phone-privacy-confirm-cancel').width('100%').enabled(!this.acting && !this.state.busy).onClick(() => this.back())
    }.padding(20).width('100%').attributeModifier(this.glass)
  }
  build() {
    Column({ space: 12 }) {
      Row() {
        Button('返回').id('phone-privacy-back').fontSize(14).backgroundColor(Color.Transparent).fontColor('#187CFF').enabled(!this.acting && !this.state.busy).onClick(() => this.back())
        Text('手机号隐私').fontSize(23).fontWeight(FontWeight.Bold).layoutWeight(1)
        if (!this.editing && !this.plan) { Button('刷新').id('phone-privacy-refresh').fontSize(13).backgroundColor(Color.Transparent).fontColor('#187CFF')
          .enabled(!this.acting && !this.state.busy).onClick(() => this.perform(async () => { await this.privacy!.refresh(); })) }
      }.width('100%')
      Text(this.demo ? '离线演示 · 隐私范围与例外都是合成数据' : '来自当前 Telegram 账号的隐私规则').id('phone-privacy-mode').fontSize(12).fontColor('#78889C').width('100%')
      if (this.state.busy) { Text('正在读取或更新规则…').fontSize(12).fontColor('#78889C').width('100%') }
      if (this.error || this.state.error) { Text(this.error || this.state.error).id('phone-privacy-error').fontSize(13).fontColor('#A63B2E').width('100%') }
      if (this.state.notice) { Text(this.state.notice).id('phone-privacy-notice').fontSize(13).fontColor('#187CFF').width('100%') }
      Scroll() {
        Column({ space: 14 }) {
          if (this.plan) { this.confirmation(this.plan) } else if (this.editing) { this.editor() }
          else { ForEach(this.state.items, (item: PhonePrivacyItem) => { this.card(item) },
            (item: PhonePrivacyItem) => JSON.stringify([item.key, item.loaded, item.stale, item.error, item.rules?.mode, item.rules?.canEdit, item.rules?.exceptions])) }
        }.width('100%').constraintSize({ maxWidth: 600 })
      }.layoutWeight(1).width('100%')
    }.padding({ left: 18, right: 18, top: 12, bottom: 12 }).width('100%').height('100%')
  }
}
