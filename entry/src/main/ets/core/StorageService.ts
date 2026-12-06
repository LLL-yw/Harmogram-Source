import { asObject } from './Models';
import type { TdObject } from './Models';
import type { TdClient } from './TdClient';

export interface CacheKind { kind: string; bytes: number; count: number; }
export interface CacheChat { chatId: number; bytes: number; count: number; mediaBytes: number; mediaCount: number; types: CacheKind[]; }
export interface StorageSnapshot {
  busy: boolean; loaded: boolean; bytes: number; count: number; mediaBytes: number; mediaCount: number;
  databaseBytes: number; chats: CacheChat[]; error: string;
}
export interface CachePlan { id: number; chatId: number; kind: string; bytes: number; count: number; }
export interface CacheGuard { cleanup(action: () => Promise<TdObject>): Promise<TdObject>; }
const kinds = ['photo', 'video', 'audio', 'document', 'voice'];
function fileType(kind: string): TdObject {
  switch (kind) {
    case 'photo': return { '@type': 'fileTypePhoto' };
    case 'video': return { '@type': 'fileTypeVideo' };
    case 'audio': return { '@type': 'fileTypeAudio' };
    case 'voice': return { '@type': 'fileTypeVoiceNote' };
    case 'document': return { '@type': 'fileTypeDocument' };
    default: throw new Error('不支持的缓存类型');
  }
}
function natural(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error('缓存统计格式无效');
  return value;
}
function decode(value: TdObject): { bytes: number; count: number; chats: CacheChat[] } {
  if (value['@type'] !== 'storageStatistics' || !Array.isArray(value.by_chat) || value.by_chat.length > 101) throw new Error('缓存统计格式无效');
  const seen = new Set<number>();
  const chats = value.by_chat.map(raw => {
    const item = asObject(raw), chatId = item.chat_id;
    if (typeof chatId !== 'number' || !Number.isSafeInteger(chatId) || seen.has(chatId) || !Array.isArray(item.by_file_type)) throw new Error('缓存统计格式无效');
    seen.add(chatId);
    const types: CacheKind[] = [];
    for (const rawType of item.by_file_type) {
      const entry = asObject(rawType), type = asObject(entry.file_type)['@type'];
      const kind = kinds.find(name => fileType(name)['@type'] === type);
      if (!kind) continue;
      if (types.some(value => value.kind === kind)) throw new Error('缓存统计格式无效');
      types.push({ kind, bytes: natural(entry.size), count: natural(entry.count) });
    }
    return { chatId, bytes: natural(item.size), count: natural(item.count), types,
      mediaBytes: types.reduce((sum, type) => sum + type.bytes, 0), mediaCount: types.reduce((sum, type) => sum + type.count, 0) };
  });
  return { bytes: natural(value.size), count: natural(value.count), chats };
}

// Delegates only managed media cache to TDLib; never walks or unlinks app/album/source directories.
export class StorageService {
  private client: TdClient;
  private guard: CacheGuard;
  private state: StorageSnapshot = { busy: false, loaded: false, bytes: 0, count: 0, mediaBytes: 0, mediaCount: 0, databaseBytes: 0, chats: [], error: '' };
  private listeners = new Set<() => void>();
  private epoch: number = 0;
  private stopped: boolean = false;
  private flight: Promise<void> | undefined;
  private plan: CachePlan | undefined;
  private sequence: number = 0;
  constructor(client: TdClient, guard: CacheGuard) { this.client = client; this.guard = guard; }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): StorageSnapshot { return JSON.parse(JSON.stringify(this.state)) as StorageSnapshot; }
  refresh(): Promise<void> {
    if (this.stopped) return Promise.reject(new Error('连接已关闭'));
    if (this.flight) return this.flight;
    if (this.state.busy) return Promise.reject(new Error('缓存正在清理'));
    const epoch = ++this.epoch; this.plan = undefined; this.state.busy = true; this.state.error = ''; this.changed();
    const job = this.load(epoch).catch(() => { if (epoch === this.epoch && !this.stopped) this.state.error = '缓存统计失败，请刷新重试'; })
      .finally(() => { if (this.flight === job) this.flight = undefined; if (epoch === this.epoch && !this.stopped) { this.state.busy = false; this.changed(); } });
    this.flight = job; return job;
  }
  private async load(epoch: number): Promise<void> {
    const [statistics, fast] = await Promise.all([this.client.request('getStorageStatistics', { chat_limit: 100 }), this.client.request('getStorageStatisticsFast')]);
    const result = decode(statistics);
    if (fast['@type'] !== 'storageStatisticsFast') throw new Error('缓存统计格式无效');
    const databaseBytes = natural(fast.database_size);
    if (epoch !== this.epoch || this.stopped) return;
    this.state = { ...this.state, loaded: true, bytes: result.bytes, count: result.count, databaseBytes, chats: result.chats,
      mediaBytes: result.chats.reduce((sum, chat) => sum + chat.mediaBytes, 0), mediaCount: result.chats.reduce((sum, chat) => sum + chat.mediaCount, 0) };
  }
  preview(chatId: number = 0, kind: string = 'all'): CachePlan {
    if (this.stopped || this.state.busy || !this.state.loaded) throw new Error('请先刷新缓存统计');
    if (!Number.isSafeInteger(chatId) || (chatId !== 0 && !this.state.chats.some(chat => chat.chatId === chatId)) || (kind !== 'all' && !kinds.includes(kind))) throw new Error('缓存范围已变化，请重新选择');
    const chats = chatId ? this.state.chats.filter(chat => chat.chatId === chatId) : this.state.chats;
    const types = chats.flatMap(chat => chat.types).filter(type => kind === 'all' || type.kind === kind);
    const plan = { id: ++this.sequence, chatId, kind, bytes: types.reduce((sum, type) => sum + type.bytes, 0), count: types.reduce((sum, type) => sum + type.count, 0) };
    if (!plan.count) throw new Error('所选范围没有可清理的媒体缓存');
    this.plan = plan; return { ...plan };
  }
  cancel(): void { this.plan = undefined; }
  async clear(planId: number, prepare: () => Promise<void>): Promise<{ bytes: number; count: number }> {
    const plan = this.plan;
    if (this.stopped || this.state.busy || !plan || plan.id !== planId) throw new Error('清理确认已失效，请重新选择');
    const epoch = ++this.epoch; this.plan = undefined; this.state.busy = true; this.state.error = ''; this.changed();
    let deleted = { bytes: 0, count: 0 };
    try {
      const response = await this.guard.cleanup(async () => {
        await prepare();
        if (this.stopped || epoch !== this.epoch) throw new Error('连接已关闭');
        return this.client.request('optimizeStorage', { size: 0, ttl: 0, count: 0, immunity_delay: 0,
          file_types: (plan.kind === 'all' ? kinds : [plan.kind]).map(fileType), chat_ids: plan.chatId ? [plan.chatId] : [],
          exclude_chat_ids: [], return_deleted_file_statistics: true, chat_limit: 100 });
      });
      const result = decode(response); deleted = { bytes: result.bytes, count: result.count };
      if (!this.stopped && epoch === this.epoch) await this.load(epoch);
      return deleted;
    } catch (_) {
      if (!this.stopped && epoch === this.epoch) this.state.error = '缓存清理或刷新未完成，请刷新统计后重试';
      throw new Error('缓存清理或刷新未完成，请刷新统计后重试');
    } finally { if (epoch === this.epoch && !this.stopped) { this.state.busy = false; this.changed(); } }
  }
  stop(): void { this.stopped = true; ++this.epoch; this.plan = undefined; this.listeners.clear(); }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
}
