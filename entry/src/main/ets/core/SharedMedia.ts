import { MessageSearch } from './MessageSearch';
import { emptySearchOptions } from './SearchOptions';
import type { MessageSummary } from './Models';
import type { TdClient } from './TdClient';
import type { ChatStore } from './ChatStore';

export interface MediaMonth { label: string; messages: MessageSummary[]; }
export interface SharedMediaSnapshot {
  chatId: number; kind: string; busy: boolean; exhausted: boolean; limited: boolean; total: number;
  items: MessageSummary[]; months: MediaMonth[]; error: string;
}

export class SharedMedia {
  private search: MessageSearch;
  private store: ChatStore;
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  private unsubscribeStore: () => void;
  private stopped: boolean = false;
  constructor(client: TdClient, store: ChatStore) {
    this.search = new MessageSearch(client); this.store = store;
    this.unsubscribe = this.search.subscribe(() => this.changed());
    this.unsubscribeStore = store.subscribe(() => this.changed());
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  open(chatId: number, kind: string = 'photo'): Promise<void> {
    if (this.stopped) return Promise.reject(new Error('媒体库已关闭'));
    if (!Number.isSafeInteger(chatId) || chatId === 0 || !['photo', 'video', 'audio', 'document', 'url', 'animation'].includes(kind)) {
      return Promise.reject(new Error('请选择有效聊天和媒体类型'));
    }
    return this.search.search('', chatId, { ...emptySearchOptions(), kind });
  }
  more(): Promise<void> { return this.search.more(); }
  clear(): void { this.search.clear(); }
  snapshot(): SharedMediaSnapshot {
    const state = this.search.snapshot(), items = state.results.filter(message => state.options.kind === 'url' || message.media?.kind === state.options.kind);
    for (const message of items) {
      if (!message.media) continue;
      if (this.store.getChat(state.chatId)?.hasProtectedContent) message.media.canSave = false;
      this.store.registerMedia(message.media);
      message.media.file = this.store.getFile(message.media.file.id) || message.media.file;
      if (message.media.thumbnail) message.media.thumbnail = this.store.getFile(message.media.thumbnail.id) || message.media.thumbnail;
    }
    const months: MediaMonth[] = [];
    for (const message of items) {
      const date = new Date(message.date * 1000);
      const label = message.date > 0 && Number.isFinite(date.getTime()) ? `${date.getFullYear()} 年 ${date.getMonth() + 1} 月` : '日期未知';
      let month = months.find(value => value.label === label);
      if (!month) { month = { label, messages: [] }; months.push(month); }
      month.messages.push(message);
    }
    return { chatId: state.chatId, kind: state.options.kind, busy: state.busy, exhausted: state.exhausted,
      limited: state.limited, total: state.total, error: state.error, items, months };
  }
  adjacent(messageId: number, direction: number): MessageSummary | undefined {
    if (direction !== -1 && direction !== 1) return undefined;
    const items = this.snapshot().items, index = items.findIndex(message => message.id === messageId);
    if (index < 0) return undefined;
    for (let next = index + direction; next >= 0 && next < items.length; next += direction) {
      if (items[next].media?.file.completed && ['photo', 'video', 'animation'].includes(items[next].media!.kind)) return items[next];
    }
    return undefined;
  }
  stop(): void {
    if (this.stopped) return;
    this.stopped = true; this.unsubscribe(); this.unsubscribeStore(); this.search.stop(); this.listeners.clear();
  }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
}
