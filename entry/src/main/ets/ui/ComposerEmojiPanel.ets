import { EmojiChoice, emojiGroups, localEmojis, searchEmojiKeywords } from '../core/EmojiPicker';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';

@Component
export struct ComposerEmojiPanel {
  @Prop localOnly: boolean = false;
  @Prop chatId: number = 0;
  onPick: (emoji: string) => void = () => {};
  onClose: () => void = () => {};
  @State private query: string = '';
  @State private group: number = 0;
  @State private choices: EmojiChoice[] = localEmojis();
  @State private busy: boolean = false;
  @State private error: string = '';
  private revision: number = 0;
  private glass: GlassStyle = new GlassStyle(false, false, 18);
  aboutToDisappear(): void { ++this.revision; }
  private filter(query: string, group: number): void {
    ++this.revision; this.busy = false; this.error = '';
    this.query = query; this.group = group; this.choices = localEmojis(query, group);
  }
  private async search(): Promise<void> {
    const service = AppSession.current;
    if (this.localOnly || !service || this.busy || !this.query.trim() || !AppSession.visible || service.composer.snapshot().chatId !== this.chatId) return;
    const revision = ++this.revision;
    this.busy = true; this.error = '';
    try {
      const choices = await searchEmojiKeywords(service.client, this.query);
      if (revision === this.revision && AppSession.visible && service === AppSession.current && service.composer.snapshot().chatId === this.chatId) this.choices = choices;
    } catch (_) {
      if (revision === this.revision) this.error = '词库暂不可用，仍可选择本地表情。';
    } finally { if (revision === this.revision) this.busy = false; }
  }
  build() {
    Column({ space: 6 }) {
      Row({ space: 6 }) {
        TextInput({ text: this.query, placeholder: '搜索表情，如「笑」或 cat' }).id('emoji-query').layoutWeight(1).height(36).maxLength(64)
          .onChange((query: string) => this.filter(query, this.group)).onSubmit(() => { if (!this.busy) this.search(); })
        if (!this.localOnly) { Button('词库搜索').id('emoji-search').height(32).fontSize(12).enabled(!!this.query.trim() && !this.busy).onClick(() => this.search()) }
        Button('收起').height(32).fontSize(12).backgroundColor(Color.Transparent).fontColor('#41638C').onClick(() => this.onClose())
      }.width('100%')
      if (!this.query.trim()) {
        Row({ space: 6 }) {
          ForEach(emojiGroups, (name: string, index: number) => {
            Button(name).height(28).fontSize(12).layoutWeight(1).fontColor(this.group === index ? Color.White : '#41638C')
              .backgroundColor(this.group === index ? '#4B7EE4' : '#E8EFF8').onClick(() => this.filter('', index))
          }, (name: string) => name)
        }.width('100%')
      }
      if (this.error) { Text(this.error).fontSize(12).fontColor('#A16E31') }
      if (this.busy) { LoadingProgress().width(20).height(20) }
      if (!this.choices.length && !this.busy) { Text('没有匹配的表情').fontSize(13).fontColor('#62758E') }
      if (this.choices.length) {
        Grid() {
          ForEach(this.choices, (choice: EmojiChoice) => {
            GridItem() {
              Button(choice.emoji).width('100%').height(36).fontSize(23).padding(0).backgroundColor(Color.Transparent)
                .accessibilityText(choice.label + ' ' + choice.emoji).onClick(() => this.onPick(choice.emoji))
            }
          }, (choice: EmojiChoice) => choice.emoji)
        }.columnsTemplate('1fr 1fr 1fr 1fr 1fr 1fr').height(80).width('100%')
      }
    }.width('100%').padding(10).attributeModifier(this.glass)
  }
}
