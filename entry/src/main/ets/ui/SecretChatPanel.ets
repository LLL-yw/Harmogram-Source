import { ChatSummary } from '../core/Models';
import { SecretChats, SecretInfo } from '../core/SecretChats';
import { ContentScope } from '../core/ContentProtection';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';

@Component
export struct SecretChatPanel {
  @Prop chatId: number = 0;
  @Prop userId: number = 0;
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onCreated: (chat: ChatSummary) => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private info: SecretInfo | undefined = undefined;
  @State private busy: boolean = false;
  @State private revealed: boolean = false;
  @State private stale: boolean = false;
  @State private confirm: string = '';
  @State private error: string = '';
  @State private ttl: number = 0;
  private actor: SecretChats | undefined;
  private active: boolean = false;
  private content: ContentScope | undefined;
  private unsubscribers: (() => void)[] = [];
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.actor = AppSession.current?.secretChats;
    this.content = AppSession.content?.open(); this.content?.update(this.chatId ? [this.chatId] : [0]);
    this.unsubscribers = [AppSession.privacy.subscribe(() => this.refresh())];
    if (this.actor) this.unsubscribers.push(this.actor.subscribe(() => this.refresh()));
    this.onBackHandler(() => { if (!this.busy) { if (this.confirm) this.confirm = ''; else this.onClose(); } });
    this.refresh(); if (this.chatId) this.perform('read');
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribers.forEach(fn => fn()); this.content?.close(); this.info = undefined; this.onBackHandler(undefined); }
  private current(): boolean { return this.active && AppSession.visible && AppSession.current?.secretChats === this.actor && AppSession.current?.auth.state === 'authorizationStateReady'; }
  private refresh(): void {
    if (!this.active) return;
    this.revealed = this.current() && AppSession.privacy.snapshot().canRevealProtected;
    if (this.info?.state === 'secretChatStateReady' && !this.actor?.canSend(this.info.chatId) && !this.busy) this.stale = true;
    if (!this.current()) { this.info = undefined; this.confirm = ''; }
  }
  private async perform(action: string): Promise<void> {
    const actor = this.actor;
    if (!actor || this.busy || !this.current() || action !== 'read' && !this.revealed) return;
    this.busy = true; this.error = ''; this.confirm = '';
    try {
      if (action === 'create') {
        const chat = await actor.create(this.userId, () => this.current());
        if (this.current()) this.onCreated(chat);
      } else {
        const info = action === 'read' ? await actor.inspect(this.chatId, () => this.current()) : this.info ? await actor.change(this.info, action === 'close' ? null : this.ttl, () => this.current()) : undefined;
        if (this.current()) { this.info = info; this.ttl = info?.ttl || 0; this.stale = false; }
      }
    } catch (_) { if (this.active) { this.stale = true; this.info = undefined; this.error = '秘密聊天操作未完成，请刷新或检查已有会话；创建结果不明时不要重复发起。'; } }
    finally { if (this.active) { this.busy = false; this.refresh(); } }
  }
  private label(): string { return this.info?.state === 'secretChatStateReady' ? '秘密聊天已就绪' : this.info?.state === 'secretChatStatePending' ? '等待对方上线完成握手' : this.info?.state === 'secretChatStateClosed' ? '秘密聊天已结束' : '读取秘密聊天状态'; }
  build() {
    Column({ space: 14 }) {
      Row() {
        Button('返回').enabled(!this.busy).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.onClose())
        Text(this.chatId ? '秘密聊天与密钥' : '发起秘密聊天').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.width('100%').padding(12).attributeModifier(this.glass)
      Scroll() {
        Column({ space: 16 }) {
          if (this.demo) { Text('离线合成演示 · 不进行真实密钥协商').fontSize(13).fontColor('#A16E31').width('100%') }
          if (this.error) { Text(this.error).fontSize(14).fontColor('#B44739').width('100%') }
          if (this.busy) { LoadingProgress().width(30).height(30) }
          if (!this.revealed) { Text('窗口保护确认前，秘密聊天资料保持隐藏。').fontSize(14).fontColor('#718298') }
          else if (!this.chatId) {
            Text('秘密聊天属于当前设备的本地会话，不随云端聊天同步到其他设备。请通过可信渠道与对方核对密钥指纹。').fontSize(15).fontColor('#62758E').width('100%')
            Text('此版本先提供文字消息与自动销毁设置，一次性媒体仍待独立验收。').fontSize(13).fontColor('#718298').width('100%')
            if (this.confirm === 'create') {
              Text('确认向该用户发起新的秘密聊天？').fontSize(16).fontColor('#233650')
              Button('确认发起').id('secret-create-confirm').width('100%').enabled(!this.busy).onClick(() => this.perform('create'))
            } else { Button('发起秘密聊天…').id('secret-create').width('100%').enabled(!this.busy && !this.stale).onClick(() => { this.confirm = 'create'; }) }
          } else {
            Text(this.label()).id('secret-state').fontSize(20).fontColor('#233650').width('100%')
            if (this.info?.fingerprint) {
              Text('与对方设备显示的 32 组十六进制数字逐一核对，一致后再交流敏感信息。').fontSize(14).fontColor('#62758E').width('100%')
              Text(this.info.fingerprint).id('secret-fingerprint').fontFamily('monospace').fontSize(18).fontColor('#233650').wordBreak(WordBreak.BREAK_WORD).width('100%')
            }
            if (this.stale) { Text('状态或密钥有变化，请刷新核对。').fontSize(13).fontColor('#A16E31') }
            if (this.info?.state === 'secretChatStateReady' && !this.stale) {
              Text(`新消息自动销毁：${this.info.ttl ? this.info.ttl + ' 秒' : '关闭'}`).fontSize(15).fontColor('#62758E').width('100%')
              Row({ space: 6 }) {
                Button('关闭').enabled(!this.busy).onClick(() => { this.ttl = 0; this.confirm = 'ttl'; })
                Button('15秒').enabled(!this.busy).onClick(() => { this.ttl = 15; this.confirm = 'ttl'; })
                Button('1分钟').enabled(!this.busy).onClick(() => { this.ttl = 60; this.confirm = 'ttl'; })
                Button('1天').enabled(!this.busy).onClick(() => { this.ttl = 86400; this.confirm = 'ttl'; })
              }.width('100%')
              Text('设置由 Telegram 处理，作用于后续消息；本页不模拟删除已读消息。').fontSize(12).fontColor('#718298').width('100%')
              Button('结束秘密聊天…').id('secret-close').width('100%').enabled(!this.busy).fontColor('#B44739').backgroundColor('#FCECE9').onClick(() => { this.confirm = 'close'; })
            }
            if (this.confirm === 'ttl' || this.confirm === 'close') {
              Text(this.confirm === 'close' ? '结束后不能继续收发，本操作不主动删除聊天历史。' : `确认将新消息自动销毁改为${this.ttl ? this.ttl + ' 秒' : '关闭'}？`).fontSize(14).fontColor('#62758E').width('100%')
              Button('确认修改').id('secret-change-confirm').width('100%').enabled(!this.busy).onClick(() => this.perform(this.confirm))
            }
            Button('刷新秘密聊天状态').id('secret-refresh').width('100%').enabled(!this.busy).onClick(() => this.perform('read'))
          }
          if (this.confirm) { Button('取消').enabled(!this.busy).backgroundColor(Color.Transparent).fontColor('#187CFF').onClick(() => { this.confirm = ''; }) }
        }.width('100%').padding(18).attributeModifier(this.glass)
      }.width('100%').layoutWeight(1)
    }.padding(12).constraintSize({ maxWidth: 680 }).width('100%').height('100%')
  }
}
