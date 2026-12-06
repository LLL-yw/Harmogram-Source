import { ChatSummary, MessageSummary } from '../core/Models';
import { SearchSnapshot } from '../core/MessageSearch';
import { DiscoverySnapshot, DiscoveredChat } from '../core/ChatDiscovery';
import { emptySearchOptions, searchDate } from '../core/SearchOptions';
import { TelegramService } from '../core/TelegramService';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';
import { SocialPanel } from './SocialPanel';
import { ContentScope, messageSources } from '../core/ContentProtection';
import { SearchChatHeading } from './SearchChatHeading';
import { SearchSenderChoice } from '../core/SearchSenders';
import { SearchSenderPanel } from './SearchSenderPanel';

interface SearchRow { message: MessageSummary; title: string; }
@Component
export struct SearchPanel {
  @Prop chatId: number = 0;
  @Prop chatTitle: string = '';
  @Prop forumTopicId: number = 0;
  @Prop topicTitle: string = '';
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onSelect: (message: MessageSummary) => Promise<void> = async () => {};
  onOpenChat: (chat: ChatSummary, notice: string) => Promise<void> = async () => {};
  onBusyChange: (busy: boolean) => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  private childBack: (() => void) | undefined;
  @State private query: string = '';
  @State private scope: number = 0;
  @State private opening: boolean = false;
  @State private error: string = '';
  @State private rows: SearchRow[] = [];
  @State private mode: string = 'messages';
  @State private kind: string = 'all';
  @State private chatType: string = 'all';
  @State private startDate: string = '';
  @State private endDate: string = '';
  @State private expanded: boolean = false;
  @State private previewId: number = 0;
  @State private senderPicker: boolean = false;
  @State private sender: SearchSenderChoice | undefined = undefined;
  @State private discovery: DiscoverySnapshot = { query: '', busy: false, started: false, results: [], error: '' };
  @State private state: SearchSnapshot = { query: '', chatId: 0, busy: false, started: false, exhausted: false, limited: false, total: 0, results: [], error: '', options: emptySearchOptions() };
  private service: TelegramService | undefined = undefined;
  private active: boolean = false;
  private contentScope: ContentScope | undefined;
  private unsubscribe: (() => void) | undefined = undefined;
  private storeUnsubscribe: (() => void) | undefined = undefined;
  private discoveryUnsubscribe: (() => void) | undefined = undefined;
  private input: TextInputController = new TextInputController();
  private startInput: TextInputController = new TextInputController();
  private endInput: TextInputController = new TextInputController();
  private glass: GlassStyle = new GlassStyle(false, false, 24);
  private identityPass: number = 0;
  aboutToAppear(): void {
    this.active = true; this.scope = this.chatId; this.service = AppSession.current;
    this.contentScope = AppSession.content?.open(); this.contentScope?.update(this.chatId ? [this.chatId] : []);
    this.onBackHandler(() => { if (this.opening) return; if (this.senderPicker) this.senderPicker = false; else if (this.previewId) this.childBack?.(); else this.onClose(); });
    this.service?.search.clear();
    this.service?.discovery.clear();
    this.unsubscribe = this.service?.search.subscribe(() => this.refresh());
    this.storeUnsubscribe = this.service?.store.subscribe(() => this.refresh());
    this.discoveryUnsubscribe = this.service?.discovery.subscribe(() => this.refresh());
  }
  aboutToDisappear(): void {
    this.active = false; this.unsubscribe?.(); this.storeUnsubscribe?.(); this.discoveryUnsubscribe?.();
    this.contentScope?.close();
    this.onBackHandler(undefined);
    this.service?.search.clear(); this.service?.discovery.clear();
    ++this.identityPass; this.service?.searchIdentities.cancel();
  }
  private refresh(): void {
    if (!this.active || !this.service) return;
    const next = this.service.search.snapshot();
    this.contentScope?.update(messageSources(next.results).concat(this.chatId ? [this.chatId] : []));
    this.state = next;
    this.discovery = this.service.discovery.snapshot();
    this.discovery.results.forEach(row => { row.chat = this.service?.store.getChat(row.chat.id) || row.chat; });
    this.rows = this.state.results.map((message: MessageSummary): SearchRow => {
      return { message, title: this.service?.store.getChat(message.chatId)?.title || `会话 ${message.chatId}` };
    });
  }
  private async search(more: boolean): Promise<void> {
    if (!this.service || this.opening) return;
    const pass = ++this.identityPass;
    const current = (): boolean => this.active && pass === this.identityPass;
    this.error = ''; this.finishEditing();
    try {
      if (this.mode === 'chats') { await this.service.discovery.search(this.query); if (current()) await this.service.searchIdentities.hydrate(this.service.discovery.snapshot().results.map(row => row.chat.id), current); this.refresh(); return; }
      if (more) await this.service.search.more();
      else await this.service.search.search(this.query, this.scope, { kind: this.kind, chatType: this.chatType,
        minDate: searchDate(this.startDate), maxDate: searchDate(this.endDate, true), sender: this.sender ? { kind: this.sender.kind, id: this.sender.id } : undefined, forumTopicId: this.forumTopicId || undefined });
      const ids = Array.from(new Set(this.service.search.snapshot().results.map(message => message.chatId)));
      for (let index = 0; index < ids.length && current(); index += 4) {
        await Promise.all(ids.slice(index, index + 4).map(id => this.service!.searchChat(id).catch(() => undefined)));
      }
      if (current()) await this.service.searchIdentities.hydrate(ids, current);
      this.refresh();
    } catch (error) { if (this.active) this.error = (error as Error).message || '搜索失败'; }
  }
  private async open(message: MessageSummary): Promise<void> {
    if (this.opening) return;
    this.opening = true; this.onBusyChange(true); this.error = '';
    try { await this.onSelect(message); }
    catch (_) { if (this.active) this.error = '无法定位这条消息，它可能已删除或当前连接不可用'; }
    finally { if (this.active) { this.opening = false; this.onBusyChange(false); } }
  }
  private invalidate(): void { ++this.identityPass; this.service?.searchIdentities.cancel(); this.error = ''; this.service?.search.clear(); this.service?.discovery.clear(); }
  private finishEditing(): void { this.input.stopEditing(); this.startInput.stopEditing(); this.endInput.stopEditing(); }
  private reset(): void {
    this.query = ''; this.kind = 'all'; this.chatType = 'all'; this.startDate = ''; this.endDate = ''; this.sender = undefined; this.senderPicker = false; this.invalidate();
  }
  private async openChat(row: DiscoveredChat): Promise<void> {
    if (this.opening) return;
    if (row.source === 'public') { this.input.stopEditing(); this.previewId = row.chat.id; return; }
    await this.openDiscoveredChat(row.chat);
  }
  private async openDiscoveredChat(chat: ChatSummary, notice: string = ''): Promise<void> {
    if (this.opening) return;
    this.opening = true; this.onBusyChange(true); this.error = '';
    try { await this.onOpenChat(chat, notice); }
    catch (_) { if (this.active) this.error = '无法打开聊天，请检查连接后重试'; }
    finally { if (this.active) { this.opening = false; this.onBusyChange(false); } }
  }
  private chatLabel(chat: ChatSummary): string {
    return chat.kind === 'channel' ? '频道' : chat.kind === 'private' ? '用户' : chat.kind === 'secret' ? '秘密聊天' : '群聊';
  }
  @Builder private filters() {
    Row({ space: 8 }) {
      Text('消息类型').fontSize(12).fontColor('#718298')
      Select([{ value: '全部消息' }, { value: '图片' }, { value: '视频' }, { value: '音乐' }, { value: '文件' }, { value: '链接' }, { value: '语音' }, { value: '动图' }])
        .id('search-kind').selected(['all', 'photo', 'video', 'audio', 'document', 'url', 'voice', 'animation'].indexOf(this.kind))
        .value(['全部消息', '图片', '视频', '音乐', '文件', '链接', '语音', '动图'][['all', 'photo', 'video', 'audio', 'document', 'url', 'voice', 'animation'].indexOf(this.kind)])
        .layoutWeight(1).onSelect((index: number) => {
          const kind = ['all', 'photo', 'video', 'audio', 'document', 'url', 'voice', 'animation'][index];
          if (kind !== this.kind) { this.kind = kind; this.invalidate(); }
        })
      if (!this.scope) {
        Button(this.expanded ? '收起' : '更多筛选').id('search-expand-filters').fontSize(12).enabled(!this.opening)
          .onClick(() => { this.expanded = !this.expanded; this.input.stopEditing(); })
      }
    }.width('100%').enabled(!this.opening)
    if (this.scope) {
      Row({ space: 8 }) {
        Button(this.sender ? '更换发送者' : '选择发送者').id('search-select-sender').fontSize(12).enabled(!this.opening).onClick(() => { this.finishEditing(); this.senderPicker = true; })
        Text(this.sender ? `来自：${this.sender.name}` : '所有发送者').id('search-sender-label').fontSize(12).fontColor('#597CA8').layoutWeight(1).maxLines(2)
        if (this.sender) { Button('移除').id('search-clear-sender').fontSize(12).backgroundColor(Color.Transparent).fontColor('#718298').enabled(!this.opening).onClick(() => { this.sender = undefined; this.invalidate(); }) }
      }.width('100%')
    }
    if (!this.scope && this.expanded) {
      Row({ space: 8 }) {
        Text('聊天类型').fontSize(12).fontColor('#718298')
        Select([{ value: '所有聊天' }, { value: '私聊' }, { value: '群聊' }, { value: '频道' }]).id('search-chat-type')
          .selected(['all', 'private', 'group', 'channel'].indexOf(this.chatType))
          .value(['所有聊天', '私聊', '群聊', '频道'][['all', 'private', 'group', 'channel'].indexOf(this.chatType)])
          .layoutWeight(1).onSelect((index: number) => {
            const kind = ['all', 'private', 'group', 'channel'][index];
            if (kind !== this.chatType) { this.chatType = kind; this.invalidate(); }
          })
      }.width('100%')
      Row({ space: 8 }) {
        TextInput({ text: this.startDate, placeholder: '开始 YYYY-MM-DD', controller: this.startInput }).id('search-start-date').maxLength(10).layoutWeight(1)
          .onChange((value: string) => { if (value !== this.startDate) { this.startDate = value; this.invalidate(); } })
        TextInput({ text: this.endDate, placeholder: '结束 YYYY-MM-DD', controller: this.endInput }).id('search-end-date').maxLength(10).layoutWeight(1)
          .onChange((value: string) => { if (value !== this.endDate) { this.endDate = value; this.invalidate(); } })
      }.width('100%')
      Text('日期按设备时区，包含结束当天；可留空。').fontSize(11).fontColor('#718298').width('100%')
    }
  }
  build() {
    if (this.senderPicker) {
      SearchSenderPanel({ chatId: this.scope, onClose: () => { this.senderPicker = false; }, onSelect: (choice: SearchSenderChoice) => { this.sender = choice; this.senderPicker = false; this.invalidate(); } })
    } else if (this.previewId) {
      SocialPanel({ mode: 'discovery', chatId: this.previewId, demo: this.demo,
        onBackHandler: (handler: (() => void) | undefined) => { this.childBack = handler; },
        onClose: () => { this.previewId = 0; this.onBusyChange(false); this.refresh(); },
        onBusyChange: (value: boolean) => this.onBusyChange(value),
        onChat: (chat: ChatSummary, notice: string) => { this.previewId = 0; this.openDiscoveredChat(chat, notice); }
      })
    } else {
    Column({ space: 12 }) {
      Row() {
        Button('返回').id('search-back').enabled(!this.opening).backgroundColor(Color.Transparent).fontColor('#187CFF').onClick(() => this.onClose())
        Text('搜索').fontSize(23).fontWeight(FontWeight.Bold).layoutWeight(1)
        if (this.demo) { Text('离线演示').fontSize(12).fontColor('#B87923') }
      }.width('100%')
      if (!this.forumTopicId) {
      Row({ space: 10 }) {
        Button('消息').id('search-mode-messages').layoutWeight(1).backgroundColor(this.mode === 'messages' ? '#187CFF' : '#7B91AA')
          .onClick(() => { this.mode = 'messages'; this.reset(); })
        Button('用户 / 群 / 频道').id('search-mode-chats').layoutWeight(1).backgroundColor(this.mode === 'chats' ? '#187CFF' : '#7B91AA')
          .onClick(() => { this.mode = 'chats'; this.reset(); })
      }.width('100%').enabled(!this.opening)
      }
      Column({ space: 10 }) {
        Text(this.forumTopicId ? `当前话题：${this.topicTitle}` : this.mode === 'chats' ? '已有聊天与公开搜索' : this.scope ? `当前聊天：${this.chatTitle}` : '所有聊天的消息')
          .id('search-scope').fontSize(13).fontColor('#718298').width('100%')
        TextInput({ text: this.query, placeholder: this.mode === 'chats' ? '名称或 @用户名' : '关键词，按类型或发送者搜索时可留空', controller: this.input })
          .id('message-search-input').maxLength(this.mode === 'chats' ? 128 : 256).enabled(!this.opening)
          .onChange((value: string) => { if (value !== this.query) { this.query = value; this.invalidate(); } }).onSubmit(() => this.search(false))
        if (this.mode === 'messages') { this.filters() }
        Row({ space: 10 }) {
          Button('搜索').id('message-search-submit').enabled((!!this.query.trim() || (this.mode === 'messages' && (this.kind !== 'all' || !!this.sender))) && !this.opening)
            .layoutWeight(1).onClick(() => this.search(false))
          Button('清空').id('message-search-clear').enabled(!this.opening).fontSize(12)
            .onClick(() => this.reset())
          if (this.chatId && this.mode === 'messages' && !this.forumTopicId) {
            Button(this.scope ? '搜索全部聊天' : '只搜当前聊天').id('search-toggle-scope').enabled(!this.opening)
              .onClick(() => { this.scope = this.scope ? 0 : this.chatId; this.sender = undefined; this.senderPicker = false; this.chatType = 'all'; this.startDate = ''; this.endDate = ''; this.expanded = false; this.invalidate(); })
          }
        }.width('100%')
      }.padding(16).width('100%').attributeModifier(this.glass)
      if (this.mode === 'chats') {
        if (this.error || this.discovery.error) { Text(this.error || this.discovery.error).id('discovery-error').fontSize(13).fontColor('#B44739').width('100%') }
        Text(this.discovery.busy ? '正在查找聊天…' : this.discovery.started ? `${this.discovery.results.length} 个聊天` : '查找名称或用户名。公开结果先查看资料，再确认添加或加入。')
          .id('discovery-count').fontSize(13).fontColor('#718298').width('100%')
        if (this.discovery.started && !this.discovery.busy && !this.discovery.results.length && !this.discovery.error) {
          Text('没有找到匹配聊天').id('discovery-empty').fontColor('#718298')
        }
        List({ space: 10 }) {
          ForEach(this.discovery.results, (row: DiscoveredChat) => {
            ListItem() {
              Column({ space: 7 }) {
                SearchChatHeading({ chatId: row.chat.id, title: row.chat.title })
                Text(`${row.source === 'known' ? '已有聊天' : '公开搜索'} · ${this.chatLabel(row.chat)}`).fontSize(12).fontColor('#718298').width('100%')
              }.padding(16).width('100%').backgroundColor('#EFFFFFFF').borderRadius(18)
                .id(`discovery-result-${row.chat.id}`).onClick(() => this.openChat(row))
            }
          }, (row: DiscoveredChat) => `${row.chat.id}:${row.chat.title}:${row.chat.kind}:${row.source}`)
        }.layoutWeight(1).width('100%')
      } else {
      if (this.error || this.state.error) { Text(this.error || this.state.error).id('message-search-error').fontSize(13).fontColor('#B44739').width('100%') }
      if (this.state.started) {
        Text(`${this.rows.length} 条已加载 · 服务器报告 ${this.state.total} 条${this.state.busy ? ' · 搜索中…' : ''}`)
          .id('message-search-count').fontSize(12).fontColor('#718298').width('100%')
        if (!this.state.busy && !this.rows.length && !this.state.error) { Text('没有找到匹配消息').id('message-search-empty').fontColor('#718298') }
      } else { Text('搜索消息内容，点击结果跳转到聊天中的原消息。').fontSize(13).fontColor('#718298') }
      List({ space: 10 }) {
        ForEach(this.rows, (row: SearchRow) => {
          ListItem() {
            Column({ space: 7 }) {
              SearchChatHeading({ chatId: row.message.chatId, title: row.title })
              Text(row.message.text).fontSize(14).maxLines(3).textOverflow({ overflow: TextOverflow.Ellipsis }).width('100%')
              if (row.message.unsupported) { Text(`${row.message.unsupported.title} · ${row.message.unsupported.description}`).fontSize(11).fontColor('#718298').maxLines(2).width('100%') }
              if (row.message.poll) { Text(row.message.poll.closed === true ? '投票已结束' : row.message.poll.resultsVisible ? '投票结果可见' : '投票结果尚未公开').fontSize(11).fontColor('#62758E') }
              Text(new Date(row.message.date * 1000).toLocaleString()).fontSize(11).fontColor('#718298').width('100%')
            }.padding(14).width('100%').backgroundColor('#EFFFFFFF').borderRadius(18)
              .id(`search-result-${row.message.chatId}-${row.message.id}`).onClick(() => this.open(row.message))
          }
        }, (row: SearchRow) => `${row.message.chatId}:${row.message.id}:${row.title}:${row.message.text}:${JSON.stringify(row.message.poll || null)}:${JSON.stringify(row.message.unsupported || null)}`)
      }.layoutWeight(1).width('100%')
      if (this.state.started && !this.state.exhausted && !this.state.limited) {
        Button(this.state.busy ? '搜索中…' : this.state.error ? '重试加载' : '加载更多结果').id('search-more')
          .enabled(!this.state.busy && !this.opening).onClick(() => this.search(true))
      }
      if (this.state.limited) { Text('本次最多保留 200 条结果，请缩小搜索范围。').fontSize(12).fontColor('#718298') }
      }
    }.padding(14).width('100%').height('100%')
    }
  }
}
