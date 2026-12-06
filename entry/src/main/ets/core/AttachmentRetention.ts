export interface RetainedFile { name: string; size: number; }
export interface RetentionAdapter {
  read(): Promise<string[]>;
  save(names: string[]): Promise<void>;
  files(): RetainedFile[];
  remove(name: string): Promise<void>;
}
export interface RetentionSummary { bytes: number; reclaimableBytes: number; reclaimableCount: number; protectedBytes: number; }
export function safeAttachmentName(name: string): boolean {
  return /^\d+-\d+-[^/\\]+$/.test(name) && name.length <= 180 && !/[\u0000-\u001f]/.test(name);
}
// A positive allowlist of never-submitted files. Missing/corrupt records protect unknown files.
// Submission removes the allowlist entry durably BEFORE TDLib receives the path.
export class AttachmentRetention {
  private adapter: RetentionAdapter;
  private candidates = new Set<string>();
  private held = new Set<string>();
  private initialized: boolean = false;
  private tail: Promise<void> = Promise.resolve();
  constructor(adapter: RetentionAdapter) { this.adapter = adapter; }
  private async initialize(): Promise<void> {
    if (this.initialized) return;
    const names = await this.adapter.read();
    this.candidates = new Set(names.filter(safeAttachmentName)); this.initialized = true;
  }
  private queue<T>(action: () => Promise<T>): Promise<T> {
    const flight = this.tail.then(async () => { await this.initialize(); return action(); });
    this.tail = flight.then(() => undefined, () => undefined); return flight;
  }
  register(name: string): Promise<void> {
    return this.queue(async () => {
      if (!safeAttachmentName(name) || this.candidates.size >= 512) throw new Error('附件登记失败，请先清理未提交附件');
      const next = new Set(this.candidates); next.add(name);
      await this.adapter.save(Array.from(next)); this.candidates = next; this.held.add(name);
    });
  }
  protect(name: string): Promise<void> {
    return this.queue(async () => {
      if (!safeAttachmentName(name)) throw new Error('附件路径无效');
      if (this.candidates.has(name)) {
        const next = new Set(this.candidates); next.delete(name);
        await this.adapter.save(Array.from(next)); this.candidates = next;
      }
      this.held.delete(name);
    });
  }
  release(name: string): Promise<void> {
    return this.queue(async () => {
      if (!safeAttachmentName(name)) throw new Error('附件路径无效');
      if (!this.candidates.has(name)) return;
      // Keep it held if deletion fails; a later explicit cleanup can retry after restart.
      await this.adapter.remove(name);
      this.held.delete(name);
      const next = new Set(this.candidates); next.delete(name);
      await this.adapter.save(Array.from(next)); this.candidates = next;
    });
  }
  summary(): Promise<RetentionSummary> {
    return this.queue(async () => {
      let bytes = 0, reclaimableBytes = 0, reclaimableCount = 0;
      this.adapter.files().forEach(file => {
        bytes += file.size;
        if (this.candidates.has(file.name) && !this.held.has(file.name)) { reclaimableBytes += file.size; reclaimableCount++; }
      });
      return { bytes, reclaimableBytes, reclaimableCount, protectedBytes: bytes - reclaimableBytes };
    });
  }
  cleanup(): Promise<number> {
    return this.queue(async () => {
      const existing = new Set(this.adapter.files().map(file => file.name));
      let count = 0;
      for (const name of Array.from(this.candidates)) {
        if (this.held.has(name)) continue;
        if (existing.has(name)) { await this.adapter.remove(name); count++; }
        this.candidates.delete(name);
      }
      await this.adapter.save(Array.from(this.candidates)); return count;
    });
  }
}
