import { TdObject } from '../core/Models';
import { textRuns, TextRun } from '../core/TextStyles';
import { messageTextParts, MessageTextPart } from '../core/BlockQuote';
import { StyledText } from './StyledText';

@Component
export struct MessageText {
  @Prop @Watch('retainQuoteExpansion') text: string = '';
  @Prop @Watch('retainQuoteExpansion') entities: TdObject[] = [];
  @Prop @Watch('retainQuoteExpansion') textId: string = '';
  @Prop maxWidth: number = 260;
  @Prop pointSize: number = 16;
  @State private expandedQuotes: string[] = [];
  private quoteKey(part: MessageTextPart): string { return JSON.stringify([this.textId, part.start, part.end, part.text]); }
  private retainQuoteExpansion(): void {
    const keys = messageTextParts(this.text, this.entities).filter(part => part.expandable === true).map(part => this.quoteKey(part));
    const retained = this.expandedQuotes.filter(value => keys.includes(value));
    if (retained.length !== this.expandedQuotes.length) this.expandedQuotes = retained;
  }
  private isExpanded(part: MessageTextPart): boolean { return this.expandedQuotes.includes(this.quoteKey(part)); }
  private toggleQuote(part: MessageTextPart): void {
    const key = this.quoteKey(part);
    this.expandedQuotes = this.expandedQuotes.includes(key) ? this.expandedQuotes.filter(value => value !== key) : this.expandedQuotes.slice(-15).concat([key]);
  }
  private hasExpandable(): boolean { return messageTextParts(this.text, this.entities).some(part => part.expandable === true); }
  build() {
    if (messageTextParts(this.text, this.entities).some((part: MessageTextPart) => part.kind !== 'plain')) {
      Column({ space: 4 }) {
        ForEach(messageTextParts(this.text, this.entities), (part: MessageTextPart) => {
          if (part.kind === 'code') {
            Column({ space: 5 }) {
              Text(part.language || '代码块').id(`${this.textId}-code-language-${part.start}`).fontSize(11).fontColor('#62758E')
              Text(part.text).id(`${this.textId}-code-body-${part.start}`).fontFamily('monospace').fontSize(this.pointSize).fontColor('#12243C')
                .wordBreak(WordBreak.BREAK_WORD).copyOption(CopyOptions.None).constraintSize({ maxWidth: Math.max(40, this.maxWidth - 20) })
            }.alignItems(HorizontalAlign.Start).padding(10).backgroundColor('#EAF1F8').borderRadius(10).border({ width: 1, color: '#D7E3EF' })
          } else if (part.kind === 'quote') {
            Column({ space: 5 }) {
              Text('引用').id(`${this.textId}-quote-label-${part.start}`).fontSize(11).fontColor('#3677CC')
              StyledText({ text: part.text, entities: part.entities, textId: `${this.textId}-quote-body-${part.start}`, maxWidth: Math.max(40, this.maxWidth - 28), pointSize: this.pointSize,
                lineLimit: part.expandable && !this.isExpanded(part) ? 3 : 2147483647 })
              if (part.expandable) {
                Button(this.isExpanded(part) ? '收起引用' : '展开引用').id(`${this.textId}-quote-toggle-${part.start}`).height(32).fontSize(12)
                  .fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.toggleQuote(part))
              }
            }.alignItems(HorizontalAlign.Start).padding({ left: 12, right: 10, top: 8, bottom: 10 }).backgroundColor('#EAF2FF').borderRadius(10)
              .border({ width: { left: 3 }, color: '#6B9BDB' }).constraintSize({ maxWidth: this.maxWidth }).id(`${this.textId}-quote-${part.start}`)
          } else { StyledText({ text: part.text, entities: part.entities, textId: `${this.textId}-part-${part.start}`, maxWidth: this.maxWidth, pointSize: this.pointSize }) }
        }, (part: MessageTextPart) => `${part.start}:${part.end}:${part.kind}:${part.expandable}:${part.language}:${part.text}:${JSON.stringify(part.entities)}`)
      }.alignItems(HorizontalAlign.Start).constraintSize({ maxWidth: this.maxWidth }).id(this.textId).accessibilityGroup(!this.hasExpandable()).accessibilityText(this.hasExpandable() ? '' : this.text)
    } else {
      Text() {
        ForEach(textRuns(this.text, this.entities), (run: TextRun) => {
          Span(run.text).fontWeight(run.bold ? FontWeight.Bold : FontWeight.Normal).fontStyle(run.italic ? FontStyle.Italic : FontStyle.Normal)
            .fontFamily(run.mono ? 'monospace' : '')
            .decoration({ type: run.strike ? TextDecorationType.LineThrough : run.underline ? TextDecorationType.Underline : TextDecorationType.None })
        }, (run: TextRun) => `${run.start}:${run.end}:${run.bold}:${run.italic}:${run.underline}:${run.strike}:${run.mono}:${run.text}`)
      }.fontSize(this.pointSize).fontWeight(FontWeight.Normal).fontStyle(FontStyle.Normal).decoration({ type: TextDecorationType.None })
        .fontColor('#12243C').constraintSize({ maxWidth: this.maxWidth }).wordBreak(WordBreak.BREAK_WORD)
        .copyOption(CopyOptions.None).id(this.textId).accessibilityText(this.text)
    }
  }
}
