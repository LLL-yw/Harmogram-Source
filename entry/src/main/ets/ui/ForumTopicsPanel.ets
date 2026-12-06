import { ForumTopics, TopicRow, TopicsSnapshot, emptyTopics } from '../core/ForumTopics';
import { ContentScope } from '../core/ContentProtection';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';
import { ForumPanel } from './ForumPanel';
import { ForumTopicManagerPanel } from './ForumTopicManagerPanel';
import { avatarInitial } from '../core/UserIdentity';

@Component
export struct ForumTopicsPanel {
  @Prop chatId: number = 0;
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: TopicsSnapshot = emptyTopics();
  @State private query: string = '';
  @State private topicId: number = 0;
  @State private managementOpen: boolean = false;
  @State private managementTopicId: number = 0;
  private managementBack: (() => void) | undefined;
  @State private error: string = '';
  private topics: ForumTopics | undefined;
  private contentScope: ContentScope | undefined;
  private unsubscribe: (() => void) | undefined;
  private readerBack: (() => void) | undefined;
  private scope: number = 0;
  private active: boolean = false;
  private input: TextInputController = new TextInputController();
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.topics = AppSession.current?.topics;
    this.contentScope = AppSession.content?.open(); this.contentScope?.update([this.chatId]);
    this.onBackHandler(() => { if (this.managementOpen) this.managementBack?.(); else if (this.topicId) this.readerBack?.(); else if (!this.state.busy) this.onClose(); });
    this.unsubscribe = this.topics?.subscribe(() => { if (this.active) { const next = this.topics!.snapshot(); if (next.scope === this.scope) this.contentScope?.update([this.chatId].concat(next.rows.some((row: TopicRow) => !!row.lastMessageId && row.requiresPrivacy !== false) ? [0] : [])); this.state = next.scope === this.scope ? next : emptyTopics(); } });
    this.load(false);
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); this.contentScope?.close(); this.topics?.close(this.scope); this.onBackHandler(undefined); }
  private async load(more: boolean): Promise<void> {
    this.input.stopEditing(); this.error = '';
    try {
      if (!this.topics) throw new Error('连接不可用');
      const work = more ? this.topics.more(this.scope) : this.topics.open(this.chatId, this.query);
      this.scope = this.topics.snapshot().scope; this.state = this.topics.snapshot(); await work;
      if (this.active) this.state = this.topics.snapshot();
    } catch (_) { if (this.active) this.error = '暂时无法读取话题目录，请返回后重试'; }
  }
  build() {
    Column({ space: 12 }) {
      if (this.managementOpen) {
        ForumTopicManagerPanel({ chatId: this.chatId, topicId: this.managementTopicId, onClose: () => { this.managementOpen = false; this.load(false); },
          onBackHandler: (handler: (() => void) | undefined) => { this.managementBack = handler; } })
      } else if (this.topicId) {
        ForumPanel({ chatId: this.chatId, topicId: this.topicId, demo: this.demo, allowSend: true, onClose: () => { this.topicId = 0; if (this.state.stale) this.load(false); },
          onBackHandler: (handler: (() => void) | undefined) => { this.readerBack = handler; } })
      } else {
        Row({ space: 12 }) {
          Button('返回').id('topics-back').enabled(!this.state.busy).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.onClose())
          Column({ space: 4 }) {
            Text('论坛话题').id('topics-title').fontSize(22).fontWeight(FontWeight.Medium).fontColor('#233650')
            Text(this.demo ? '合成目录 · 话题浏览' : '目录与话题阅读').id('topics-scope').fontSize(12).fontColor('#718298')
          }.alignItems(HorizontalAlign.Start).layoutWeight(1)
        }.width('100%').padding(12).attributeModifier(this.glass)
        Row({ space: 8 }) {
          TextInput({ text: this.query, placeholder: '搜索话题名称', controller: this.input }).id('topics-query').maxLength(128).enabled(!this.state.busy)
            .layoutWeight(1).onChange((text: string) => { this.query = text; }).onSubmit(() => this.load(false))
          Button('搜索').id('topics-search').enabled(!this.state.busy).onClick(() => this.load(false))
          Button('清空').id('topics-clear').enabled(!this.state.busy).backgroundColor(Color.Transparent).fontColor('#187CFF').onClick(() => { this.query = ''; this.load(false); })
        }.width('100%')
        Row() {
          Text(`已显示 ${this.state.rows.length} 个话题`).id('topics-count').fontSize(12).fontColor('#718298').layoutWeight(1)
          Button('新建话题').id('topics-create').enabled(!this.state.busy).fontSize(12).backgroundColor(Color.Transparent).fontColor('#187CFF').onClick(() => { this.managementTopicId = 0; this.managementOpen = true; })
          Button('刷新目录').id('topics-refresh').enabled(!this.state.busy).fontSize(12).backgroundColor(Color.Transparent).fontColor('#187CFF').onClick(() => this.load(false))
        }.width('100%')
        if (this.state.stale) { Text('话题有更新，可刷新目录').id('topics-stale').fontSize(12).fontColor('#187CFF') }
        if (this.state.error || this.error) { Text(this.error || this.state.error).id('topics-error').fontSize(13).fontColor('#B44739') }
        if (this.state.busy) { LoadingProgress().width(28).height(28) }
        if (this.state.loaded && !this.state.rows.length) { Text('没有找到匹配话题').id('topics-empty').fontSize(14).fontColor('#718298') }
        List({ space: 10 }) {
          ForEach(this.state.rows, (row: TopicRow) => {
            ListItem() {
              Row({ space: 4 }) {
              Row({ space: 12 }) {
                Text(avatarInitial(row.name)).fontSize(22).fontColor(Color.White).width(46).height(46).textAlign(TextAlign.Center).borderRadius(16).backgroundColor('#7DA7DF')
                Column({ space: 7 }) {
                  Row({ space: 7 }) {
                    Text(row.name).id(`topics-name-${row.id}`).fontSize(16).fontWeight(FontWeight.Medium).fontColor('#233650').maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis }).layoutWeight(1)
                    if (row.pinned) { Text('置顶').id(`topics-pinned-${row.id}`).fontSize(11).fontColor('#718298') }
                    if (row.unread > 0) { Text(row.unread > 99 ? '99+' : `${row.unread}`).id(`topics-unread-${row.id}`).fontSize(11).fontColor(Color.White).padding(4).borderRadius(8).backgroundColor('#187CFF') }
                  }.width('100%')
                  Text(row.hidden ? '已隐藏' : row.closed ? '已关闭 · 仍可阅读' : row.preview).id(`topics-preview-${row.id}`).fontSize(12).fontColor('#718298').maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis }).width('100%')
                }.layoutWeight(1).alignItems(HorizontalAlign.Start)
              }.id(`topics-row-${row.id}`).layoutWeight(1).padding(15)
                .onClick(() => { if (!this.state.busy && this.state.rows.some((item: TopicRow) => item.id === row.id)) this.topicId = row.id; })
                Button('管理').id(`topics-manage-${row.id}`).fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.busy)
                  .onClick(() => { this.managementTopicId = row.id; this.managementOpen = true; })
              }.width('100%').padding({ right: 8 }).borderRadius(22).backgroundColor('#CFFFFFFF')
            }
          }, (row: TopicRow) => `${row.id}:${row.name}:${row.preview}:${row.unread}:${row.closed}:${row.hidden}:${row.order}`)
        }.width('100%').layoutWeight(1)
        Button(this.state.limited ? '已达到 200 个话题窗口上限' : this.state.exhausted ? '话题已加载完' : '加载更多话题').id('topics-more')
          .enabled(this.state.loaded && !this.state.busy && !this.state.exhausted && !this.state.limited).onClick(() => this.load(true))
      }
    }.width('100%').height('100%').padding(12)
  }
}
