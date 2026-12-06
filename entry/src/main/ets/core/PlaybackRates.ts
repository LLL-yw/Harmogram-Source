// AVPlayer PlaybackSpeed enumerators are not numeric multipliers.
export function playbackRates(extended: boolean): number[] { return extended ? [1, 1.5, 2] : [1, 2]; }
export function playbackRateEnum(rate: number): number | undefined {
  return rate === 1 ? 1 : rate === 1.5 ? 6 : rate === 2 ? 4 : undefined;
}
export function playbackRateFromEnum(value: number): number | undefined {
  return value === 1 ? 1 : value === 6 ? 1.5 : value === 4 ? 2 : undefined;
}

// A native speedDone event carries no request ID. After an uncertain result this
// player must be retired before another request can safely accept a matching event.
export class PlaybackRateAck {
  private pending: { value: number; resolve: (rate: number) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> } | undefined;
  private retired: boolean = false;
  usable(): boolean { return !this.retired; }
  request(rate: number, apply: (value: number) => void, timeout: number = 2500): Promise<number> {
    const value = playbackRateEnum(rate);
    if (value === undefined || this.retired || this.pending) return Promise.reject(new Error('倍速暂不可用'));
    return new Promise<number>((resolve, reject) => {
      const timer = setTimeout(() => this.cancel(), timeout);
      this.pending = { value, resolve, reject, timer };
      try { apply(value); } catch (_) { this.cancel(); }
    });
  }
  confirm(value: number): boolean {
    const pending = this.pending;
    if (!pending || this.retired || pending.value !== value) return false;
    this.pending = undefined; clearTimeout(pending.timer);
    pending.resolve(playbackRateFromEnum(value) as number); return true;
  }
  cancel(): void {
    this.retired = true;
    const pending = this.pending; this.pending = undefined;
    if (pending) { clearTimeout(pending.timer); pending.reject(new Error('倍速未确认，请重新打开音频')); }
  }
}
