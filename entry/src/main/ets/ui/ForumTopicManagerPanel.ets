import { ForumTopicManager, TopicManagerSnapshot, TopicOperation, emptyTopicManager } from '../core/ForumTopicManager';
import { AppSession } from '../platform/AppSession';
import { ContentScope } from '../core/ContentProtection';
import { GlassStyle } from './GlassStyle';
@Component
export struct ForumTopicManagerPanel {
  @Prop chatId: number = 0;
  @Prop topicId: number = 0;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: TopicManagerSnapshot = emptyTopicManager();
  @State private pending: TopicOperation | '' = '';
  @State private localError: string = '';
  private manager: ForumTopicManager | undefined;
  private scope: number = 0;
  private active: boolean = false;
  private unsubscribe: (() => void) | undefined;
  private contentScope: ContentScope | undefined;
  private input: TextInputController = new TextInputController();
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.manager = AppSession.current?.topicManager;
    this.contentScope = AppSession.content?.open(); this.contentScope?.update([this.chatId]);
    this.onBackHandler(() => { if (!this.state.busy) this.onClose(); });
    this.unsubscribe = this.manager?.subscribe(() => { if (this.active) { const next = this.manager!.snapshot(); this.state = next.scope === this.scope ? next : emptyTopicManager(); } });
    this.load();
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); this.contentScope?.close(); this.manager?.close(this.scope); this.onBackHandler(undefined); }
  private async load(): Promise<void> {
    if (this.state.busy) return;
    this.pending = ''; this.localError = ''; this.input.stopEditing();
    try { const work = this.manager?.open(this.chatId, this.topicId); this.scope = this.manager?.snapshot().scope || 0; this.state = this.manager?.snapshot() || emptyTopicManager(); await work; }
    catch (_) { if (this.active) this.localError = '管理资料暂不可用，请返回目录后重试'; }
  }
  private request(operation: TopicOperation): void { if (!this.state.busy && this.state.ready && !this.state.uncertain) { this.input.stopEditing(); this.pending = operation; } }
  private async confirm(): Promise<void> {
    if (!this.pending || this.state.busy) return;
    const operation = this.pending; this.pending = ''; this.localError = ''; this.input.stopEditing();
    try { await this.manager?.commit(this.scope, operation); }
    catch (_) { if (this.active) this.localError = '请检查名称、权限和话题状态，重新读取后再试'; }
  }
  private actionName(): string { return this.pending === 'create' ? '新建话题' : this.pending === 'rename' ? '更改名称' : this.pending === 'close' ? '关闭话题' : '重新开放话题'; }
  build() {
    Column({ space: 14 }) {
      Row({ space: 10 }) {
        Button('返回目录').id('topic-manager-back').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.busy).onClick(() => this.onClose())
        Text(this.topicId ? '管理话题' : '新建话题').fontSize(22).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.width('100%').padding(12).attributeModifier(this.glass)
      if (this.state.busy) { LoadingProgress().width(30).height(30) }
      if (this.state.error || this.localError) { Text(this.state.error || this.localError).id('topic-manager-error').fontSize(13).fontColor('#B44739').width('100%') }
      if (this.state.notice) { Text(this.state.notice).id('topic-manager-notice').fontSize(13).fontColor('#187CFF').width('100%') }
      Column({ space: 12 }) {
        Text(this.topicId ? this.state.originalName || '正在读取话题' : '输入新话题名称').id('topic-manager-original').fontSize(18).fontColor('#233650')
        if (this.topicId) { Text(this.state.closed ? '当前已关闭' : '当前开放').id('topic-manager-status').fontSize(12).fontColor('#718298') }
        Row({ space: 8 }) {
        TextInput({ text: this.state.name, placeholder: '话题名称（1–128 字）', controller: this.input }).id('topic-manager-name').maxLength(128).layoutWeight(1)
          .enabled(this.state.ready && !this.state.busy && !this.state.uncertain && (this.topicId ? this.state.canManage : this.state.canCreate))
          .onChange((name: string) => this.manager?.setName(this.scope, name))
        Button('清空').id('topic-manager-clear').fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent)
          .enabled(this.state.ready && !this.state.busy && !this.state.uncertain && (this.topicId ? this.state.canManage : this.state.canCreate)).onClick(() => this.manager?.setName(this.scope, ''))
        }.width('100%')
        if (this.state.ready && !(this.topicId ? this.state.canManage : this.state.canCreate)) { Text('当前账号没有此操作权限').id('topic-manager-readonly').fontSize(13).fontColor('#A85D28') }
        Row({ space: 10 }) {
          Button(this.topicId ? '更改名称' : '新建话题').id('topic-manager-save')
            .enabled(this.state.ready && !this.state.busy && !this.state.uncertain && !!this.state.name.trim() && (this.topicId ? this.state.canManage && this.state.name.trim() !== this.state.originalName : this.state.canCreate))
            .onClick(() => this.request(this.topicId ? 'rename' : 'create'))
          if (this.topicId) {
            Button(this.state.closed ? '重新开放' : '关闭话题').id('topic-manager-toggle').fontColor('#187CFF').backgroundColor('#E6F0FF')
              .enabled(this.state.ready && !this.state.busy && !this.state.uncertain && this.state.canManage).onClick(() => this.request(this.state.closed ? 'reopen' : 'close'))
          }
        }
      }.width('100%').padding(18).attributeModifier(this.glass).alignItems(HorizontalAlign.Start)
      if (this.pending) {
        Column({ space: 12 }) {
          Text(`确认${this.actionName()}？`).fontSize(16).fontColor('#233650')
          if (this.pending === 'create' || this.pending === 'rename') { Text(this.state.name.trim()).fontSize(14).fontColor('#597CA8').maxLines(3) }
          if (this.pending === 'close') { Text('关闭后，本客户端将把该话题切换为只读。').fontSize(12).fontColor('#718298') }
          Row({ space: 10 }) {
            Button('取消').id('topic-manager-cancel').onClick(() => { this.pending = ''; })
            Button('确认').id('topic-manager-confirm').onClick(() => this.confirm())
          }
        }.width('100%').padding(18).attributeModifier(this.glass)
      }
      Button('重新读取权限和话题').id('topic-manager-reload').fontSize(12).fontColor('#187CFF').backgroundColor('#BFFFFFFF').enabled(!this.state.busy).onClick(() => this.load())
      Text('操作前重新检查权限，提交后重新读取结果；结果待确认时，请先检查目录，避免重复操作。').fontSize(12).fontColor('#718298').width('100%')
      Blank().layoutWeight(1)
    }.padding(12).width('100%').height('100%')
  }
}
