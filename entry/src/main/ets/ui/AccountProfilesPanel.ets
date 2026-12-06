import { AccountProfile, AccountProfiles, ProfilesSnapshot, emptyProfiles } from '../core/AccountProfiles';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';

@Component
export struct AccountProfilesPanel {
  @Prop connected: boolean = false;
  onPrepareSwitch: () => Promise<void> = async () => {};
  onSelected: () => void = () => {};
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: ProfilesSnapshot = emptyProfiles();
  @State private name: string = '';
  @State private editing: string = '';
  @State private confirming: string = '';
  @State private error: string = '';
  private active: boolean = false;
  private actor: AccountProfiles | undefined;
  private unsubscribe: (() => void) | undefined;
  private input: TextInputController = new TextInputController();
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.actor = AppSession.profiles; this.state = this.actor?.snapshot() || this.state;
    this.unsubscribe = this.actor?.subscribe(() => { if (this.active) this.state = this.actor!.snapshot(); });
    this.onBackHandler(() => { if (!this.state.busy) { if (this.confirming) this.confirming = ''; else if (this.editing) { this.editing = ''; this.name = ''; } else this.onClose(); } });
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); this.input.stopEditing(); this.name = ''; this.onBackHandler(undefined); }
  private async perform(action: string): Promise<void> {
    const actor = this.actor;
    if (!actor || this.state.busy || !this.active || !AppSession.visible) return;
    const current = (): boolean => this.active && AppSession.visible && AppSession.profiles === actor;
    this.error = ''; this.input.stopEditing();
    try {
      if (action === 'save') {
        if (this.editing === 'new') await actor.add(this.name.trim(), current); else await actor.rename(this.editing, this.name.trim(), current);
        if (this.active) { this.editing = ''; this.name = ''; }
      } else if (action === 'select') {
        const id = this.confirming; this.confirming = '';
        await actor.select(id, this.onPrepareSwitch, current);
        if (current()) this.onSelected();
      } else await actor.load();
    } catch (error) { if (this.active) this.error = (error as Error).message; }
  }
  build() {
    Column({ space: 14 }) {
      Row() {
        Button('返回').id('accounts-back').enabled(!this.state.busy).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.onClose())
        Text('多账号配置').fontSize(22).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.width('100%').padding(12).attributeModifier(this.glass)
      Text('每个配置保留独立登录数据库、媒体缓存、数据库密钥和 API 配置。同时只连接一个账号。').fontSize(14).fontColor('#718298').width('100%')
      if (this.error || this.state.error) { Text(this.error || this.state.error).id('accounts-error').fontSize(14).fontColor('#B44739').width('100%') }
      Scroll() {
        Column({ space: 14 }) {
          if (this.state.loaded) {
            ForEach(this.state.profiles, (profile: AccountProfile) => {
              Column({ space: 10 }) {
                Text(`${profile.label}${profile.id === this.state.active ? ' · 当前配置' : ''}`).fontSize(19).fontColor('#233650').width('100%')
                if (profile.id === 'legacy') { Text('兼容已有版本的数据目录').fontSize(12).fontColor('#718298').width('100%') }
                Row({ space: 8 }) {
                  Button('切换至此配置').id(`account-switch-${profile.id}`).enabled(profile.id !== this.state.active && !this.state.busy && !this.editing && !this.confirming)
                    .onClick(() => { this.confirming = profile.id; })
                  Button('改名').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.busy && !this.editing && !this.confirming)
                    .onClick(() => { this.editing = profile.id; this.name = profile.label; })
                }
              }.width('100%').padding(16).attributeModifier(this.glass)
            }, (profile: AccountProfile) => `${profile.id}:${profile.label}:${this.state.active}`)
            if (this.confirming) {
              Text(this.connected ? '将同步当前文字草稿并关闭连接，保留 Telegram 登录会话；切换后回到连接入口。' : '切换后回到连接入口，已保存的 API 配置会自动填回。').fontSize(14).fontColor('#62758E').width('100%')
              Button('确认切换').id('accounts-switch-confirm').width('100%').enabled(!this.state.busy).onClick(() => this.perform('select'))
              Button('取消').enabled(!this.state.busy).onClick(() => { this.confirming = ''; })
            } else if (this.editing) {
              TextInput({ text: this.name, placeholder: '配置名称，例如工作或个人', controller: this.input }).id('account-profile-name').maxLength(32).enabled(!this.state.busy)
                .onChange((value: string) => { this.name = value; })
              Button('保存配置').id('account-profile-save').width('100%').enabled(!this.state.busy && !!this.name.trim()).onClick(() => this.perform('save'))
              Button('取消').enabled(!this.state.busy).onClick(() => { this.editing = ''; this.name = ''; this.input.stopEditing(); })
            } else if (this.state.profiles.length < 5) {
              Button('添加独立账号配置').id('account-profile-add').width('100%').enabled(!this.state.busy).onClick(() => { this.editing = 'new'; this.name = ''; })
            }
          }
          Button('重新读取配置').width('100%').enabled(!this.state.busy && !this.editing && !this.confirming).onClick(() => this.perform('load'))
          Text('配置名称只是本地标签，实际账号以 Telegram 返回资料为准。切换不会退出其他账号，也不删除已有目录。离线演示使用独立附件目录，不保存演示 API 凭据。').fontSize(12).fontColor('#8996A7').width('100%')
        }.width('100%')
      }.width('100%').layoutWeight(1)
    }.padding(12).constraintSize({ maxWidth: 720 }).width('100%').height('100%')
  }
}
