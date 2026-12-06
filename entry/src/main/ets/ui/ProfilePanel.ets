import { SelfProfile, SelfProfileSnapshot, SelfProfileValue, SelfProfileDraft } from '../core/SelfProfile';
import { AppSession } from '../platform/AppSession';
import { UserAvatar } from './UserAvatar';
import { GlassStyle } from './GlassStyle';

@Component
export struct ProfilePanel {
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: SelfProfileSnapshot = { busy: false, stale: false, error: '', notice: '', checkedUsername: '', usernameStatus: '' };
  @State private field: string = '';
  @State private firstName: string = '';
  @State private lastName: string = '';
  @State private bio: string = '';
  @State private username: string = '';
  @State private discard: boolean = false;
  @State private confirmingUsername: boolean = false;
  @State private acting: boolean = false;
  @State private error: string = '';
  private base: SelfProfileValue | undefined;
  private profile: SelfProfile | undefined;
  private unsubscribe: (() => void) | undefined;
  private active: boolean = false;
  private inputs: TextInputController[] = [new TextInputController(), new TextInputController(), new TextInputController()];
  private bioInput: TextAreaController = new TextAreaController();
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.profile = AppSession.current?.profile; this.onBackHandler(() => this.back());
    this.unsubscribe = this.profile?.subscribe(() => { if (this.active) this.state = this.profile!.snapshot(); });
    this.perform(async () => { if (!this.profile) throw new Error('请先登录账号'); await this.profile.refresh(); });
  }
  aboutToDisappear(): void { this.active = false; this.onBackHandler(undefined); this.unsubscribe?.(); this.base = undefined; this.profile = undefined; }
  private endInput(): void { this.inputs.forEach(input => input.stopEditing()); this.bioInput.stopEditing(); }
  private dirty(): boolean {
    return !!this.base && (this.field === 'name' ? this.firstName !== this.base.firstName || this.lastName !== this.base.lastName : this.field === 'bio' ? this.bio !== this.base.bio : this.username.trim() !== this.base.username);
  }
  private resetEditor(): void { this.field = ''; this.base = undefined; this.firstName = ''; this.lastName = ''; this.bio = ''; this.username = ''; this.discard = false; this.confirmingUsername = false; }
  private back(): void {
    if (this.acting || this.state.busy) return;
    this.endInput(); this.error = '';
    if (this.discard) this.discard = false;
    else if (this.confirmingUsername) this.confirmingUsername = false;
    else if (this.field) { if (this.dirty()) this.discard = true; else this.resetEditor(); }
    else this.onClose();
  }
  private edit(field: string): void {
    if (!this.state.profile || this.state.busy || this.acting) return;
    this.base = JSON.parse(JSON.stringify(this.state.profile)) as SelfProfileValue;
    this.firstName = this.base.firstName; this.lastName = this.base.lastName; this.bio = this.base.bio; this.username = this.base.username;
    this.field = field; this.error = ''; this.discard = false; this.confirmingUsername = false;
  }
  private async perform(action: () => Promise<void>): Promise<void> {
    if (this.acting || this.state.busy) return;
    this.acting = true; this.error = '';
    try { await action(); } catch (error) { if (this.active) this.error = (error as Error).message; }
    finally { if (this.active) this.acting = false; }
  }
  private save(): void {
    this.endInput();
    const base = this.base, field = this.field;
    if (!base) return;
    const draft: SelfProfileDraft = { firstName: this.firstName, lastName: this.lastName, bio: this.bio, username: this.username };
    this.perform(async () => { await this.profile!.save(field, draft, base); if (this.active) this.resetEditor(); });
  }
  private usernameState(): string {
    if (this.state.checkedUsername !== this.username.trim()) return '';
    const type = this.state.usernameStatus;
    return type === 'available' ? '当前可用，保存时会再次检查' : type === 'current' ? '这是当前基础用户名' : type === 'occupied' ? '此用户名已被占用' :
      type === 'purchasable' ? '这是可购买的收藏用户名，当前客户端不办理购买' : type === 'invalid' ? '此用户名无效' : type === 'remove' ? '将移除基础用户名' : type ? '暂时无法使用或检查此用户名' : '';
  }
  private canRemove(): boolean {
    return !!this.base && ![...this.base.activeUsernames, ...this.base.disabledUsernames].some(name => name.toLowerCase() !== this.base!.username.toLowerCase());
  }
  @Builder private overview(value: SelfProfileValue) {
    Column({ space: 14 }) {
      UserAvatar({ userId: value.userId, name: `${value.firstName} ${value.lastName}`.trim(), diameter: 72 })
      Text(`${value.firstName} ${value.lastName}`.trim()).id('profile-name').fontSize(22).fontWeight(FontWeight.Medium).width('100%')
      Button('编辑名字').id('profile-edit-name').width('100%').enabled(!this.state.busy && !this.acting).onClick(() => this.edit('name'))
      Divider()
      Text('个人简介').fontSize(14).fontColor('#78889C').width('100%')
      Text(value.bio || '尚未设置简介').id('profile-bio').fontSize(15).width('100%')
      Button('编辑简介').id('profile-edit-bio').width('100%').enabled(!this.state.busy && !this.acting && value.bioMax > 0).onClick(() => this.edit('bio'))
      if (!value.bioMax) { Text('简介长度限制暂不可用，请刷新重试').fontSize(12).fontColor('#A85D28').width('100%') }
      Divider()
      Text('基础用户名').fontSize(14).fontColor('#78889C').width('100%')
      Text(value.username ? `@${value.username}` : '尚未设置用户名').id('profile-username').fontSize(15).width('100%')
      Button('编辑用户名').id('profile-edit-username').width('100%').enabled(!this.state.busy && !this.acting).onClick(() => this.edit('username'))
      if (value.activeUsernames.length) { Text(`激活的用户名：${value.activeUsernames.map(name => `@${name}`).join('、')}`).id('profile-active-usernames').fontSize(12).fontColor('#78889C').width('100%') }
      if (value.disabledUsernames.length) { Text(`停用的用户名：${value.disabledUsernames.map(name => `@${name}`).join('、')}`).fontSize(12).fontColor('#78889C').width('100%') }
    }.padding(20).width('100%').attributeModifier(this.glass)
  }
  @Builder private editor() {
    Column({ space: 14 }) {
      Text(this.field === 'name' ? '编辑名字' : this.field === 'bio' ? '编辑简介' : '编辑基础用户名').fontSize(21).fontWeight(FontWeight.Medium).width('100%')
      if (this.field === 'name') {
        TextInput({ text: this.firstName, placeholder: '名字', controller: this.inputs[0] }).id('profile-first-name').maxLength(128)
          .enabled(!this.state.busy && !this.acting).onChange(value => this.firstName = value)
        TextInput({ text: this.lastName, placeholder: '姓氏（可留空）', controller: this.inputs[1] }).id('profile-last-name').maxLength(128)
          .enabled(!this.state.busy && !this.acting).onChange(value => this.lastName = value)
        Text('名字和姓氏各最多 64 字，姓氏可留空。').fontSize(12).fontColor('#78889C').width('100%')
      } else if (this.field === 'bio') {
        TextArea({ text: this.bio, placeholder: '个人简介', controller: this.bioInput }).id('profile-bio-input')
          .maxLength(Math.max(1, (this.base?.bioMax || 70) * 2)).height(140).enabled(!this.state.busy && !this.acting).onChange(value => this.bio = value)
        Text(`${Array.from(this.bio).length} / ${this.base?.bioMax || 0} 字 · 简介不能换行`).id('profile-bio-counter').fontSize(12).fontColor('#78889C').width('100%')
      } else {
        TextInput({ text: this.username, placeholder: 'username，不含 @', controller: this.inputs[2] }).id('profile-username-input').maxLength(32)
          .enabled(!this.state.busy && !this.acting).onChange(value => this.username = value)
        Text('5–32 位英文字母、数字或单下划线，以字母开头且末尾不是下划线。留空可申请移除基础用户名。')
          .fontSize(12).fontColor('#78889C').width('100%')
        if (!this.username.trim() && !this.canRemove()) { Text('仍有其他激活或停用用户名，当前接口无法完全移除基础用户名。').fontSize(12).fontColor('#A85D28').width('100%') }
        Button('检查可用性').id('profile-check-username').width('100%').enabled(!this.state.busy && !this.acting && !!this.username.trim())
          .onClick(() => { this.endInput(); this.perform(async () => { await this.profile!.checkUsername(this.username); }); })
        if (this.usernameState()) { Text(this.usernameState()).id('profile-username-status').fontSize(13).fontColor('#3E5878').width('100%') }
      }
      Button(this.field === 'name' ? '保存名字' : this.field === 'bio' ? '保存简介' : '核对用户名变更').id('profile-save').width('100%')
        .enabled(!this.state.busy && !this.acting && this.dirty() && (this.field !== 'username' || !!this.username.trim() || this.canRemove()))
        .onClick(() => { this.endInput(); if (this.field === 'username') this.confirmingUsername = true; else this.save(); })
    }.padding(20).width('100%').attributeModifier(this.glass)
  }
  @Builder private usernameConfirmation() {
    Column({ space: 14 }) {
      Text(this.username.trim() ? '确认更新用户名？' : '确认移除用户名？').id('profile-username-confirm-title').fontSize(21).fontWeight(FontWeight.Medium).width('100%')
      Text(this.base?.username ? `当前：@${this.base.username}` : '当前尚未设置基础用户名').fontSize(14).width('100%')
      Text(this.username.trim() ? `将更新为：@${this.username.trim()}` : '将移除基础用户名').id('profile-username-confirm-target').fontSize(15).width('100%')
      if (this.base?.username && this.base.username.toLowerCase() !== this.username.trim().toLowerCase()) { Text(`旧链接 https://t.me/${this.base.username} 将失效，其他人可能注册旧用户名。`).fontSize(13).fontColor('#A85D28').width('100%') }
      Text('保存时会重新核对当前资料与用户名可用性；不会修改其他激活或停用用户名。').fontSize(13).fontColor('#63758C').width('100%')
      Button('确认保存').id('profile-username-confirm-submit').width('100%').enabled(!this.state.busy && !this.acting).onClick(() => this.save())
      Button('返回编辑').id('profile-username-confirm-back').width('100%').enabled(!this.state.busy && !this.acting).onClick(() => this.back())
    }.padding(20).width('100%').attributeModifier(this.glass)
  }
  build() {
    Column({ space: 12 }) {
      Row() {
        Button('返回').id('profile-back').fontSize(14).backgroundColor(Color.Transparent).fontColor('#187CFF').enabled(!this.state.busy && !this.acting).onClick(() => this.back())
        Text('个人资料').fontSize(23).fontWeight(FontWeight.Bold).layoutWeight(1)
        if (this.field) { Button('完成输入').id('profile-end-input').fontSize(12).backgroundColor(Color.Transparent).fontColor('#187CFF').onClick(() => this.endInput()) }
        else { Button('刷新').id('profile-refresh').fontSize(13).backgroundColor(Color.Transparent).fontColor('#187CFF').enabled(!this.state.busy && !this.acting).onClick(() => this.perform(async () => { await this.profile!.refresh(); })) }
      }.width('100%')
      Text(this.demo ? '离线演示 · 资料和用户名均为合成，退出后重置' : '修改将同步到当前 Telegram 账号').id('profile-mode').fontSize(12).fontColor('#78889C').width('100%')
      if (this.state.busy) { Text('正在读取或保存资料…').fontSize(12).fontColor('#78889C').width('100%') }
      if (this.error || this.state.error) { Text(this.error || this.state.error).id('profile-error').fontSize(13).fontColor('#9F3E32').width('100%') }
      if (this.state.notice) { Text(this.state.notice).id('profile-notice').fontSize(13).fontColor('#187CFF').width('100%') }
      if (this.state.stale) { Text('资料可能已变更，保存时会重新核对；可返回刷新。').id('profile-stale').fontSize(12).fontColor('#A85D28').width('100%') }
      Scroll() {
        Column() {
          if (this.discard) {
            Column({ space: 14 }) {
              Text('放弃未保存的修改？').id('profile-discard-title').fontSize(21).width('100%')
              Button('继续编辑').id('profile-discard-keep').width('100%').onClick(() => this.discard = false)
              Button('放弃修改').id('profile-discard-confirm').width('100%').onClick(() => this.resetEditor())
            }.padding(20).width('100%').attributeModifier(this.glass)
          } else if (this.confirmingUsername) { this.usernameConfirmation() }
          else if (this.field) { this.editor() }
          else if (this.state.profile) { this.overview(this.state.profile) }
        }.width('100%').constraintSize({ maxWidth: 600 })
      }.layoutWeight(1).width('100%')
    }.padding({ left: 18, right: 18, top: 12, bottom: 12 }).width('100%').height('100%')
  }
}
