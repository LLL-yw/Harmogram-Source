import { BotInteractions, BotSnapshot, BotCommandChoice, BotButtonChoice, emptyBot } from '../core/BotInteractions';
import { ContentScope } from '../core/ContentProtection';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';

@Component
export struct BotInteractionsPanel {
  @Prop chatId: number = 0;
  @Prop messageId: number = 0;
  @Prop keyboard: boolean = false;
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onFilled: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: BotSnapshot = emptyBot();
  @State private revealed: boolean = false;
  @State private acting: boolean = false;
  @State private error: string = '';
  private actor: BotInteractions | undefined;
  private active: boolean = false;
  private loaded: boolean = false;
  private content: ContentScope | undefined;
  private unsubscribers: (() => void)[] = [];
  private glass: GlassStyle = new GlassStyle(false, false, 24);
  aboutToAppear(): void {
    this.active = true; this.actor = AppSession.current?.bots; this.content = AppSession.content?.open(); this.content?.update([0]);
    if (this.actor) this.unsubscribers.push(this.actor.subscribe(() => this.refresh()));
    this.unsubscribers.push(AppSession.privacy.subscribe(() => this.refresh())); this.onBackHandler(() => this.leave());
    this.refresh();
  }
  private leave(): void { this.active = false; this.actor?.close(); this.onClose(); }
  aboutToDisappear(): void { this.active = false; this.unsubscribers.forEach(fn => fn()); this.actor?.close(); this.content?.close(); this.onBackHandler(undefined); }
  private refresh(): void {
    if (!this.active) return;
    this.revealed = AppSession.visible && AppSession.current?.bots === this.actor && AppSession.privacy.snapshot().canRevealProtected;
    this.state = this.revealed ? this.actor?.snapshot() || emptyBot() : emptyBot();
    if (!this.revealed && this.actor?.snapshot().phase !== 'closed') this.actor?.suspend();
    if (this.revealed && !this.loaded && !this.state.busy) { this.loaded = true; this.load(); }
  }
  private async load(): Promise<void> {
    if (!this.actor || !this.revealed || this.acting || this.state.busy) return;
    this.acting = true; this.error = '';
    try { await this.actor.open(this.chatId, this.messageId, this.keyboard); } catch (_) { if (this.active) this.error = '机器人目录或按钮未确认，请刷新核对。此入口仅支持机器人私聊。'; }
    finally { if (this.active) { this.acting = false; this.refresh(); } }
  }
  private choose(key: number): void { try { this.actor?.choose(key); } catch (_) { this.error = '按钮暂不可用，请刷新'; } }
  private async confirm(): Promise<void> {
    if (!this.actor || !this.revealed || this.acting || this.state.busy) return;
    this.acting = true; this.error = '';
    try { await this.actor.confirm(); } catch (_) { if (this.active) this.error = '按钮结果未确认，请核对机器人消息；不要重复提交同一操作。'; }
    finally { if (this.active) { this.acting = false; this.refresh(); } }
  }
  private async fill(key: number, keyboard: boolean = false): Promise<void> {
    const actor = this.actor, service = AppSession.current;
    if (!actor || !service || !this.revealed || this.acting || this.state.busy) return;
    const scope = actor.snapshot().scope, before = service.composer.snapshot(); this.acting = true; this.error = '';
    try {
      const value = keyboard ? await actor.keyboardText(key) : await actor.command(key), after = service.composer.snapshot();
      if (!this.active || !this.revealed || actor.snapshot().scope !== scope || AppSession.current !== service || after.chatId !== this.chatId || before.chatId !== after.chatId || before.text !== after.text || before.replyId !== after.replyId || JSON.stringify(before.entities) !== JSON.stringify(after.entities) || before.editingId !== after.editingId || after.attachment) throw new Error();
      if (keyboard) service.composer.appendBotKeyboardText(value);
      else service.composer.appendBotCommand(value);
      this.onFilled(); this.leave();
    } catch (_) { if (this.active) this.error = '文字未填入，请核对草稿后刷新。'; }
    finally { if (this.active) { this.acting = false; this.refresh(); } }
  }
  build() {
    Column({ space: 12 }) {
      Row() {
        Button('返回').backgroundColor(Color.Transparent).fontColor('#187CFF').onClick(() => this.leave())
        Text(this.keyboard || this.state.keyboard ? '回复键盘' : this.messageId ? '机器人按钮' : '机器人命令').fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
        Button('刷新').enabled(!this.acting && !this.state.busy).fontSize(12).onClick(() => this.load())
      }.width('100%').padding(8).attributeModifier(this.glass)
      if (this.error) { Text(this.error).fontSize(13).fontColor('#B44739') }
      if (!this.revealed) { Text('窗口保护确认前保持隐藏').fontColor('#62758E') }
      else {
        Text(this.state.name).fontSize(15).fontColor('#41638C')
        if (this.demo) { Text('离线合成机器人，不向 Telegram 发送操作').fontSize(12).fontColor('#A16E31') }
        if (this.state.error) { Text(this.state.error).fontSize(12).fontColor('#B44739') }
        if (this.state.answer) { Text(`${this.state.alert ? '机器人提示：' : '机器人回复：'}${this.state.answer}`).fontSize(15).fontColor('#41638C') }
        if (this.state.externalLink) { Text('机器人返回了外部链接，请到原消息核对后处理。').fontSize(12).fontColor('#A16E31') }
        if (this.state.phase === 'ready' && !this.state.commands.length && !this.state.buttons.length) { Text(this.state.keyboard ? '机器人当前没有可用的回复键盘。' : '机器人未提供当前可用的命令或按钮。').fontSize(14).fontColor('#62758E') }
        if (this.state.phase === 'confirm') {
          Text(`向 ${this.state.name} 提交按钮操作：${this.state.selected}`).fontSize(16).fontColor('#233650')
          Row({ space: 10 }) {
            Button('取消').enabled(!this.acting && !this.state.busy).onClick(() => this.actor?.cancel())
            Button('确认操作').id('bot-button-confirm').enabled(!this.acting && !this.state.busy).onClick(() => this.confirm())
          }
        }
        Scroll() { Column({ space: 10 }) {
          ForEach(this.state.commands, (command: BotCommandChoice) => {
            Column({ space: 4 }) {
              Button(command.command ? `/${command.command}` : '不可用命令').fontSize(15).enabled(command.supported && !this.acting && !this.state.busy && this.state.phase === 'ready').onClick(() => this.fill(command.key))
              Text(command.description).fontSize(12).fontColor('#62758E')
              if (!command.supported) { Text('临时命令或此命令类型尚未支持').fontSize(11).fontColor('#A16E31') }
            }.padding(10).width('100%').attributeModifier(this.glass)
          }, (command: BotCommandChoice) => command.key.toString())
          ForEach(this.state.buttons, (button: BotButtonChoice) => {
            Column({ space: 4 }) {
              Button(button.label).enabled(button.supported && !this.acting && !this.state.busy && this.state.phase === 'ready').onClick(() => { if (button.kind === 'text') this.fill(button.key, true); else this.choose(button.key); })
              if (button.hint) { Text(button.hint).fontSize(11).fontColor('#A16E31') }
            }.padding(10).width('100%').attributeModifier(this.glass)
          }, (button: BotButtonChoice) => button.key.toString())
        }.width('100%') }.width('100%').layoutWeight(1)
        if (this.acting || this.state.busy) { LoadingProgress().width(30).height(30) }
        Text(this.keyboard || this.state.keyboard ? '选择文字会追加到草稿，核对后即可发送。' : this.messageId ? '按钮结果由机器人提供，请核对具体操作。' : '选择命令会保留原文字并填入输入框，由你确认发送。').fontSize(11).fontColor('#8996A7')
      }
    }.padding(14).width('100%').height('100%')
  }
}
