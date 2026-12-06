import { numberValue } from './Models';
import type { ChatSummary, TdObject } from './Models';
import type { TdClient } from './TdClient';
import type { ChatStore } from './ChatStore';

export interface DiscoveredChat { chat: ChatSummary; source: string; }
export interface DiscoverySnapshot { query: string; busy: boolean; started: boolean; results: DiscoveredChat[]; error: string; }
interface ChatPage { ids: number[]; failed: boolean; }

export class ChatDiscovery {
  private client: TdClient;
  private store: ChatStore;
  private listeners: Set<() => void> = new Set<() => void>();
  private epoch: number = 0;
  private stopped: boolean = false;
  private state: DiscoverySnapshot = { query: '', busy: false, started: false, results: [], error: '' };
  constructor(client: TdClient, store: ChatStore) { this.client = client; this.store = store; }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): DiscoverySnapshot { return JSON.parse(JSON.stringify(this.state)) as DiscoverySnapshot; }
  async search(query: string): Promise<void> {
    if (this.stopped) throw new Error('连接已关闭');
    const value = query.trim().replace(/^@/, '');
    if (!value || value.length > 128 || /[\u0000-\u001f\u007f]/.test(value)) throw new Error('请输入 1–128 字的名称或用户名');
    const epoch = ++this.epoch;
    this.state = { query: value, started: true, busy: true, results: [], error: '' }; this.changed();
    const pages = await Promise.all([
      this.page(this.client.request('searchChats', { query: value, type_filter: null, limit: 40 })),
      this.page(this.client.request('searchPublicChats', { query: value, type_filter: null }))
    ]);
    if (this.stopped || epoch !== this.epoch) return;
    const seen = new Set<number>(), pending: { id: number; source: string }[] = [];
    pages.forEach((page, index) => page.ids.forEach(id => {
      if (!seen.has(id) && pending.length < 80) { seen.add(id); pending.push({ id, source: index === 0 ? 'known' : 'public' }); }
    }));
    let failed = pages.some(page => page.failed);
    for (let offset = 0; offset < pending.length; offset += 4) {
      const rows = await Promise.all(pending.slice(offset, offset + 4).map(async item => {
        try {
          const cached = this.store.getChat(item.id); if (cached) return { chat: cached, source: item.source };
          const revision = this.store.currentRevision(), chat = await this.client.request('getChat', { chat_id: item.id });
          if (this.stopped || epoch !== this.epoch) return undefined;
          if (chat['@type'] !== 'chat' || numberValue(chat.id) !== item.id) throw new Error('无效聊天');
          this.store.applySocialSnapshot({ '@type': 'updateNewChat', chat }, revision);
          const saved = this.store.getChat(item.id); return saved ? { chat: saved, source: item.source } : undefined;
        } catch (_) { failed = true; return undefined; }
      }));
      if (this.stopped || epoch !== this.epoch) return;
      rows.forEach(row => { if (row) this.state.results.push(row); });
      this.changed();
    }
    this.state.busy = false;
    if (failed) this.state.error = this.state.results.length ? '部分结果未能加载，请检查连接后重新搜索' : '搜索失败，请检查连接后重试';
    this.changed();
  }
  clear(): void { ++this.epoch; this.state = { query: '', busy: false, started: false, results: [], error: '' }; this.changed(); }
  stop(): void { this.stopped = true; this.clear(); this.listeners.clear(); }
  private async page(job: Promise<TdObject>): Promise<ChatPage> {
    try {
      const value = await job;
      if (value['@type'] !== 'chats' || !Array.isArray(value.chat_ids)) throw new Error('无效结果');
      return { ids: value.chat_ids.filter(id => typeof id === 'number' && Number.isSafeInteger(id) && id !== 0) as number[], failed: false };
    } catch (_) { return { ids: [], failed: true }; }
  }
  private changed(): void { this.listeners.forEach(listener => listener()); }
}
