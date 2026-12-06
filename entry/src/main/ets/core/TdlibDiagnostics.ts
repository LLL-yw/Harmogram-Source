import { TdClient } from './TdClient';
import type { JsonTransport } from './TdClient';

export const PINNED_TDLIB_COMMIT: string = 'c15d3f5a5de6e3ba5839822c451152e5e18bb700';
export interface TdlibDiagnosticResult { version: string; commit: string; state: string; closed: boolean; }

// A separate, unconfigured client: no API credentials, database paths, phone
// numbers or network parameters are accepted or sent by this diagnostic.
export class TdlibDiagnostics {
  private factory: () => JsonTransport;
  private timeout: number;
  private client: TdClient | undefined;
  private flight: Promise<TdlibDiagnosticResult> | undefined;
  private epoch: number = 0;
  private closeFailed: boolean = false;
  constructor(factory: () => JsonTransport, timeout: number = 5000) { this.factory = factory; this.timeout = timeout; }
  run(): Promise<TdlibDiagnosticResult> {
    if (this.closeFailed) return Promise.reject(new Error('TDLib 关闭未完成，请重启应用后再检查'));
    if (this.flight) return this.flight;
    const epoch = ++this.epoch;
    const work = this.inspect(epoch).finally(() => { if (this.flight === work) this.flight = undefined; });
    this.flight = work; return work;
  }
  private async inspect(epoch: number): Promise<TdlibDiagnosticResult> {
    let result: TdlibDiagnosticResult | undefined;
    let failed: boolean = false;
    let client: TdClient | undefined;
    try {
      client = new TdClient(this.factory(), this.timeout);
      this.client = client;
      client.start();
      const quiet = await client.request('setLogVerbosityLevel', { new_verbosity_level: 0 });
      if (quiet['@type'] !== 'ok') throw new Error('Unexpected logging acknowledgement');
      const state = await client.request('getAuthorizationState');
      if (state['@type'] !== 'authorizationStateWaitTdlibParameters') throw new Error('Unexpected unconfigured client state');
      const values = await Promise.all([client.request('getOption', { name: 'version' }), client.request('getOption', { name: 'commit_hash' })]);
      if (values[0]['@type'] !== 'optionValueString' || typeof values[0].value !== 'string' || !/^\d+\.\d+\.\d+(?:[-+.][A-Za-z0-9.-]+)?$/.test(values[0].value) ||
        values[1]['@type'] !== 'optionValueString' || values[1].value !== PINNED_TDLIB_COMMIT) throw new Error('Unexpected library provenance');
      result = { version: values[0].value, commit: PINNED_TDLIB_COMMIT, state: 'authorizationStateWaitTdlibParameters', closed: false };
    } catch (_) { failed = true; }
    finally {
      try { await client?.stop(); } catch (_) { this.closeFailed = true; }
      if (this.client === client) this.client = undefined;
    }
    if (this.closeFailed) throw new Error('TDLib 关闭未完成，请重启应用后再检查');
    if (epoch !== this.epoch) throw new Error('TDLib 检查已取消');
    if (failed || !result) throw new Error('TDLib 本地检查失败，尚未验证请求回调或库来源');
    result.closed = true; return result;
  }
  stop(): Promise<void> { ++this.epoch; return this.client?.stop() || Promise.resolve(); }
}
