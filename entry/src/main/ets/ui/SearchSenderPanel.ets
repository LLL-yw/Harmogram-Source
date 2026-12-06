import { SearchSenderChoice, SearchSenders, SearchSendersSnapshot } from '../core/SearchSenders';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';
import { ContentScope } from '../core/ContentProtection';
@Component
export struct SearchSenderPanel {
  @Prop chatId: number = 0;
  onClose: () => void = () => {};
  onSelect: (choice: SearchSenderChoice) => void = () => {};
  @State private query: string = '';
  @State private error: string = '';
  @State private state: SearchSendersSnapshot = { scope: 0, chatId: 0, query: '', busy: false, items: [], error: '' };
  private input: TextInputController = new TextInputController();
  private active: boolean = false;
  private scope: number = 0;
  private unsubscribe: (() => void) | undefined;
  private choices: SearchSenders | undefined;
  private contentScope: ContentScope | undefined;
  private glass: GlassStyle = new GlassStyle(false, false, 24);
  aboutToAppear(): void {
    this.active = true; this.contentScope = AppSession.content?.open(); this.contentScope?.update([this.chatId]);
    this.choices = AppSession.current?.senderChoices;
    this.unsubscribe = this.choices?.subscribe(() => { if (this.active && this.choices) this.state = this.choices.snapshot(); });
    this.load();
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); this.contentScope?.close(); this.choices?.close(this.scope); }
  private async load(): Promise<void> {
    this.error = ''; this.input.stopEditing();
    const choices = this.choices;
    if (!choices) { this.error = '连接不可用'; return; }
    try { const work = choices.open(this.chatId, this.query); this.scope = choices.snapshot().scope; await work; }
    catch (_) { if (this.active) this.error = '无法读取发送者候选，请重试'; }
  }
  build() {
    Column({ space: 12 }) {
      Row() {
        Button('返回搜索').id('search-senders-back').backgroundColor(Color.Transparent).fontColor('#187CFF').onClick(() => this.onClose())
        Text('选择发送者').fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.width('100%')
      Column({ space: 10 }) {
        TextInput({ text: this.query, placeholder: '名称或用户名', controller: this.input }).id('search-senders-input').maxLength(64).enabled(!this.state.busy).onChange((value: string) => { this.query = value; }).onSubmit(() => this.load())
        Button(this.state.busy ? '读取中…' : '查找发送者').id('search-senders-submit').width('100%').enabled(!this.state.busy).onClick(() => this.load())
        Text('来自当前群成员和已加载消息的来源，最多显示 40 项；不代表全部历史发送者。频道只列出频道及已加载来源。').fontSize(11).fontColor('#718298').width('100%')
      }.padding(16).width('100%').attributeModifier(this.glass)
      if (this.error || this.state.error) { Text(this.error || this.state.error).id('search-senders-error').fontSize(12).fontColor('#B44739').width('100%') }
      if (this.state.busy) { LoadingProgress().width(32).height(32) }
      else if (!this.state.items.length) { Text('暂无匹配发送者').id('search-senders-empty').fontSize(13).fontColor('#718298') }
      List({ space: 10 }) {
        ForEach(this.state.items, (choice: SearchSenderChoice) => {
          ListItem() {
            Column({ space: 6 }) {
              Text(choice.name).fontSize(16).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%').maxLines(2)
              Text(choice.kind === 'chat' ? '频道或匿名聊天来源' : choice.username ? `@${choice.username}` : '用户').fontSize(12).fontColor('#718298').width('100%')
            }.padding(16).width('100%').attributeModifier(this.glass).id(`search-sender-${choice.kind}-${choice.id}`).onClick(() => { if (!this.state.busy) this.onSelect(choice); })
          }
        }, (choice: SearchSenderChoice) => `${choice.kind}:${choice.id}`)
      }.layoutWeight(1).width('100%')
    }.padding(14).width('100%').height('100%')
  }
}
