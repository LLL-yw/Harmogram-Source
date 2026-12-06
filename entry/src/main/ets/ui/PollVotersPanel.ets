import { PollVoters, PollVotersSnapshot, PollVoter, emptyPollVoters } from '../core/PollVoters';
import { AppSession } from '../platform/AppSession';
import { ContentScope } from '../core/ContentProtection';
import { GlassStyle } from './GlassStyle';

@Component
export struct PollVotersPanel {
  @Prop chatId: number = 0;
  @Prop messageId: number = 0;
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  onUser: (userId: number) => void = () => {};
  @State private state: PollVotersSnapshot = emptyPollVoters();
  @State private error: string = '';
  private actor: PollVoters | undefined;
  private scope: number = 0;
  private active: boolean = false;
  private unsubscribe: (() => void) | undefined;
  private content: ContentScope | undefined;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.actor = AppSession.current?.pollVoters;
    this.content = AppSession.content?.open(); this.content?.update([this.chatId]); this.onBackHandler(() => this.onClose());
    this.unsubscribe = this.actor?.subscribe(() => {
      if (!this.active) return;
      const next = this.actor!.snapshot(); if (!next.chatId) { this.onClose(); return; }
      if (next.scope === this.scope) this.state = next;
    }); this.load();
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); this.content?.close(); this.actor?.close(this.scope); this.onBackHandler(undefined); }
  private async load(): Promise<void> {
    if (this.state.busy || this.state.loading) return;
    try { this.error = ''; const work = this.actor?.open(this.chatId, this.messageId); this.scope = this.actor?.snapshot().scope || 0; this.state = this.actor?.snapshot() || emptyPollVoters(); await work; if (!this.actor) this.error = '连接不可用，请返回后重试'; }
    catch (_) { if (this.active) this.error = '投票者列表暂不可用，请返回后重试'; }
  }
  private async choose(index: number): Promise<void> { try { this.error = ''; await this.actor?.select(this.scope, index); } catch (_) { if (this.active) this.error = '选项已变化，请刷新'; } }
  private async more(): Promise<void> { try { this.error = ''; await this.actor?.more(this.scope); } catch (_) { if (this.active) this.error = '列表已变化，请刷新'; } }
  private async user(key: string): Promise<void> {
    const actor = this.actor, scope = this.scope; if (!actor) return;
    try { this.error = ''; const id = await actor.user(scope, key); if (this.active && this.scope === scope && AppSession.current?.pollVoters === actor) this.onUser(id); }
    catch (_) { if (this.active) this.error = '投票者来源已变化，请刷新后重试'; }
  }
  private date(value: number): string {
    if (!Number.isInteger(value) || value <= 0 || value > 2147483647) return '投票时间暂不可用';
    const date = new Date(value * 1000);
    return `投票时间：${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
  build() {
    Column({ space: 12 }) {
      Row({ space: 8 }) {
        Button('返回聊天').id('poll-voters-back').fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.onClose())
        Text('投票参与者').fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
        Button('刷新').id('poll-voters-refresh').fontSize(12).enabled(!this.state.loading && !this.state.busy).onClick(() => this.load())
      }.width('100%').padding(10).attributeModifier(this.glass)
      if (this.demo) { Text('离线演示 · 名单、票数和时间均为合成').id('poll-voters-demo').fontSize(11).fontColor('#A16E31').width('100%') }
      if (this.state.poll) {
        Column({ space: 8 }) {
          Text(this.state.poll.question).id('poll-voters-question').fontSize(17).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
          Text('公开投票 · 选择一个选项查看名单').fontSize(12).fontColor('#62758E').width('100%')
          Scroll() {
            Row({ space: 8 }) {
              ForEach(this.state.poll.order, (index: number) => {
                Button(this.state.poll?.options[index].text || '').id(`poll-voters-option-${index}`).fontSize(13).height(38)
                  .fontColor(this.state.selected === index ? Color.White : '#3677CC').backgroundColor(this.state.selected === index ? '#4B7EE4' : '#EDF4FD')
                  .enabled(this.state.permitted && !this.state.loading && !this.state.busy && !this.state.stale).onClick(() => this.choose(index))
              }, (index: number) => `${index}:${this.state.poll?.options[index].text}`)
            }
          }.scrollable(ScrollDirection.Horizontal).scrollBar(BarState.Off).width('100%')
        }.padding(14).width('100%').alignItems(HorizontalAlign.Start).attributeModifier(this.glass)
      }
      if (this.state.loading || this.state.busy) { LoadingProgress().width(28).height(28) }
      if (this.error || this.state.error) { Text(this.error || this.state.error).id('poll-voters-error').fontSize(13).fontColor('#B44739').width('100%') }
      if (this.state.selected >= 0 && !this.state.stale) {
        Text(`已加载 ${this.state.voters.length} 位 · 上次查询约 ${this.state.total} 位`).id('poll-voters-count').fontSize(12).fontColor('#62758E').width('100%')
        if (!this.state.busy && !this.state.voters.length) { Text('此选项暂无已加载的投票者').id('poll-voters-empty').fontSize(13).fontColor('#78889C') }
      }
      List({ space: 8 }) {
        ForEach(this.state.voters, (voter: PollVoter) => {
          ListItem() {
            Row({ space: 12 }) {
              Text(Array.from(voter.name)[0] || '·').fontSize(20).fontColor('#3677CC').width(42).height(42).textAlign(TextAlign.Center).backgroundColor('#E2EDFC').borderRadius(16)
              Column({ space: 4 }) {
                Text(voter.name).id(`poll-voter-name-${voter.key}`).fontSize(15).fontColor('#233650')
                if (voter.username) { Text(`@${voter.username}`).fontSize(11).fontColor('#62758E') }
                Text(voter.kind === 'chat' ? '聊天身份' : '用户').fontSize(10).fontColor('#78889C')
                Text(this.date(voter.date)).id(`poll-voter-date-${voter.key}`).fontSize(10).fontColor('#78889C')
              }.layoutWeight(1).alignItems(HorizontalAlign.Start)
              if (voter.kind === 'user') { Button('查看资料').id(`poll-voter-profile-${voter.key}`).fontSize(11).height(32).fontColor('#3677CC').backgroundColor('#EDF4FD').borderRadius(12)
                .enabled(!this.state.loading && !this.state.busy && this.state.permitted && !this.state.stale).onClick(() => this.user(voter.key)) }
            }.padding(14).width('100%').attributeModifier(this.glass).id(`poll-voter-${voter.key}`)
          }
        }, (voter: PollVoter) => `${voter.key}:${voter.name}:${voter.username}`)
      }.width('100%').layoutWeight(1)
      if (this.state.permitted && this.state.selected >= 0 && !this.state.stale && !this.state.exhausted && !this.state.limited) {
        Button('加载更多投票者').id('poll-voters-more').width('100%').enabled(!this.state.busy).onClick(() => this.more())
      }
      if (this.state.exhausted && !this.state.stale) { Text('本次查询已没有更多投票者').id('poll-voters-end').fontSize(11).fontColor('#78889C') }
      if (this.state.limited && !this.state.stale) { Text('本次达到查询上限，请刷新重新查询').id('poll-voters-limit').fontSize(11).fontColor('#78889C') }
    }.padding(14).width('100%').height('100%')
  }
}
