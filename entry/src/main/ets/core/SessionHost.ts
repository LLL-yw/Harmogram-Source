export interface ManagedSession {
  start(): Promise<void>;
  stop(): Promise<void>;
}

// Serializes replacement of the platform's single native client, including startup cancellation.
export class SessionHost<T extends ManagedSession> {
  private active: T | undefined;
  private closing: Promise<void> | undefined;
  private epoch: number = 0;
  private closeFailure: Error | undefined;
  get current(): T | undefined { return this.active; }
  async connect(session: T): Promise<void> {
    if (session === this.active) return session.start();
    const epoch = ++this.epoch;
    try { await this.closeCurrent(); }
    catch (error) { await session.stop().catch(() => undefined); throw error; }
    if (epoch !== this.epoch) { await session.stop(); throw new Error('连接请求已取消'); }
    this.active = session;
    try {
      await session.start();
      if (epoch !== this.epoch || this.active !== session) throw new Error('连接请求已取消');
    } catch (error) {
      if (this.active === session) await this.closeCurrent().catch(() => undefined);
      throw error;
    }
  }
  stop(): Promise<void> { this.epoch++; return this.closeCurrent(); }
  private closeCurrent(): Promise<void> {
    const session = this.active;
    this.active = undefined;
    if (!session) return this.closing || (this.closeFailure ? Promise.reject(this.closeFailure) : Promise.resolve());
    const closing = Promise.resolve().then(() => session.stop()).catch(error => {
      this.closeFailure = new Error('客户端关闭失败，请重启应用后再连接');
      throw error;
    }).finally(() => {
      if (this.closing === closing) this.closing = undefined;
    });
    this.closing = closing;
    return closing;
  }
}
