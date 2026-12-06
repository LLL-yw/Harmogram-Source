import { parseProxyLink } from './ProxyLinks';
import type { ProxyDraft } from './ProxyService';

export interface ProxyImportCommands { refresh(): Promise<void>; save(draft: ProxyDraft, enable: boolean): Promise<void>; }
export interface ProxyImportSnapshot {
  ready: boolean; busy: boolean; saved: boolean; kind: string; server: string; port: number; hasAuth: boolean; error: string;
}
export class ProxyImportController {
  private commands: ProxyImportCommands;
  private draft: ProxyDraft | undefined;
  private busy: boolean = false;
  private saved: boolean = false;
  private stopped: boolean = false;
  private error: string = '';
  private generation: number = 0;
  private listeners = new Set<() => void>();
  constructor(commands: ProxyImportCommands) { this.commands = commands; }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  snapshot(): ProxyImportSnapshot {
    return { ready: !!this.draft, busy: this.busy, saved: this.saved, kind: this.draft?.kind || '', server: this.draft?.server || '',
      port: this.draft?.port || 0, hasAuth: !!(this.draft?.username || this.draft?.password || this.draft?.secret), error: this.error };
  }
  preview(input: string): void {
    if (this.stopped || this.busy) throw new Error('当前不能读取新链接');
    this.draft = undefined; this.error = ''; this.saved = false; ++this.generation;
    try { this.draft = parseProxyLink(input); }
    catch (error) { this.error = error instanceof Error ? error.message : '代理链接无效'; throw error; }
    finally { this.changed(); }
  }
  async confirm(enable: boolean): Promise<void> {
    if (this.stopped || this.busy || !this.draft) throw new Error('请先预览代理链接');
    const generation = this.generation, draft = this.draft;
    this.busy = true; this.error = ''; this.changed();
    try {
      await this.commands.refresh();
      if (this.stopped || generation !== this.generation) throw new Error('导入已取消');
      await this.commands.save(draft, enable);
      if (this.stopped || generation !== this.generation) throw new Error('导入已取消');
      this.saved = true;
    } catch (_) {
      this.error = '代理导入未确认，请返回列表刷新后核对，避免重复添加';
      throw new Error(this.error);
    } finally {
      // Even uncertain outcomes consume this confirmation; never send twice automatically.
      this.draft = undefined; this.busy = false; this.changed();
    }
  }
  cancel(): void { ++this.generation; this.draft = undefined; this.saved = false; this.error = ''; this.changed(); }
  stop(): void { this.stopped = true; this.cancel(); this.listeners.clear(); }
}
