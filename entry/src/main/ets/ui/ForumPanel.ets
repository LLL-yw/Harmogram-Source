import { MessageSummary, MediaSummary, messageRenderFingerprint, formatBytes } from '../core/Models';
import { common } from '@kit.AbilityKit';
import { OutgoingAttachment } from '../core/OutgoingAttachment';
import { MediaFiles } from '../platform/MediaFiles';
import { MediaCard } from './MediaCard';
import { UnsupportedContentCard } from './UnsupportedContentCard';
import { MediaViewer } from './MediaViewer';
import { MusicPanel } from './MusicPanel';
import { musicTrack } from '../core/MusicPlayer';
import { ForumReader, ForumSnapshot, emptyForum } from '../core/ForumReader';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';
import { ContentScope, messageSources } from '../core/ContentProtection';
import { TopicComposer, TopicComposeSnapshot, emptyTopicCompose } from '../core/TopicComposer';
import { SearchPanel } from './SearchPanel';
import { ForumTopicReadPanel } from './ForumTopicReadPanel';
import { PollCard } from './PollCard';

@Component
export struct ForumPanel {
  @Prop chatId: number = 0;
  @Prop topicId: number = 0;
  @Prop messageId: number = 0;
  @Prop demo: boolean = false;
  @Prop allowSend: boolean = false;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  onBusyChange: (busy: boolean) => void = () => {};
  @State private state: ForumSnapshot = emptyForum();
  @State private compose: TopicComposeSnapshot = emptyTopicCompose();
  @State private picking: boolean = false;
  @State private attachmentMenu: boolean = false;
  @State private localError: string = '';
  @State private previewShown: boolean = false;
  @State private musicShown: boolean = false;
  @State private searchShown: boolean = false;
  @State private readShown: boolean = false;
  private readBack: (() => void) | undefined;
  private searchBack: (() => void) | undefined;
  @State private preview: MediaSummary = { kind: 'photo', width: 0, height: 0, duration: 0, caption: '', fileName: '', spoiler: false,
    file: { id: 0, size: 0, expectedSize: 0, downloadedSize: 0, path: '', canDownload: false, downloading: false, completed: false, error: '' } };
  private composer: TopicComposer | undefined;
  private composeScope: number = 0;
  private composeUnsubscribe: (() => void) | undefined;
  private composeInput: TextAreaController = new TextAreaController();
  private reader: ForumReader | undefined;
  private scope: number = 0;
  private active: boolean = false;
  private contentScope: ContentScope | undefined;
  private unsubscribe: (() => void) | undefined;
  private scroller: Scroller = new Scroller();
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.reader = AppSession.current?.forum; this.onBackHandler(() => this.back());
    this.contentScope = AppSession.content?.open(); this.contentScope?.update([this.chatId]);
    if (this.allowSend) {
      this.composer = AppSession.current?.topicComposer;
      try { this.composeScope = this.composer?.open(this.chatId, this.topicId) || 0; this.compose = this.composer?.snapshot() || emptyTopicCompose(); } catch (_) { this.compose = emptyTopicCompose(); this.compose.error = '话题草稿暂不可用，请先处理已有草稿或重新连接'; }
      this.syncPrivacy(this.state, this.compose);
      this.composeUnsubscribe = this.composer?.subscribe(() => { if (this.active) { const next = this.composer!.snapshot(); this.syncPrivacy(this.state, next); this.compose = next.scope === this.composeScope ? next : emptyTopicCompose(); this.onBusyChange(this.isBusy()); } });
    }
    this.unsubscribe = this.reader?.subscribe(() => { if (!this.active) return; const state = this.reader!.snapshot(); if (state.scope === this.scope) this.syncPrivacy(state, this.compose); this.state = state.scope === this.scope ? state : emptyForum(); this.onBusyChange(this.isBusy()); });
    this.load(false);
  }
  aboutToDisappear(): void { this.active = false; this.contentScope?.close(); this.composeUnsubscribe?.(); this.composer?.close(this.composeScope); this.unsubscribe?.(); this.reader?.close(this.scope); this.onBusyChange(false); this.onBackHandler(undefined); }
  private isBusy(): boolean { return this.state.busy || this.compose.busy || this.picking; }
  private back(): void { if (this.isBusy()) return; if (this.readShown) this.readBack?.(); else if (this.searchShown) this.searchBack?.(); else if (this.previewShown) this.previewShown = false; else if (this.musicShown) this.musicShown = false; else this.onClose(); }
  private async locateSearch(message: MessageSummary): Promise<void> {
    if (!this.reader || this.isBusy() || !this.active || message.chatId !== this.chatId) throw new Error('话题消息不可用');
    const work = this.reader.open(this.chatId, this.topicId, message.id); this.scope = this.reader.snapshot().scope;
    await work;
    const next = this.reader.snapshot();
    if (!this.active || next.scope !== this.scope || !next.loaded || next.focusId !== message.id || !next.messages.some(item => item.id === message.id)) throw new Error('消息已变化或不属于当前话题');
    this.state = next; this.syncPrivacy(next, this.compose); this.searchShown = false;
    this.scrollFocus(this.scope);
  }
  private canCompose(): boolean { return this.allowSend && this.state.loaded && !this.state.closed && !this.state.hidden && this.compose.canSend; }
  private syncPrivacy(state: ForumSnapshot, compose: TopicComposeSnapshot): void {
    const sources = [this.chatId].concat(messageSources(state.messages));
    if (compose.reply?.requiresPrivacy) sources.push(0);
    this.contentScope?.update(sources);
  }
  private async pickAttachment(kind: string, sample: boolean): Promise<void> {
    const files = AppSession.attachments, composer = this.composer, scope = this.composeScope;
    if (!files || !composer || !this.canCompose() || this.isBusy() || this.compose.uncertain) return;
    this.picking = true; this.onBusyChange(true); this.attachmentMenu = false; this.localError = ''; this.composeInput.stopEditing();
    let file: OutgoingAttachment | undefined;
    try {
      file = sample ? await files.demo(kind) : await files.pick(kind);
      if (!file) return;
      if (!this.active || composer !== AppSession.current?.topicComposer || composer.snapshot().scope !== scope) { await files.release(file); file = undefined; return; }
      composer.attach(scope, file); file = undefined;
    } catch (_) { if (file) await files.release(file).catch(() => {}); if (this.active) this.localError = '附件准备失败，请检查类型、大小、说明长度和发送权限'; }
    finally { if (this.active) { this.picking = false; this.onBusyChange(this.isBusy()); } }
  }
  private async openMedia(media: MediaSummary): Promise<void> {
    if (this.isBusy()) return;
    this.localError = '';
    if (!media.file.completed || !MediaFiles.available(media.file.path)) { this.localError = '本地文件不存在，请重新下载'; return; }
    const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
    if (media.kind === 'document') {
      this.picking = true; this.onBusyChange(true);
      try { await MediaFiles.save(context, media); } catch (_) { if (this.active) this.localError = '文件保存失败，请检查原消息许可后重试'; }
      finally { if (this.active) { this.picking = false; this.onBusyChange(this.isBusy()); } }
    } else if (media.kind === 'audio' || media.kind === 'voice') {
      try { AppSession.mediaPause?.(); AppSession.musicPlayer(context).select(musicTrack(media), [musicTrack(media)]); this.musicShown = true; }
      catch (_) { this.localError = '音乐未能打开，请重试'; }
    } else { this.composeInput.stopEditing(); this.preview = media; this.previewShown = true; }
  }
  private time(message: MessageSummary): string {
    const date = new Date(message.date * 1000);
    return message.date > 0 && Number.isFinite(date.getTime()) ? `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}` : '待确认';
  }
  @Builder private messageBody(message: MessageSummary) {
    if (!this.allowSend || !message.outgoing) { Text(message.senderName || '聊天成员').fontSize(12).fontColor('#597CA8') }
    if (message.replyToMessageId) {
      Text(message.replyPreview || '回复消息').id(`forum-reply-preview-${message.id}`).fontSize(12).fontColor('#597CA8').maxLines(2)
        .padding({ left: 8, top: 5, bottom: 5 }).border({ width: { left: 2 }, color: '#6E91C8' })
    }
    if (message.media?.caption && message.media.captionAbove) { Text(message.media.caption).id(`forum-message-${message.id}`).fontSize(15).fontColor('#233650') }
    if (message.media) { MediaCard({ media: message.media, demo: this.demo, outgoing: message.outgoing, onOpen: (media: MediaSummary) => this.openMedia(media) }) }
    if (message.poll) { PollCard({ poll: message.poll, sourceKey: `${message.chatId}-${message.id}`, maxWidth: 260 }) }
    if (message.unsupported) { UnsupportedContentCard({ info: message.unsupported }) }
    if (!message.poll && (!message.media || message.media.caption && !message.media.captionAbove) && (!message.unsupported || message.unsupported.hasCaption)) { Text(message.media?.caption || message.text || '媒体消息').id(`forum-message-${message.id}`).fontSize(15).fontColor('#233650') }
    if (message.id === this.state.focusId) { Text('定位消息').id('forum-focused').fontSize(11).fontColor('#187CFF') }
    if (this.allowSend) {
      Row({ space: 10 }) {
        Text(this.time(message)).fontSize(10).fontColor('#718298')
        if (this.canCompose() && message.state === 'sent') {
          Button('回复').id(`forum-reply-${message.id}`).fontSize(11).height(26).padding({ left: 8, right: 8 }).backgroundColor(Color.Transparent).fontColor('#187CFF')
            .enabled(!this.isBusy() && !this.compose.uncertain).onClick(() => this.composer?.selectReply(this.composeScope, message.id).catch(() => {}))
        }
      }.alignSelf(ItemAlign.End)
    }
  }
  private async sendTopic(): Promise<void> {
    this.composeInput.stopEditing();
    try { await this.composer?.send(this.composeScope); if (this.active && this.compose.notice === '发送请求已提交') await this.load(true); }
    catch (_) { if (this.active) this.compose.error = '请检查话题与消息内容后重试'; }
  }
  private async load(latest: boolean): Promise<void> {
    try {
      const work = this.reader?.open(this.chatId, this.topicId, latest ? 0 : this.messageId); this.scope = this.reader?.snapshot().scope || 0; this.state = this.reader?.snapshot() || emptyForum(); this.onBusyChange(this.isBusy());
      await work;
      if (this.active) { this.state = this.reader?.snapshot() || emptyForum(); this.scrollFocus(this.scope); }
    } catch (_) { /* The reader publishes a sanitized error. */ }
    finally { if (this.active) this.onBusyChange(this.isBusy()); }
  }
  private scrollFocus(scope: number): void {
    const focusId = this.state.focusId;
    setTimeout(() => {
      if (!this.active || this.searchShown || this.scope !== scope || this.state.scope !== scope || !this.state.loaded) return;
      const index = this.state.messages.findIndex(message => message.id === focusId);
      if (index >= 0) this.scroller.scrollToIndex(index, false, ScrollAlign.CENTER);
      else this.scroller.scrollEdge(Edge.Bottom);
    }, 100);
  }
  build() {
    Stack() {
    Column({ space: 12 }) {
      Row({ space: 10 }) {
        Button('返回').id('forum-back').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.isBusy()).onClick(() => this.back())
        Column({ space: 4 }) {
          Text(this.state.name || '论坛话题').id('forum-title').fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650').maxLines(1)
          Text(this.allowSend ? this.demo ? '独立话题 · 合成演示' : '独立话题' : this.demo ? '独立话题 · 合成只读演示' : '独立话题 · 只读').id('forum-scope').fontSize(12).fontColor('#718298')
        }.alignItems(HorizontalAlign.Start).layoutWeight(1)
      }.width('100%').padding(12).attributeModifier(this.glass)
      if (this.state.closed || this.state.hidden) { Text(this.state.hidden ? '该话题已隐藏' : '该话题已关闭').id('forum-status').fontSize(12).fontColor('#A85D28') }
      Row({ space: 8 }) {
        Button('刷新话题').id('forum-refresh').fontSize(12).height(34).fontColor('#187CFF').backgroundColor('#BFFFFFFF').enabled(!this.isBusy()).onClick(() => this.load(false))
        Button('查看最新').id('forum-latest').fontSize(12).height(34).fontColor('#187CFF').backgroundColor('#BFFFFFFF').enabled(!this.isBusy()).onClick(() => this.load(true))
        Button('搜索话题').id('forum-search').fontSize(12).height(34).fontColor('#187CFF').backgroundColor('#BFFFFFFF').enabled(this.state.loaded && !this.isBusy()).onClick(() => { this.composeInput.stopEditing(); this.searchShown = true; })
      }
      Button('标记此话题已读').id('forum-mark-read').fontSize(12).height(32).fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(this.state.loaded && !this.isBusy()).onClick(() => { this.composeInput.stopEditing(); this.attachmentMenu = false; this.readShown = true; })
      if (this.state.stale) { Text('有新消息，可查看最新').id('forum-stale').fontSize(12).fontColor('#187CFF') }
      if (this.state.error) { Text(this.state.error).id('forum-error').fontSize(13).fontColor('#B44739').padding(10) }
      if (this.localError) { Text(this.localError).id('forum-attachment-error').fontSize(12).fontColor('#B44739') }
      if (this.state.busy) { LoadingProgress().width(28).height(28) }
      List({ scroller: this.scroller, space: 12 }) {
        ForEach(this.state.messages, (message: MessageSummary) => {
          ListItem() {
            if (this.allowSend) {
              Row() {
                Column({ space: 7 }) { this.messageBody(message) }.id(`forum-bubble-${message.id}`).padding(14)
                  .constraintSize({ minWidth: 64, maxWidth: '86%' }).alignItems(HorizontalAlign.Start).borderRadius(22)
                  .backgroundColor(message.outgoing ? '#D6E5F2FF' : '#CFFFFFFF')
              }.width('100%').justifyContent(message.outgoing ? FlexAlign.End : FlexAlign.Start)
            } else {
              Column({ space: 8 }) { this.messageBody(message) }.id(`forum-bubble-${message.id}`).padding(16).width('100%').alignItems(HorizontalAlign.Start).backgroundColor('#CFFFFFFF').borderRadius(22)
                .border({ width: message.id === this.state.focusId ? 2 : 1, color: message.id === this.state.focusId ? '#497FDD' : '#DFFFFFFF' })
            }
          }
        }, (message: MessageSummary) => messageRenderFingerprint(message))
      }.id('forum-message-list').layoutWeight(1).width('100%')
      Text(`已显示 ${this.state.messages.length} 条话题消息`).id('forum-count').fontSize(12).fontColor('#718298')
      Button(this.state.limited ? '已达到 120 条窗口上限' : this.state.exhausted ? '没有更早消息' : '加载更早话题消息').id('forum-older')
        .fontSize(12).height(34).fontColor('#187CFF').backgroundColor('#BFFFFFFF')
        .enabled(this.state.loaded && !this.isBusy() && !this.state.limited && !this.state.exhausted).onClick(() => this.reader?.more(this.scope))
      if (this.allowSend) {
        if (this.compose.error) { Text(this.compose.error).id('forum-send-error').fontSize(12).fontColor('#B44739') }
        if (this.compose.notice) { Text(this.compose.notice).id('forum-send-notice').fontSize(12).fontColor('#718298') }
        if (this.compose.uncertain) { Button('我已检查话题记录').id('forum-send-acknowledge').onClick(() => this.composer?.acknowledge(this.composeScope)) }
        if (this.canCompose()) {
          if (this.attachmentMenu) {
            Column({ space: 6 }) {
              Row({ space: 6 }) {
                Button('图片').id('forum-pick-photo').fontSize(12).onClick(() => this.pickAttachment('photo', false))
                Button('视频').id('forum-pick-video').fontSize(12).onClick(() => this.pickAttachment('video', false))
                Button('文件').id('forum-pick-document').fontSize(12).onClick(() => this.pickAttachment('document', false))
              }
              if (this.demo) {
                Row({ space: 6 }) {
                  Button('演示图片').id('forum-demo-photo').fontSize(12).onClick(() => this.pickAttachment('photo', true))
                  Button('演示视频').id('forum-demo-video').fontSize(12).onClick(() => this.pickAttachment('video', true))
                  Button('演示文件').id('forum-demo-document').fontSize(12).onClick(() => this.pickAttachment('document', true))
                }
              }
            }.width('100%').padding(8).backgroundColor('#BFFFFFFF').borderRadius(18)
          }
          if (this.picking) { Text('正在准备附件…').fontSize(12).fontColor('#187CFF') }
          if (this.compose.attachment) {
            Row({ space: 8 }) {
              if (this.compose.attachment.kind === 'photo') { Image(MediaFiles.uri(this.compose.attachment.path)).width(44).height(44).objectFit(ImageFit.Cover).borderRadius(10) }
              Column({ space: 4 }) {
                Text(this.compose.attachment.fileName).id('forum-attachment-name').fontSize(12).fontColor('#41638C').maxLines(1)
                Text(`${this.compose.attachment.kind === 'photo' ? '图片' : this.compose.attachment.kind === 'video' ? '视频' : '文件'} · ${formatBytes(this.compose.attachment.size)}`).fontSize(11).fontColor('#718298')
              }.layoutWeight(1).alignItems(HorizontalAlign.Start)
              Button('移除').id('forum-attachment-remove').fontSize(12).enabled(!this.isBusy() && !this.compose.uncertain).onClick(() => this.composer?.removeAttachment(this.composeScope))
            }.width('100%').padding(10).backgroundColor('#BFFFFFFF').borderRadius(18)
          }
          if (this.compose.reply) {
            Row({ space: 8 }) {
              Column({ space: 4 }) {
                Text(this.compose.replyInvalid ? '回复目标需重新选择' : '回复当前话题消息').fontSize(12).fontColor('#187CFF')
                Text(this.compose.reply.preview).id('forum-reply-target').fontSize(12).fontColor('#597CA8').maxLines(2)
              }.alignItems(HorizontalAlign.Start).layoutWeight(1)
              Button('取消回复').id('forum-reply-cancel').fontSize(12).backgroundColor(Color.Transparent).fontColor('#187CFF')
                .enabled(!this.isBusy() && !this.compose.uncertain).onClick(() => this.composer?.clearReply(this.composeScope))
            }.width('100%').padding(12).borderRadius(18).backgroundColor('#BFFFFFFF')
          }
          Row({ space: 10 }) {
            Button('+').id('forum-attachment-add').width(36).height(36).padding(0).fontSize(22).fontColor('#187CFF').backgroundColor('#BFFFFFFF')
              .enabled(!this.isBusy() && !this.compose.uncertain).onClick(() => { this.composeInput.stopEditing(); this.attachmentMenu = !this.attachmentMenu; })
            TextArea({ text: this.compose.text, placeholder: this.compose.attachment ? '添加附件说明' : '发送到当前话题', controller: this.composeInput }).id('forum-send-input').maxLength(this.compose.attachment ? 1024 : 4096).height(72).layoutWeight(1)
              .enabled(!this.isBusy() && !this.compose.uncertain).backgroundColor('#CFFFFFFF').borderRadius(20).onChange((text: string) => this.composer?.setText(this.composeScope, text))
            Button(this.compose.busy ? '提交中…' : '发送').id('forum-send').enabled(!this.isBusy() && !this.compose.uncertain && !this.compose.replyInvalid && (!!this.compose.text.trim() || !!this.compose.attachment)).onClick(() => this.sendTopic())
          }.width('100%')
        } else if (this.state.loaded) { Text('当前话题仅支持阅读').id('forum-read-only').fontSize(12).fontColor('#718298') }
      }
    }.padding(12).width('100%').height('100%').visibility(this.previewShown || this.musicShown || this.searchShown || this.readShown ? Visibility.Hidden : Visibility.Visible)
    if (this.readShown) { ForumTopicReadPanel({ chatId: this.chatId, topicId: this.topicId, onClose: () => { this.readShown = false; }, onBackHandler: (handler: (() => void) | undefined) => { this.readBack = handler; }, onBusyChange: this.onBusyChange }) }
    if (this.previewShown) { MediaViewer({ media: this.preview, closeLabel: '返回话题', onClose: () => { this.previewShown = false; } }) }
    if (this.musicShown) { MusicPanel({ onClose: () => { this.musicShown = false; } }) }
    if (this.searchShown) { SearchPanel({ chatId: this.chatId, chatTitle: AppSession.current?.store.getChat(this.chatId)?.title || '', forumTopicId: this.topicId, topicTitle: this.state.name, demo: this.demo,
      onClose: () => { this.searchShown = false; }, onSelect: (message: MessageSummary) => this.locateSearch(message),
      onBackHandler: (handler: (() => void) | undefined) => { this.searchBack = handler; }, onBusyChange: this.onBusyChange }) }
    }.width('100%').height('100%')
  }
}
