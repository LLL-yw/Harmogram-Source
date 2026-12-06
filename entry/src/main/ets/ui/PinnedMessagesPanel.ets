import { MessageSummary } from '../core/Models';
import { MessagePins } from '../core/MessagePins';
import { SearchSnapshot } from '../core/MessageSearch';
import { emptySearchOptions } from '../core/SearchOptions';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';

@Component
export struct PinnedMessagesPanel {
  @Prop chatId: number = 0;
  @Prop chatTitle: string = '';
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onSelect: (message: MessageSummary) => Promise<void> = async () => {};
  onBusyChange: (busy: boolean) => void = () => {};
  @State private state: SearchSnapshot = { query: '', chatId: 0, busy: false, started: false, exhausted: false, limited: false, total: 0, results: [], error: '', options: emptySearchOptions() };
  @State private opening: boolean = false;
  @State private error: string = '';
  private pins: MessagePins | undefined = undefined;
  private unsubscribe: (() => void) | undefined = undefined;
  private active: boolean = false;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.pins = AppSession.current?.messagePins;
    this.unsubscribe = this.pins?.subscribe(() => { if (this.active) this.state = this.pins!.listSnapshot(); });
    this.load(false);
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); this.pins?.clearList(); }
  private async load(more: boolean): Promise<void> {
    this.error = '';
    try {
      if (!this.pins) throw new Error('连接已关闭');
      if (more) await this.pins.more(); else await this.pins.openList(this.chatId);
      if (this.active) this.state = this.pins.listSnapshot();
    } catch (_) { if (this.active) this.error = '置顶列表读取失败，请重试'; }
  }
  private async open(message: MessageSummary): Promise<void> {
    if (this.opening) return;
    this.opening = true; this.error = ''; this.onBusyChange(true);
    try { await this.onSelect(message); }
    catch (_) { if (this.active) this.error = '无法定位此消息，它可能已删除或取消置顶'; }
    finally { if (this.active) { this.opening = false; this.onBusyChange(false); } }
  }
  build() {
    Column({ space: 10 }) {
      Row({ space: 8 }) {
        Button('返回聊天').id('pinned-list-back').fontSize(13).enabled(!this.opening).onClick(() => this.onClose())
        Text('置顶消息').fontSize(19).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
        Button('刷新').id('pinned-list-refresh').fontSize(13).enabled(!this.state.busy && !this.opening).onClick(() => this.load(false))
      }.width('100%').padding(12).attributeModifier(this.glass)
      Text(this.chatTitle).fontSize(14).fontColor('#62758E').width('100%').maxLines(1)
      if (this.demo) { Text('离线演示 · 置顶数据为合成').fontSize(11).fontColor('#B87923').width('100%') }
      Text(`已加载 ${this.state.results.length} 条 · 上次查询共 ${this.state.total} 条`).id('pinned-list-count').fontSize(12).fontColor('#718298').width('100%')
      if (this.error || this.state.error) { Text(this.error || this.state.error).id('pinned-list-error').fontSize(13).fontColor('#B44739').width('100%') }
      if (!this.state.busy && !this.state.results.length) { Text('暂无已加载的置顶消息').id('pinned-list-empty').fontColor('#8996A7').fontSize(14).padding(18) }
      List({ space: 8 }) {
        ForEach(this.state.results, (message: MessageSummary) => {
          ListItem() {
            Column({ space: 6 }) {
              Text(message.text || '媒体置顶消息').fontSize(15).fontColor('#233650').maxLines(3).width('100%').textOverflow({ overflow: TextOverflow.Ellipsis })
              Text(new Date(message.date * 1000).toLocaleString()).fontSize(11).fontColor('#8996A7').width('100%')
              Button('查看原消息').id(`pinned-result-${message.id}`).fontSize(12).enabled(!this.opening).onClick(() => this.open(message))
            }.width('100%').padding(14).backgroundColor('#A6FFFFFF').borderRadius(18)
          }
        }, (message: MessageSummary) => `${message.chatId}:${message.id}`)
      }.layoutWeight(1).width('100%')
      if (this.state.busy) { LoadingProgress().height(28).width(28) }
      if (!this.state.exhausted && !this.state.limited && this.state.started) {
        Button('加载更多置顶').id('pinned-list-more').enabled(!this.state.busy && !this.opening).onClick(() => this.load(true))
      }
      if (this.state.limited) { Text('已加载达到 200 条，返回聊天或刷新列表可重新查询').fontSize(11).fontColor('#8996A7') }
    }.padding(14).width('100%').height('100%')
  }
}
