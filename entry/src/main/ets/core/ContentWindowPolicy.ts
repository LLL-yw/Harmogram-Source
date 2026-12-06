// Serializes a window's privacy changes and gates content until the OS confirms them.
export interface PrivacyWindowAdapter { setPrivacy(enabled: boolean): Promise<void>; }
export interface ContentWindowState {
  required: boolean; applied: boolean | null; busy: boolean; attached: boolean;
  canRevealProtected: boolean; error: string; stopped: boolean;
}
export class ContentWindowPolicy {
  private adapter: PrivacyWindowAdapter | undefined;
  private surfaces = new Set<string>();
  private applied: boolean | null = null;
  private busy: boolean = false;
  private error: string = '';
  private stopped: boolean = false;
  private generation: number = 0;
  private listeners = new Set<() => void>();
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  has(surface: string): boolean { return this.surfaces.has(surface); }
  snapshot(): ContentWindowState {
    const required = this.surfaces.size > 0;
    return { required, applied: this.applied, busy: this.busy, attached: !!this.adapter, stopped: this.stopped,
      canRevealProtected: !this.stopped && required && !!this.adapter && this.applied === true && !this.busy && !this.error, error: this.error };
  }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  attach(adapter: PrivacyWindowAdapter | undefined): void {
    if (this.stopped || adapter === this.adapter) return;
    ++this.generation; this.adapter = adapter; this.applied = null; this.busy = false; this.error = '';
    this.changed(); this.pump();
  }
  // Call before exposing the surface. Unknown protection metadata is required by default.
  require(surface: string, required: boolean = true): void {
    if (this.stopped || !surface || surface.length > 128) return;
    const before = this.surfaces.has(surface);
    if (required) this.surfaces.add(surface); else this.surfaces.delete(surface);
    if (before === required) return;
    this.error = ''; this.changed(); this.pump();
  }
  release(surface: string): void { this.require(surface, false); }
  retry(): void { if (!this.stopped) { this.error = ''; this.changed(); this.pump(); } }
  stop(): void {
    if (this.stopped) return;
    this.stopped = true; ++this.generation; this.adapter = undefined; this.applied = null; this.busy = false; this.error = ''; this.surfaces.clear();
    this.changed(); this.listeners.clear();
  }
  private pump(): void {
    if (this.stopped || this.busy || !this.adapter || this.error) return;
    const desired = this.surfaces.size > 0;
    if (this.applied === desired || (!desired && this.applied === null)) return;
    const generation = this.generation, adapter = this.adapter;
    this.busy = true; this.changed();
    this.run(adapter, generation).catch(() => undefined);
  }
  private async run(adapter: PrivacyWindowAdapter, generation: number): Promise<void> {
    try {
      do {
        const desired = this.surfaces.size > 0;
        await adapter.setPrivacy(desired);
        if (this.stopped || generation !== this.generation) return;
        this.applied = desired;
      } while (this.applied !== (this.surfaces.size > 0));
    } catch (_) {
      if (!this.stopped && generation === this.generation) { this.applied = null; this.error = '窗口保护未确认，受保护内容保持隐藏'; }
    } finally {
      if (!this.stopped && generation === this.generation) { this.busy = false; this.changed(); }
    }
  }
}
