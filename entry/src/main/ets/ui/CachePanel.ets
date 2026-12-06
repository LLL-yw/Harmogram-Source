import { formatBytes } from '../core/Models';
import { CacheChat, CachePlan, StorageService, StorageSnapshot } from '../core/StorageService';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';

@Component
export struct CachePanel {
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  @State private state: StorageSnapshot = { busy: false, loaded: false, bytes: 0, count: 0, mediaBytes: 0, mediaCount: 0, databaseBytes: 0, chats: [], error: '' };
  @State private kind: string = 'all';
  @State private plan: CachePlan = { id: 0, chatId: 0, kind: 'all', bytes: 0, count: 0 };
  @State private acting: boolean = false;
  @State private error: string = '';
  @State private notice: string = '';
  private cache: StorageService | undefined = undefined;
  private unsubscribe: (() => void) | undefined = undefined;
  private active: boolean = false;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.cache = AppSession.current?.cache;
    this.unsubscribe = this.cache?.subscribe(() => { if (this.active) this.state = this.cache!.snapshot(); });
    this.refresh();
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); this.cache?.cancel(); }
  private bytes(value: number): string { return value ? formatBytes(value) : '0 B'; }
  private name(chatId: number): string { return chatId ? AppSession.current?.store.getChat(chatId)?.title || `会话 ${chatId}` : '全部聊天'; }
  private label(kind: string): string { return ['全部媒体', '图片', '视频', '音乐', '文件', '语音'][['all', 'photo', 'video', 'audio', 'document', 'voice'].indexOf(kind)] || '媒体'; }
  private reset(): void { this.plan = { id: 0, chatId: 0, kind: 'all', bytes: 0, count: 0 }; this.cache?.cancel(); }
  private async refresh(): Promise<void> {
    this.reset(); this.error = ''; this.notice = '';
    try { if (!this.cache) throw new Error('请先启动连接'); await this.cache.refresh(); if (this.active) this.state = this.cache.snapshot(); }
    catch (_) { if (this.active) this.error = '缓存统计暂不可用，请重试'; }
  }
  private preview(chatId: number): void {
    this.error = ''; this.notice = '';
    try { if (!this.cache) throw new Error('连接已关闭'); this.plan = this.cache.preview(chatId, this.kind); }
    catch (error) { this.error = (error as Error).message; }
  }
  private async clear(): Promise<void> {
    if (!this.cache || this.acting || !this.plan.id) return;
    this.acting = true; this.error = ''; this.notice = '';
    const id = this.plan.id;
    try {
      const removed = await this.cache.clear(id, async () => { await AppSession.music?.stop(); });
      if (this.active) this.notice = `已清理 ${removed.count} 个缓存 · ${this.bytes(removed.bytes)}`;
    } catch (_) { if (this.active) this.error = '清理未完成；请等待上传/下载结束，刷新统计后重试'; }
    finally { if (this.active) { this.reset(); this.state = this.cache.snapshot(); this.acting = false; } }
  }
  build() {
    Column({ space: 12 }) {
      Row() {
        Button('返回设置').id('cache-back').fontSize(13).backgroundColor(Color.Transparent).fontColor('#187CFF')
          .enabled(!this.acting && !this.state.busy).onClick(() => this.onClose())
        Text('存储与缓存').fontSize(22).fontWeight(FontWeight.Bold).fontColor('#233650').layoutWeight(1)
        Button('刷新').id('cache-refresh').enabled(!this.state.busy && !this.acting).onClick(() => { this.refresh(); })
      }.width('100%').padding(12).attributeModifier(this.glass)
      if (this.error || this.state.error) { Text(this.error || this.state.error).id('cache-error').fontSize(13).fontColor('#B44739').width('100%') }
      if (this.notice) { Text(this.notice).id('cache-notice').fontSize(13).fontColor('#187CFF').width('100%') }
      if (this.state.busy) { Text('正在读取或清理缓存…').id('cache-busy').fontSize(13).fontColor('#718298') }
      Scroll() {
        Column({ space: 16 }) {
          if (this.demo) { Text('离线演示 · 统计与删除的是实际演示缓存文件，Telegram 存储响应为模拟。').fontSize(12).fontColor('#B87923').width('100%') }
          Text(`${this.bytes(this.state.mediaBytes)} · ${this.state.mediaCount} 个媒体缓存`).id('cache-total').fontSize(22).fontWeight(FontWeight.Medium).width('100%')
          Text(`TDLib 文件总计 ${this.bytes(this.state.bytes)} · ${this.state.count} 个`).id('cache-files-total').fontSize(13).fontColor('#718298').width('100%')
          Text(`数据库 ${this.bytes(this.state.databaseBytes)} · 保留`).id('cache-database').fontSize(13).fontColor('#718298').width('100%')
          Text('清理普通图片、视频、音乐、语音和文件缓存。聊天消息、登录数据库、图库或文件管理器中的保存副本、待发送附件源文件会保留。头像、贴纸、秘密媒体等不在清理范围内。')
            .fontSize(13).fontColor('#718298').width('100%')
          Select([{ value: '全部媒体' }, { value: '图片' }, { value: '视频' }, { value: '音乐' }, { value: '文件' }, { value: '语音' }]).id('cache-kind')
            .selected(['all', 'photo', 'video', 'audio', 'document', 'voice'].indexOf(this.kind)).value(this.label(this.kind)).enabled(!this.state.busy && !this.acting)
            .onSelect((index: number) => { const kind = ['all', 'photo', 'video', 'audio', 'document', 'voice'][index]; if (kind && kind !== this.kind) { this.kind = kind; this.reset(); this.error = ''; this.notice = ''; } })
          Button('清理所选类型的所有聊天缓存').id('cache-preview-all').width('100%').enabled(this.state.loaded && !this.state.busy && !this.acting && this.state.mediaCount > 0)
            .onClick(() => this.preview(0))
          if (this.plan.id) {
            Column({ space: 10 }) {
              Text(`${this.name(this.plan.chatId)} · ${this.label(this.plan.kind)}`).id('cache-confirm-scope').fontSize(16).fontWeight(FontWeight.Medium).width('100%')
              Text(`预计 ${this.plan.count} 个 · ${this.bytes(this.plan.bytes)}`).id('cache-confirm-estimate').fontSize(14).width('100%')
              Text('确认后将停止音乐并清空播放队列，释放正在使用的文件。存在上传或下载时暂不清理。同一文件可能由多个聊天共用。').fontSize(12).fontColor('#718298').width('100%')
              Row({ space: 12 }) {
                Button('取消').id('cache-cancel').enabled(!this.acting && !this.state.busy).onClick(() => this.reset())
                Button('确认清理缓存').id('cache-confirm').layoutWeight(1).enabled(!this.acting && !this.state.busy).onClick(() => { this.clear(); })
              }.width('100%')
            }.padding(16).width('100%').attributeModifier(this.glass)
          }
          Divider()
          Text('按聊天查看').fontSize(18).fontWeight(FontWeight.Medium).width('100%')
          ForEach(this.state.chats, (chat: CacheChat) => {
            Column({ space: 8 }) {
              Text(chat.chatId ? this.name(chat.chatId) : '其他聊天和未归属文件').fontSize(16).width('100%')
              Text(`${this.bytes(chat.mediaBytes)} · ${chat.mediaCount} 个普通媒体缓存`).id(`cache-chat-${chat.chatId}`).fontSize(13).fontColor('#718298').width('100%')
              if (chat.chatId) {
                Button('清理此聊天的所选类型').id(`cache-preview-${chat.chatId}`).enabled(chat.mediaCount > 0 && !this.state.busy && !this.acting).fontSize(12).onClick(() => this.preview(chat.chatId))
              } else { Text('汇总未单列聊天，不作为单个聊天清理。').fontSize(12).fontColor('#718298').width('100%') }
            }.padding(14).width('100%').attributeModifier(this.glass)
          }, (chat: CacheChat) => `${chat.chatId}:${chat.bytes}:${chat.count}`)
          Text('最多单列占用最大的 100 个聊天；统计与清理交给 TDLib 管理，不删除消息数据库。').fontSize(12).fontColor('#718298').width('100%')
        }.padding(16).width('100%').constraintSize({ maxWidth: 680 })
      }.width('100%').layoutWeight(1)
    }.padding(12).width('100%').height('100%')
  }
}
