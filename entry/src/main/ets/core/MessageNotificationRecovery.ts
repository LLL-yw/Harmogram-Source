export interface RecoverableMessageNotifications { stop(): Promise<void>; clear(): Promise<void>; }
export interface MessageRecoverySnapshot { retained: number; pending: number; full: boolean; busy: boolean; }
interface RecoveryRow<T> { actor: T; retired: boolean; pending: boolean; flight?: Promise<void>; }

// Own controllers before they can publish. Failed retirement is retained and
// never retried implicitly; clearRetired is an explicit, connection-independent
// cleanup of those controllers' exact cards/agents, never current notifications.
export class MessageNotificationRecovery<T extends RecoverableMessageNotifications> {
  private rows = new Map<T, RecoveryRow<T>>(); private clearing?: Promise<void>;
  private listeners = new Set<() => void>();
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  canTrack(): boolean { return this.rows.size < 16; }
  track(actor: T): void {
    if (this.rows.has(actor)) return;
    if (!this.canTrack()) throw new Error('请先明确清理旧连接遗留提醒');
    this.rows.set(actor, { actor, retired: false, pending: false }); this.changed();
  }
  snapshot(): MessageRecoverySnapshot {
    const rows = Array.from(this.rows.values()).filter(row => row.retired);
    return { retained: rows.length, pending: rows.filter(row => row.pending).length, full: !this.canTrack(), busy: !!this.clearing };
  }
  retire(actor: T): Promise<void> {
    const row = this.rows.get(actor);
    if (!row) return Promise.reject(new Error('旧提醒控制器拥有权无法确认'));
    if (row.flight) return row.flight;
    row.retired = true; row.pending = true;
    const job = Promise.resolve().then(() => actor.stop()).then(() => { this.rows.delete(actor); })
      .catch(() => { /* Retain the only reference capable of exact cleanup. */ })
      .finally(() => { row.pending = false; this.changed(); });
    row.flight = job; this.changed(); return job;
  }
  clearRetired(): Promise<void> {
    if (this.clearing) return this.clearing;
    const selected = Array.from(this.rows.values()).filter(row => row.retired);
    const job = Promise.resolve().then(async () => {
      let failed = false;
      for (const row of selected) {
        await row.flight;
        if (this.rows.get(row.actor) !== row) continue;
        try { await row.actor.clear(); this.rows.delete(row.actor); }
        catch (_) { failed = true; }
      }
      if (failed) throw new Error('部分旧连接提醒仍未清除，请明确重试');
    }).finally(() => { if (this.clearing === job) this.clearing = undefined; this.changed(); });
    this.clearing = job; this.changed(); return job;
  }
}
