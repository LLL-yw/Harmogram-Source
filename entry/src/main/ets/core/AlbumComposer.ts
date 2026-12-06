import { TdError } from './TdClient';
import { ChatStore } from './ChatStore';
import { MessageSender } from './MessageSender';
import { validateAttachment } from './OutgoingAttachment';
import type { OutgoingAttachment, AttachmentStorage } from './OutgoingAttachment';

export interface AlbumSnapshot { scope: number; chatId: number; title: string; files: OutgoingAttachment[]; caption: string; phase: string; busy: boolean; error: string; }
export function emptyAlbum(scope: number = 0): AlbumSnapshot { return { scope, chatId: 0, title: '', files: [], caption: '', phase: 'closed', busy: false, error: '' }; }
export class AlbumComposer {
  private state = emptyAlbum();
  private epoch = 0;
  private stopped = false;
  private dispatched = false;
  private work?: Promise<void>;
  private listeners = new Set<() => void>();
  private sender: MessageSender;
  private store: ChatStore;
  private allowed: () => boolean;
  private storage?: AttachmentStorage;
  constructor(sender: MessageSender, store: ChatStore, allowed: () => boolean, storage?: AttachmentStorage) { this.sender = sender; this.store = store; this.allowed = allowed; this.storage = storage; }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  snapshot(): AlbumSnapshot { return { ...this.state, files: this.state.files.map(file => ({ ...file })) }; }
  hasDrafts(): boolean { return !!this.work || this.state.files.length > 0 || !!this.state.caption; }
  open(chatId: number): number {
    if (this.stopped || this.work || !this.allowed() || this.hasDrafts() && this.state.chatId !== chatId) throw new Error('请先处理原聊天的相册草稿');
    const chat = this.store.getChat(chatId);
    if (!chat || !['private', 'group', 'supergroup', 'channel'].includes(chat.kind || '')) throw new Error('此会话暂不支持相册');
    ++this.epoch; ++this.state.scope;
    this.state.chatId = chatId; this.state.title = chat.title;
    if (!this.hasDrafts() || this.state.phase === 'sent' || this.state.phase === 'closed') { this.state.phase = 'editing'; this.dispatched = false; this.state.error = ''; }
    this.changed(); return this.state.scope;
  }
  private edit(): void { if (this.stopped || this.work || !this.allowed() || this.state.phase !== 'editing') throw new Error('当前不能修改相册'); }
  add(files: OutgoingAttachment[]): void {
    this.edit(); const next = this.state.files.concat(files.map(file => ({ ...file })));
    if (!files.length || next.length > 10 || new Set(next.map(file => file.path)).size !== next.length || next.reduce((sum, file) => sum + file.size, 0) > 536870912) throw new Error('最多 10 张照片或视频，总大小不超过 512 MiB');
    next.forEach(file => { validateAttachment(file); if (!['photo', 'video'].includes(file.kind) || file.selfDestruct !== undefined) throw new Error('相册仅支持普通照片和视频'); });
    this.state.files = next; this.state.error = ''; this.changed();
  }
  setCaption(value: string): void { this.edit(); if (Array.from(value).length > 1024) throw new Error('相册说明最多 1024 字'); this.state.caption = value; this.changed(); }
  move(index: number, direction: number): void {
    this.edit(); const target = index + direction;
    if (!Number.isInteger(index) || ![-1, 1].includes(direction) || target < 0 || index < 0 || index >= this.state.files.length || target >= this.state.files.length) return;
    const file = this.state.files[index]; this.state.files[index] = this.state.files[target]; this.state.files[target] = file; this.changed();
  }
  private run(action: () => Promise<void>): Promise<void> {
    if (this.work) return Promise.reject(new Error('相册正在处理'));
    this.state.busy = true; this.state.error = '';
    const work = action().finally(() => { if (this.work === work) { this.work = undefined; this.state.busy = false; this.changed(); } });
    this.work = work; this.changed(); return work;
  }
  remove(index: number): Promise<void> {
    this.edit(); const file = this.state.files[index]; if (!file) return Promise.reject(new Error('附件不存在'));
    return this.run(async () => { await this.storage?.release(file); this.state.files = this.state.files.filter(value => value.path !== file.path); });
  }
  async send(): Promise<void> {
    this.edit(); if (this.state.files.length < 2) return Promise.reject(new Error('请至少选择两张照片或视频'));
    const epoch = this.epoch, chatId = this.state.chatId, files = this.state.files.map(file => ({ ...file })), caption = this.state.caption;
    this.state.phase = 'checking'; this.dispatched = false;
    return this.run(async () => {
      try {
        await this.sender.sendAlbum(chatId, files, caption, () => !this.stopped && epoch === this.epoch && this.allowed(), () => {
          this.dispatched = true; this.state.phase = 'submitting'; this.changed();
        });
        this.state.files = []; this.state.caption = ''; this.state.phase = 'sent';
      } catch (error) {
        const rejected = error instanceof TdError && error.code >= 400 && error.code < 500 && error.code !== 408;
        if (rejected) this.dispatched = false;
        this.state.phase = this.dispatched ? 'uncertain' : 'editing';
        this.state.error = this.dispatched ? '相册发送结果未确认，请返回聊天核对，本相册不重复提交' : '相册尚未提交，请核对权限、文件或收件人后重试';
        throw new Error(this.state.error);
      }
    });
  }
  close(): Promise<void> {
    if (this.work) return Promise.reject(new Error('请等待相册操作结束'));
    ++this.epoch;
    return this.run(async () => {
      try {
        if (!this.dispatched) for (const file of this.state.files) await this.storage?.release(file);
        this.state = emptyAlbum(this.state.scope + 1); this.dispatched = false;
      } catch (_) { this.state.phase = 'cleanup'; this.state.error = '未提交附件清理未确认，请重试关闭'; throw new Error(this.state.error); }
    });
  }
  suspend(): void { ++this.epoch; }
  async stop(): Promise<void> { this.stopped = true; this.suspend(); await this.work?.catch(() => undefined); await this.close(); this.listeners.clear(); }
}
