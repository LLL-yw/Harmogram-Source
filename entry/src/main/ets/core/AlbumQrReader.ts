import { isProxyLink } from './ProxyLinks';

export interface QrImageSource { pick(): Promise<string>; decode(uri: string): Promise<string[]>; }
export interface QrCandidate { id: number; label: string; }
export interface AlbumQrSnapshot { busy: boolean; candidates: QrCandidate[]; error: string; }

// Image URIs and decoded tokens stay private; the UI snapshot only exposes numbered labels.
export class AlbumQrReader {
  private source: QrImageSource;
  private epoch: number = 0;
  private stopped: boolean = false;
  private flight: Promise<void> | undefined;
  private values: string[] = [];
  private busy: boolean = false;
  private error: string = '';
  constructor(source: QrImageSource) { this.source = source; }
  snapshot(): AlbumQrSnapshot {
    return { busy: this.busy, error: this.error, candidates: this.values.map((value, index) => {
      const kind = isProxyLink(value) ? '代理配置' : /\/(?:\+|joinchat\/)/i.test(value) ? '群邀请' :
        /\/contact\//i.test(value) ? '联系人资料' : '资料或其他内容';
      return { id: this.epoch * 8 + index, label: `二维码 ${index + 1} · ${kind}` };
    }) };
  }
  scan(): Promise<void> {
    if (this.stopped) return Promise.reject(new Error('识码页面已关闭'));
    if (this.flight) return this.flight;
    const epoch = ++this.epoch; this.busy = true; this.values = []; this.error = '';
    const job = this.read(epoch).finally(() => {
      if (epoch === this.epoch && !this.stopped) this.busy = false;
      if (this.flight === job) this.flight = undefined;
    });
    this.flight = job; return job;
  }
  private async read(epoch: number): Promise<void> {
    try {
      const uri = await this.source.pick();
      if (!uri || this.stopped || epoch !== this.epoch) return;
      const values = await this.source.decode(uri);
      if (this.stopped || epoch !== this.epoch) return;
      const seen = new Set<string>();
      for (const raw of values) {
        if (typeof raw !== 'string') continue;
        const value = raw.trim();
        if (!value || value.length > 4096 || /[\u0000-\u001f\u007f]/.test(value) || seen.has(value)) continue;
        seen.add(value); this.values.push(value); if (this.values.length >= 8) break;
      }
      if (!this.values.length) this.error = '图片中未识别到可用二维码，请选择清晰的二维码图片';
    } catch (_) { if (!this.stopped && epoch === this.epoch) this.error = '图片识码失败，请重新选图；也可以粘贴 Telegram 链接'; }
  }
  value(id: number): string {
    const index = id - this.epoch * 8;
    if (this.stopped || this.busy || !Number.isSafeInteger(id) || index < 0 || index >= this.values.length) throw new Error('二维码已失效，请重新选图');
    return this.values[index];
  }
  clear(): void { ++this.epoch; this.busy = false; this.values = []; this.error = ''; }
  stop(): void { this.stopped = true; this.clear(); }
}
