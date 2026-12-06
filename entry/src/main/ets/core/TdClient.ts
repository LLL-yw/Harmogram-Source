import { asObject, textValue } from './Models';
import type { TdObject } from './Models';

export interface JsonTransport {
  readonly synthetic?: boolean;
  simulateNotification?(): boolean;
  start(onEvent: (event: string) => void): void;
  send(request: string): void;
  stop(): Promise<void>;
}

export class TdError extends Error {
  code: number;
  constructor(code: number, message: string) {
    super(message);
    this.name = 'TdError';
    this.code = code;
  }
}

interface PendingRequest {
  resolve: (response: TdObject) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class TdClient {
  private transport: JsonTransport;
  get synthetic(): boolean { return this.transport.synthetic === true; }
  get connectionGeneration(): number { return this.running && !this.stopping ? this.generation : 0; }
  get demoNotificationGeneration(): number {
    return this.running && !this.stopping && this.synthetic && typeof this.transport.simulateNotification === 'function' ? this.generation : 0;
  }
  triggerDemoNotification(generation: number): void {
    if (!Number.isSafeInteger(generation) || generation <= 0 || this.demoNotificationGeneration !== generation) throw new Error('离线提醒来源已变化');
    if (this.transport.simulateNotification?.() !== true || this.demoNotificationGeneration !== generation) throw new Error('合成提醒触发结果无法确认');
  }
  private running: boolean = false;
  private generation: number = 0;
  private sequence: number = 0;
  private pending = new Map<string, PendingRequest>();
  private listeners = new Set<(update: TdObject) => void>();
  private stopping: Promise<void> | undefined;
  private timeoutMs: number;
  private maxPending: number;

  constructor(transport: JsonTransport, timeoutMs: number = 20000, maxPending: number = 128) {
    this.transport = transport;
    this.timeoutMs = timeoutMs;
    this.maxPending = maxPending;
  }

  start(): void {
    if (this.running) return;
    if (this.stopping) throw new Error('连接正在关闭，请稍后重试');
    const generation = ++this.generation;
    this.running = true;
    try {
      this.transport.start((event: string) => {
        if (this.running && this.generation === generation) this.receive(event);
      });
    } catch (error) {
      this.running = false;
      throw error;
    }
  }

  subscribe(listener: (update: TdObject) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  request(method: string, fields: { [key: string]: unknown } = {}): Promise<TdObject> {
    if (!this.running) return Promise.reject(new Error('Telegram 连接尚未启动'));
    if (this.pending.size >= this.maxPending) return Promise.reject(new Error('请求过多，请稍后重试'));
    const extra = `${this.generation}:${++this.sequence}`;
    return new Promise<TdObject>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(extra);
        reject(new TdError(408, '请求超时，请检查网络后重试'));
      }, this.timeoutMs);
      this.pending.set(extra, { resolve, reject, timer });
      try {
        this.transport.send(JSON.stringify({ ...fields, '@type': method, '@extra': extra }));
      } catch (error) {
        clearTimeout(timer);
        this.pending.delete(extra);
        reject(error instanceof Error ? error : new Error('发送请求失败'));
      }
    });
  }

  private receive(payload: string): void {
    let response: TdObject;
    try {
      response = asObject(JSON.parse(payload));
    } catch {
      return;
    }
    if (!response['@type']) return;
    const extra = textValue(response['@extra']);
    const request = this.pending.get(extra);
    if (request) {
      this.pending.delete(extra);
      clearTimeout(request.timer);
      if (response['@type'] === 'error') {
        request.reject(new TdError(Number(response.code), textValue(response.message, 'Telegram 请求失败')));
      } else {
        request.resolve(response);
      }
    }
    if (response['@type'].startsWith('update')) {
      // Apply updates synchronously, preserving native receive order. Only UI notifications are batched.
      this.listeners.forEach((listener) => listener(response));
    }
  }

  stop(): Promise<void> {
    if (this.stopping) return this.stopping;
    if (!this.running) return Promise.resolve();
    this.running = false;
    ++this.generation;
    this.pending.forEach((request) => {
      clearTimeout(request.timer);
      request.reject(new Error('Telegram 连接已关闭'));
    });
    this.pending.clear();
    this.stopping = Promise.resolve().then(() => this.transport.stop()).finally(() => {
      this.stopping = undefined;
    });
    return this.stopping;
  }
}
