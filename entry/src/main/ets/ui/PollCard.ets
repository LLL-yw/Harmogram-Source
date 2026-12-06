import { PollSummary, PollOption, pollStatus, pollCanPrepare, pollCanViewVoters, pollReadOnlyText } from '../core/PollModels';

@Component
export struct PollCard {
  @Prop poll: PollSummary = { id: '', question: '', options: [], order: [], orderKnown: false, kind: 'unknown', resultsVisible: false, restriction: '', closeDate: 0, explanation: '', flagsKnown: false };
  @Prop sourceKey: string = '';
  @Prop maxWidth: number = 280;
  @Prop canInteract: boolean = false;
  onVote: () => void = () => {};
  onVoters: () => void = () => {};
  @Builder private option(index: number) {
    Column({ space: 5 }) {
      Row({ space: 6 }) {
        Text(this.poll.options[index].chosen ? '✓' : this.poll.multiple ? '□' : '○').fontSize(16).fontColor('#3677CC')
        Text(this.poll.options[index].text).id(`poll-option-${this.sourceKey}-${index}`).fontSize(14).fontColor('#233650').layoutWeight(1)
        if (this.poll.options[index].correct) { Text('正确').fontSize(11).fontColor('#317D54') }
      }.width('100%')
      if (this.poll.options[index].hasMedia) { Text('包含媒体选项').fontSize(11).fontColor('#718298') }
      if (this.poll.options[index].pending) { Text('正在提交选项').fontSize(11).fontColor('#62758E') }
      if (this.poll.resultsVisible) {
        Row() {
          Text(this.poll.options[index].voters === undefined ? '票数暂不可用' : `${this.poll.options[index].voters} 票`).fontSize(11).fontColor('#62758E').layoutWeight(1)
          Text(this.poll.options[index].percentage === undefined ? '比例暂不可用' : `${this.poll.options[index].percentage}%`).id(`poll-percent-${this.sourceKey}-${index}`).fontSize(11).fontColor('#3677CC')
        }.width('100%')
        if (this.poll.options[index].percentage !== undefined) { Progress({ value: this.poll.options[index].percentage, total: 100, type: ProgressType.Linear }).height(5).color('#6D9DDF').backgroundColor('#DDE8F5').width('100%') }
      }
    }.width('100%').padding(10).backgroundColor(this.poll.options[index].chosen ? '#DCEBFD' : '#F0F5FB').borderRadius(12)
  }
  build() {
    Column({ space: 10 }) {
      Text(this.poll.question).id(`poll-question-${this.sourceKey}`).fontSize(16).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
      Text(pollStatus(this.poll)).id(`poll-status-${this.sourceKey}`).fontSize(11).fontColor('#62758E').width('100%')
      ForEach(this.poll.order, (index: number) => { this.option(index) }, (index: number) => `${index}:${JSON.stringify(this.poll.options[index])}`)
      if (!this.poll.resultsVisible) { Text('结果尚未公开').id(`poll-results-hidden-${this.sourceKey}`).fontSize(12).fontColor('#62758E').width('100%') }
      if (!this.poll.orderKnown) { Text('选项顺序暂无法确认').fontSize(11).fontColor('#A16E31').width('100%') }
      if (this.poll.explanation) { Text(`解析：${this.poll.explanation}`).id(`poll-explanation-${this.sourceKey}`).fontSize(12).fontColor('#486586').width('100%') }
      Text(this.poll.totalVoters === undefined ? '参与人数暂不可用' : `${this.poll.totalVoters} 人参与`).id(`poll-total-${this.sourceKey}`).fontSize(11).fontColor('#718298').width('100%')
      if (this.canInteract && pollCanViewVoters(this.poll)) {
        Button('查看投票者').id(`poll-voters-open-${this.sourceKey}`).width('100%').fontSize(13).fontColor('#3677CC').backgroundColor('#E8F1FF').onClick(() => this.onVoters())
      }
      if (this.canInteract && pollCanPrepare(this.poll)) {
        Button(this.poll.kind === 'quiz' ? this.poll.options.some(option => option.chosen) ? '修改测验答案' : '回答测验' : '参与投票').id(`poll-open-${this.sourceKey}`).width('100%').fontSize(13).onClick(() => this.onVote())
      } else { Text(pollReadOnlyText(this.poll, this.canInteract)).id(`poll-readonly-${this.sourceKey}`).fontSize(11).fontColor('#718298').width('100%') }
    }.width(Math.max(80, this.maxWidth)).alignItems(HorizontalAlign.Start).id(`poll-card-${this.sourceKey}`)
  }
}
