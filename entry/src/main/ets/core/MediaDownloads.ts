import type { TdClient } from './TdClient';
import type { ChatStore } from './ChatStore';
import type { TdObject } from './Models';

export class MediaDownloads {
  private generation = 0;
  private epochs = new Map<number, number>();
  private flights = new Map<number, Promise<void>>();
  private client: TdClient;
  private store: ChatStore;
  private cleaning: boolean = false;
  private stopped: boolean = false;
  constructor(client: TdClient, store: ChatStore) { this.client = client; this.store = store; }
  canStartDownload(): boolean { return !this.stopped && !this.cleaning && this.store.downloadingCount() < 3; }

  download(id: number): Promise<void> {
    if (this.stopped || this.cleaning) return Promise.reject(new Error(this.stopped ? '连接已关闭' : '缓存正在清理，请稍后下载'));
    const flight = this.flights.get(id);
    if (flight) return flight;
    const file = this.store.getFile(id);
    if (!file || id <= 0 || id > 2147483647 || !Number.isSafeInteger(id)) return Promise.reject(new Error('媒体文件不可用'));
    if (file.completed || file.downloading) return Promise.resolve();
    if (!file.canDownload) return Promise.reject(new Error('当前媒体无法下载'));
    if (this.store.downloadingCount() >= 3) return Promise.reject(new Error('已有 3 个下载，请稍后重试'));
    const generation = this.generation;
    const epoch = (this.epochs.get(id) || 0) + 1;
    this.epochs.set(id, epoch);
    this.store.patchFile(id, { downloading: true, error: '' });
    const revision = this.store.currentRevision();
    const request = this.client.request('downloadFile', { file_id: id, priority: 16, offset: 0, limit: 0, synchronous: false })
      .then((response) => {
        if (generation === this.generation && this.epochs.get(id) === epoch) this.store.applyFileSnapshot(response, revision);
      }).catch((error) => {
        if (generation === this.generation && this.epochs.get(id) === epoch) {
          this.store.patchFile(id, { downloading: false, error: error instanceof Error ? error.message : '下载失败，请重试' });
          throw error;
        }
      }).finally(() => { if (this.flights.get(id) === request) this.flights.delete(id); });
    this.flights.set(id, request);
    return request;
  }

  async cancel(id: number): Promise<void> {
    if (this.stopped || this.cleaning) throw new Error('连接已关闭或缓存正在清理');
    const generation = this.generation;
    const epoch = (this.epochs.get(id) || 0) + 1;
    this.epochs.set(id, epoch);
    this.flights.delete(id);
    await this.client.request('cancelDownloadFile', { file_id: id, only_if_pending: false });
    if (generation === this.generation && this.epochs.get(id) === epoch) this.store.patchFile(id, { downloading: false, error: '' });
  }

  async cleanup(action: () => Promise<TdObject>): Promise<TdObject> {
    if (this.stopped || this.cleaning || this.flights.size || this.store.transferringCount()) throw new Error('请等待当前上传或下载完成后再清理');
    this.cleaning = true;
    try { return await action(); } finally { this.cleaning = false; }
  }
  stop(): void { this.stopped = true; ++this.generation; this.epochs.clear(); this.flights.clear(); }
}
