import { TdObject } from '../core/Models';
import { textRuns, TextRun } from '../core/TextStyles';

@Component
export struct StyledText {
  @Prop lineLimit: number = 2147483647;
  @Prop text: string = '';
  @Prop entities: TdObject[] = [];
  @Prop textId: string = '';
  @Prop maxWidth: number = 260;
  @Prop pointSize: number = 16;
  build() {
    Text() {
      ForEach(textRuns(this.text, this.entities), (run: TextRun) => {
        Span(run.text).fontWeight(run.bold ? FontWeight.Bold : FontWeight.Normal).fontStyle(run.italic ? FontStyle.Italic : FontStyle.Normal)
          .fontFamily(run.mono ? 'monospace' : '')
          .decoration({ type: run.strike ? TextDecorationType.LineThrough : run.underline ? TextDecorationType.Underline : TextDecorationType.None })
      }, (run: TextRun) => `${run.start}:${run.end}:${run.bold}:${run.italic}:${run.underline}:${run.strike}:${run.mono}:${run.text}`)
    }.fontSize(this.pointSize).fontWeight(FontWeight.Normal).fontStyle(FontStyle.Normal).decoration({ type: TextDecorationType.None })
      .fontColor('#12243C').constraintSize({ maxWidth: this.maxWidth }).wordBreak(WordBreak.BREAK_WORD)
      .maxLines(this.lineLimit).textOverflow({ overflow: TextOverflow.Ellipsis })
      .copyOption(CopyOptions.None).id(this.textId).accessibilityText(this.text)
  }
}
