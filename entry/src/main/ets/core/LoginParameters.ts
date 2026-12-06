import { TdClient, TdError } from './TdClient';
import type { ClientConfig, TdObject } from './Models';
import { APP_VERSION } from './AppVersion';

export interface LoginParametersSnapshot {
  active: boolean;
  busy: boolean;
  stage: string;
  error: string;
  notice: string;
  canRetry: boolean;
}
export function emptyLoginParameters(): LoginParametersSnapshot {
  return { active: false, busy: false, stage: 'idle', error: '', notice: '', canRetry: false };
}

export class LoginParameters {
  private active: boolean = false;
  private stopped: boolean = false;
  private epoch: number = 0;
  private revision: number = 0;
  private stage: string = 'idle';
  private error: string = '';
  private notice: string = '';
  private flight: Promise<void> | undefined;
  private listeners = new Set<() => void>();
  private client: TdClient;
  private config: ClientConfig;
  private applyState: (state: TdObject) => void;
  private available: () => boolean;
  constructor(client: TdClient, config: ClientConfig,
    applyState: (state: TdObject) => void, available: () => boolean) {
    this.client = client; this.config = config; this.applyState = applyState; this.available = available;
  }

  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  snapshot(): LoginParametersSnapshot {
    return { active: this.active, busy: !!this.flight, stage: this.stage, error: this.error, notice: this.notice,
      canRetry: this.active && !this.flight && this.stage === 'failed' && this.available() && !this.stopped };
  }
  private current(epoch: number): boolean { return this.active && !this.stopped && this.epoch === epoch && this.available(); }
  observe(state: TdObject): void {
    if (this.stopped) return;
    ++this.revision;
    if (state['@type'] !== 'authorizationStateWaitTdlibParameters') {
      if (this.active) { ++this.epoch; this.active = false; this.flight = undefined; this.stage = 'idle'; this.error = ''; this.notice = ''; this.changed(); }
      return;
    }
    if (this.active || !this.available()) return;
    this.active = true; ++this.epoch; this.error = ''; this.notice = '';
    this.launch(true).catch(() => undefined);
  }
  retry(): Promise<void> {
    if (this.flight) return this.flight;
    if (!this.snapshot().canRetry) return Promise.reject(new Error('当前步骤不能重复初始化，请刷新状态或返回重新连接'));
    return this.launch(false);
  }
  private launch(initial: boolean): Promise<void> {
    const epoch = this.epoch;
    this.stage = initial ? 'submitting' : 'checking'; this.notice = '';
    // Install the flight before notifying subscribers or dispatching a synchronous transport.
    const work = Promise.resolve().then(() => initial ? this.submit(epoch) : this.checkAndRetry(epoch))
      .finally(() => { if (this.epoch === epoch && this.flight === work) { this.flight = undefined; this.changed(); } });
    this.flight = work; this.changed(); return work;
  }
  private async checkAndRetry(epoch: number): Promise<void> {
    if (!this.current(epoch)) return;
    const revision = this.revision;
    let state: TdObject;
    try {
      state = await this.client.request('getAuthorizationState');
      if (!/^authorizationState[A-Za-z]+$/.test(state['@type'])) throw new Error('Invalid authorization state');
    } catch (_) {
      if (!this.current(epoch)) return;
      this.stage = 'failed'; this.notice = '无法核对登录状态，请检查连接后再重试'; this.changed();
      throw new Error(this.notice);
    }
    if (!this.current(epoch)) return;
    if (this.revision !== revision) {
      this.stage = 'failed'; this.notice = '登录状态已更新，请再次核对后重试'; this.changed(); return;
    }
    this.applyState(state);
    if (!this.current(epoch)) return;
    await this.submit(epoch);
  }
  private async submit(epoch: number): Promise<void> {
    if (!this.current(epoch)) return;
    this.stage = 'submitting'; this.error = ''; this.notice = ''; this.changed();
    try {
      const result = await this.client.request('setTdlibParameters', {
        use_test_dc: false, database_directory: this.config.databaseDirectory,
        files_directory: this.config.filesDirectory, database_encryption_key: this.config.databaseEncryptionKey,
        use_file_database: true, use_chat_info_database: true, use_message_database: true,
        use_secret_chats: true, api_id: this.config.apiId, api_hash: this.config.apiHash,
        system_language_code: 'zh', device_model: 'HarmonyOS', system_version: 'HarmonyOS NEXT',
        application_version: `Harmogram ${APP_VERSION}`
      });
      if (!this.current(epoch)) return;
      if (result['@type'] !== 'ok') throw new Error('Unexpected initialization response');
      this.stage = 'awaiting'; this.notice = '初始化请求已确认，等待登录状态更新'; this.changed();
    } catch (error) {
      if (!this.current(epoch)) return;
      const rejected = error instanceof TdError && error.code >= 400 && error.code < 500 && error.code !== 408 && error.code !== 429;
      this.stage = rejected ? 'failed' : 'unknown';
      this.error = rejected ? '初始化参数被拒绝。请检查设置后重试，或返回修改 API 凭据。' : '初始化结果尚未确认。请刷新登录状态；如仍停留此步骤，请返回后重新连接。';
      this.notice = '';
      this.changed(); throw new Error(this.error);
    }
  }
  stop(): void {
    this.stopped = true; ++this.epoch; this.active = false; this.flight = undefined;
    this.stage = 'idle'; this.error = ''; this.notice = ''; this.changed();
  }
}
