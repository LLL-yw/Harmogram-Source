import { PollVoting, PollVoteSnapshot, emptyPollVote } from '../core/PollVoting';
import { pollStatus } from '../core/PollModels';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';
import { ContentScope } from '../core/ContentProtection';

@Component
export struct PollVotePanel {
  @Prop chatId: number = 0;
  @Prop messageId: number = 0;
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: PollVoteSnapshot = emptyPollVote();
  @State private localError: string = '';
  private actor: PollVoting | undefined;
  private scope: number = 0;
  private active: boolean = false;
  private unsubscribe: (() => void) | undefined;
  private content: ContentScope | undefined;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.actor = AppSession.current?.pollVoting;
    this.content = AppSession.content?.open(); this.content?.update([this.chatId]);
    this.onBackHandler(() => { if (!this.state.busy) this.onClose(); });
    this.unsubscribe = this.actor?.subscribe(() => {
      if (!this.active) return;
      const next = this.actor!.snapshot();
      if (!next.chatId) { this.onClose(); return; }
      if (next.scope === this.scope) this.state = next;
    });
    this.load();
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); this.content?.close(); this.actor?.close(this.scope); this.onBackHandler(undefined); }
  private async load(): Promise<void> {
    if (this.state.busy || this.state.loading) return;
    try { this.localError = ''; const work = this.actor?.open(this.chatId, this.messageId); this.scope = this.actor?.snapshot().scope || 0; this.state = this.actor?.snapshot() || emptyPollVote(); await work; if (!this.actor) this.localError = '连接不可用，请返回后重试'; }
    catch (_) { if (this.active) this.localError = '投票暂时不可用，请返回后重试'; }
  }
  private select(index: number): void { try { this.actor?.select(this.scope, index); this.localError = ''; } catch (_) { this.localError = '选择未能修改，请刷新后重新核对'; } }
  private retract(): void { try { this.actor?.retract(this.scope); this.localError = ''; } catch (_) { this.localError = '当前不能撤回此投票'; } }
  private async confirm(): Promise<void> { try { this.localError = ''; await this.actor?.confirm(this.scope); } catch (_) { if (this.active) this.localError = '请刷新投票后重新核对'; } }
  private changed(): boolean {
    const current = this.state.poll?.options.filter(option => option.chosen).map(option => option.index) || [];
    return current.length !== this.state.selected.length || current.some((value: number, index: number) => value !== this.state.selected[index]);
  }
  build() {
    Column({ space: 14 }) {
      Row() {
        Button('返回聊天').id('poll-vote-back').enabled(!this.state.busy).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.onClose())
        Text(this.state.poll?.kind === 'quiz' ? '确认测验答案' : '确认投票选择').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.width('100%').padding(10).attributeModifier(this.glass)
      Scroll() {
        Column({ space: 14 }) {
          if (this.demo) { Text('离线演示 · 仅修改合成投票，不发送到Telegram').id('poll-vote-demo').fontSize(12).fontColor('#A16E31').width('100%') }
          if (this.state.loading) { LoadingProgress().width(32).height(32) }
          if (this.state.poll) {
            Text(this.state.poll.question).id('poll-vote-question').fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
            Text(pollStatus(this.state.poll)).id('poll-vote-status').fontSize(12).fontColor('#62758E').width('100%')
            if (this.state.poll.anonymous === false) { Text('这是公开投票，你的选择可能被其他参与者看到。').id('poll-vote-public-warning').fontSize(13).fontColor('#A16E31').padding(12).width('100%').backgroundColor('#FFF1DC').borderRadius(12) }
            if (this.state.poll.kind === 'quiz') { Text(this.state.poll.revoting ? `${this.state.poll.multiple ? '这是多选测验，' : ''}允许修改或撤回选择，仅在确认后生效。结果与正确答案是否公开以返回状态为准。` : this.state.poll.multiple ? '这是多选测验，请核对全部选择。提交后不能改票或撤回。' : '测验提交后不能改票或撤回，请核对选择。').id('poll-vote-quiz-warning').fontSize(13).fontColor('#A16E31').padding(12).width('100%').backgroundColor('#FFF1DC').borderRadius(12) }
            ForEach(this.state.poll.order, (index: number) => {
              Button(`${this.state.selected.includes(index) ? '✓' : this.state.poll?.multiple ? '□' : '○'} ${this.state.poll?.options[index].text || ''}`)
                .id(`poll-vote-option-${index}`).width('100%').fontSize(15).fontColor('#233650').backgroundColor(this.state.selected.includes(index) ? '#CDE0FB' : '#EEF4FC')
                .enabled(this.state.canSubmit && !this.state.busy && !this.state.loading && !this.state.stale && this.state.status === 'ready').onClick(() => this.select(index))
            }, (index: number) => `${index}:${this.state.selected.includes(index)}:${this.state.poll?.options[index].text}`)
            if (this.state.canSubmit && this.state.poll.revoting && this.state.poll.options.some(option => option.chosen)) { Button('撤回全部选择').id('poll-vote-retract').width('100%').fontColor('#B44739').backgroundColor('#FFF0EB').enabled(!this.state.busy && !this.state.loading && this.state.status === 'ready').onClick(() => this.retract()) }
            Text(this.state.selected.length ? `${this.state.status === 'accepted' ? '已确认' : this.changed() ? '待确认' : '当前选择'}：${this.state.selected.map((index: number) => this.state.poll?.options[index].text || '').join('、')}` : this.state.status === 'accepted' ? '已确认：未选择任何选项。' : this.state.poll.options.some(option => option.chosen) ? '待撤回全部选择，需要确认后生效。' : '请选择选项；确认前不会提交。').id('poll-vote-selection').fontSize(13).fontColor('#62758E').width('100%')
            if (this.state.status === 'accepted') { Text(this.state.poll.kind === 'quiz' ? this.state.poll.revoting ? '测验选择已回读确认' : '测验答案已回读确认' : '投票选择已回读确认').id('poll-vote-accepted').fontSize(16).fontColor('#317D54').width('100%') }
            if (this.state.status === 'accepted' && this.state.poll.kind === 'quiz') { Text(this.state.poll.revoting ? this.state.selected.length ? '选择已回读确认，可刷新后再次修改或撤回；结果公开状态以返回数据为准。' : '已回读确认撤回。请返回聊天查看当前结果公开状态。' : '答案已提交，请返回聊天查看已公开的测验结果。').id('poll-vote-quiz-result-hint').fontSize(13).fontColor('#62758E').width('100%') }
            Button(this.state.busy ? '正在检查并确认…' : this.state.selected.length || !this.state.poll.options.some(option => option.chosen) ? '确认提交选择' : '确认撤回投票').id('poll-vote-confirm').width('100%')
              .enabled(this.state.canSubmit && !this.state.stale && !this.state.busy && !this.state.loading && this.state.status === 'ready' && this.changed()).onClick(() => this.confirm())
          }
          if (this.state.error || this.localError) { Text(this.localError || this.state.error).id('poll-vote-error').fontSize(13).fontColor('#B44739').width('100%') }
          Button('刷新投票').id('poll-vote-refresh').width('100%').enabled(!this.state.busy && !this.state.loading).onClick(() => this.load())
          Text('刷新会重新读取并重置本页尚未提交的选择。').fontSize(11).fontColor('#718298').width('100%')
        }.padding(16).width('100%').alignItems(HorizontalAlign.Start).attributeModifier(this.glass)
      }.width('100%').layoutWeight(1)
    }.padding(14).width('100%').height('100%')
  }
}
