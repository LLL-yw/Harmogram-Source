import { MessageReactions, ReactionMenuSnapshot } from '../core/MessageReactions';
import { ReactionChoice } from '../core/ReactionModels';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';
import { ReactionMembers, ReactionMembersSnapshot, ReactionMember } from '../core/ReactionMembers';
@Component
export struct ReactionPanel {
  @Prop chatId: number = 0;
  @Prop messageId: number = 0;
  @Prop demo: boolean = false;
  @Prop startWithMembers: boolean = false;
  @Prop filterEmoji: string = '';
  onClose: () => void = () => {};
  onSelect: (emoji: string, chosen: boolean) => Promise<void> = async () => {};
  onBusyChange: (busy: boolean) => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: ReactionMenuSnapshot = { chatId: 0, messageId: 0, busy: false, choices: [], selected: [], allowed: false, areTags: false, canGetMembers: false, hint: '', error: '' };
  @State private membersShown: boolean = false;
  @State private members: ReactionMembersSnapshot = { chatId: 0, messageId: 0, emoji: '', busy: false, ready: false, exhausted: false, limited: false, total: 0, members: [], error: '' };
  @State private opening: boolean = false;
  @State private error: string = '';
  private reactions: MessageReactions | undefined = undefined;
  private unsubscribe: (() => void) | undefined = undefined;
  private memberSource: ReactionMembers | undefined = undefined;
  private unsubscribeMembers: (() => void) | undefined = undefined;
  private active: boolean = false;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.reactions = AppSession.current?.reactions;
    this.memberSource = AppSession.current?.reactionMembers; this.onBackHandler(() => this.back());
    this.unsubscribe = this.reactions?.subscribe(() => { if (this.active) this.state = this.reactions!.snapshot(); });
    this.unsubscribeMembers = this.memberSource?.subscribe(() => { if (this.active) this.members = this.memberSource!.snapshot(); });
    if (this.startWithMembers) this.showMembers(this.filterEmoji); else this.load();
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); this.unsubscribeMembers?.(); this.reactions?.clear(); this.memberSource?.clear(); this.onBackHandler(undefined); }
  private back(): void { if (this.opening) return; if (this.membersShown) { this.membersShown = false; this.memberSource?.clear(); this.load(); } else this.onClose(); }
  private async showMembers(emoji: string = ''): Promise<void> { this.membersShown = true; this.error = ''; try { await this.memberSource?.open(this.chatId, this.messageId, emoji); } catch (_) { if (this.active) this.error = '回应成员读取失败'; } }
  private async load(): Promise<void> { this.error = ''; try { await this.reactions?.open(this.chatId, this.messageId); } catch (_) { if (this.active) this.error = '无法读取可用回应'; } }
  private async choose(emoji: string): Promise<void> {
    if (this.opening) return; this.opening = true; this.error = ''; this.onBusyChange(true);
    try { await this.onSelect(emoji, !this.state.selected.includes(emoji)); this.onClose(); }
    catch (error) { if (this.active) this.error = (error as Error).message; }
    finally { if (this.active) { this.opening = false; this.onBusyChange(false); } }
  }
  build() {
    Column({ space: 12 }) {
      Row({ space: 8 }) {
        Button(this.membersShown ? '返回表情' : '返回聊天').id('reaction-panel-back').fontSize(13).enabled(!this.opening).onClick(() => this.back())
        Text(this.membersShown ? '回应成员' : '表情回应').fontSize(18).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
        if (!this.membersShown && this.state.canGetMembers && !this.state.areTags) { Button('回应成员').id('reaction-members-open').fontSize(12).enabled(!this.opening && !this.state.busy).onClick(() => this.showMembers()) }
        Button('刷新').id('reaction-panel-refresh').fontSize(13).enabled(!this.opening && !(this.membersShown ? this.members.busy : this.state.busy))
          .onClick(() => { if (this.membersShown) this.showMembers(this.members.emoji); else this.load(); })
      }.width('100%').padding(12).attributeModifier(this.glass)
      if (this.demo) { Text('离线演示 · 回应数据为合成').fontSize(11).fontColor('#B87923').width('100%') }
      if (this.membersShown) {
        Text(this.members.emoji ? `${this.members.emoji} 的回应成员` : '所有回应成员').id('reaction-members-filter').fontSize(14).fontColor('#62758E').width('100%')
        Text(`已加载 ${this.members.members.length} 条 · 上次查询共 ${this.members.total} 条`).id('reaction-members-count').fontSize(12).fontColor('#62758E').width('100%')
        if (this.members.error || this.error) { Text(this.members.error || this.error).id('reaction-members-error').fontSize(13).fontColor('#B44739').width('100%') }
        if (this.members.busy) { LoadingProgress().width(28).height(28) }
        if (this.members.ready && !this.members.busy && !this.members.members.length) { Text('暂无已加载的回应成员').id('reaction-members-empty').fontSize(14).fontColor('#8996A7') }
        List({ space: 8 }) {
          ForEach(this.members.members, (member: ReactionMember, index: number) => {
            ListItem() { Row({ space: 10 }) {
              Text(member.emoji).fontSize(24)
              Column({ space: 4 }) {
                Text(member.name).fontSize(15).fontColor('#233650')
                if (member.username) { Text(`@${member.username}`).fontSize(11).fontColor('#62758E') }
              }.layoutWeight(1).alignItems(HorizontalAlign.Start)
            }.id(`reaction-member-${index}`).padding(14).width('100%').backgroundColor('#A6FFFFFF').borderRadius(18) }
          }, (member: ReactionMember) => member.key)
        }.layoutWeight(1).width('100%')
        if (this.members.ready && !this.members.exhausted && !this.members.limited) { Button('加载更多成员').id('reaction-members-more').enabled(!this.members.busy).onClick(() => this.memberSource?.more()) }
        if (this.members.limited) { Text('本次已加载达到 200 条，请刷新重新查询').fontSize(11).fontColor('#8996A7') }
      } else {
      Text('选择普通表情；再次选择已选表情可取消。').fontSize(13).fontColor('#62758E').width('100%')
      if (this.state.hint) { Text(this.state.hint).id('reaction-unavailable').fontSize(13).fontColor('#B87923').width('100%') }
      if (this.error || this.state.error) { Text(this.error || this.state.error).id('reaction-error').fontSize(13).fontColor('#B44739').width('100%') }
      if (this.state.busy) { LoadingProgress().width(28).height(28) }
      if (!this.state.busy && !this.state.choices.length) { Text('暂无可用的普通表情').id('reaction-empty').fontSize(14).fontColor('#8996A7') }
      Grid() {
        ForEach(this.state.choices, (choice: ReactionChoice, index: number) => {
          GridItem() {
            Column({ space: 4 }) {
              Button(choice.emoji).id(`reaction-option-${index}`).fontSize(24).width('100%').height(48)
                .backgroundColor(this.state.selected.includes(choice.emoji) ? '#A6B9D8FC' : '#BFFFFFFF')
                .enabled(!this.opening && !this.state.busy && !this.state.areTags && (this.state.selected.includes(choice.emoji) || this.state.allowed && !choice.premium))
                .onClick(() => this.choose(choice.emoji))
              Text(this.state.selected.includes(choice.emoji) ? '已选' : choice.premium ? 'Premium' : '').fontSize(10).height(15).fontColor('#62758E')
            }.width('100%')
          }
        }, (choice: ReactionChoice) => choice.emoji)
      }.columnsTemplate('1fr 1fr 1fr 1fr').columnsGap(8).rowsGap(12).layoutWeight(1).width('100%')
      }
    }.padding(14).height('100%').width('100%')
  }
}
