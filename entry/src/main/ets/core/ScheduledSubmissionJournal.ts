// One unresolved create per account. Only the exact destination ID is retained; no text, selected date, title or draft is stored.
// Production integration must reserve before dispatch and retain unknown results for review.
export interface ScheduledSubmissionOwner { mode: 'demo' | 'live'; userId: number; }
export interface ScheduledSubmissionMarker extends ScheduledSubmissionOwner {
  operation: 'sendScheduledText'; chatId: number; token: string; createdAt: number;
}
export interface ScheduledSubmissionStorage {
  readonly maxBytes?: number;
  // Only confirmed absence returns undefined; locked/corrupt/unavailable storage rejects.
  read(namespace: string): Promise<string | undefined>;
  write(namespace: string, value: string): Promise<void>;
  // Platform CSPRNG: 16 bytes, lowercase hexadecimal. Never a clock/counter/Math.random.
  token(): Promise<string>;
}
interface Pending { chatId: number; token: string; createdAt: number; }
interface Document {
  version: number; operation: string; mode: string; userId: number; pending: Pending | null;
}
const validChat = (value: number): boolean => Number.isSafeInteger(value) && value !== 0;
const validTime = (value: number): boolean => Number.isSafeInteger(value) && value >= 0;
const validToken = (value: string): boolean => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
function key(owner: ScheduledSubmissionOwner): string {
  if (!owner || !['demo', 'live'].includes(owner.mode) || !Number.isSafeInteger(owner.userId) || owner.userId <= 0) throw new Error('定时文字提交保护的账号来源无效');
  return `harmogram.scheduled-text.v1.${owner.mode}.${owner.userId}`;
}
function checkedPending(value: Pending): Pending {
  if (!value || Object.keys(value).sort().join(',') !== 'chatId,createdAt,token' || !validChat(value.chatId) || !validToken(value.token) || !validTime(value.createdAt)) throw new Error('定时文字提交保护记录无效，不能忽略');
  return { chatId: value.chatId, token: value.token, createdAt: value.createdAt };
}
function checkedMarker(owner: ScheduledSubmissionOwner, value: ScheduledSubmissionMarker): Pending {
  if (!value || Object.keys(value).sort().join(',') !== 'chatId,createdAt,mode,operation,token,userId' || value.operation !== 'sendScheduledText' || value.mode !== owner.mode || value.userId !== owner.userId) throw new Error('定时文字提交保护已变化，旧账号确认不能清理');
  return checkedPending({ chatId: value.chatId, token: value.token, createdAt: value.createdAt });
}
function empty(owner: ScheduledSubmissionOwner): Document {
  return { version: 1, operation: 'sendScheduledText', mode: owner.mode, userId: owner.userId, pending: null };
}
function decode(raw: string | undefined, owner: ScheduledSubmissionOwner, maxBytes: number): Document {
  if (raw === undefined) return empty(owner);
  // Valid documents contain ASCII only. Reject oversize or non-ASCII rather than truncate.
  if (typeof raw !== 'string' || raw.length > maxBytes || /[^\x00-\x7f]/.test(raw)) throw new Error('定时文字提交保护记录无法读取');
  let doc: Document;
  try { doc = JSON.parse(raw) as Document; } catch (_) { throw new Error('定时文字提交保护记录损坏，不能自动清空'); }
  if (!doc || Object.keys(doc).sort().join(',') !== 'mode,operation,pending,userId,version' || doc.version !== 1 || doc.operation !== 'sendScheduledText' || doc.mode !== owner.mode || doc.userId !== owner.userId) throw new Error('定时文字提交保护与当前账号不符或格式无效');
  const result = empty(owner);
  result.pending = doc.pending === null ? null : checkedPending(doc.pending);
  return result;
}
function marker(owner: ScheduledSubmissionOwner, pending: Pending): ScheduledSubmissionMarker {
  return { operation: 'sendScheduledText', mode: owner.mode, userId: owner.userId, chatId: pending.chatId, token: pending.token, createdAt: pending.createdAt };
}
export class ScheduledSubmissionJournal {
  // Serializes this JS process, including service/actor replacement. Not a multiprocess lock.
  private static work: Promise<void> = Promise.resolve();
  private storage: ScheduledSubmissionStorage;
  private maxBytes: number;
  constructor(storage: ScheduledSubmissionStorage) {
    const limit = storage.maxBytes === undefined ? 1023 : storage.maxBytes;
    if (!Number.isInteger(limit) || limit < 1 || limit > 1023) throw new Error('定时文字提交保护存储容量无效');
    this.storage = storage; this.maxBytes = limit;
  }
  private serial<T>(operation: () => Promise<T>): Promise<T> {
    const result = ScheduledSubmissionJournal.work.then(operation);
    ScheduledSubmissionJournal.work = result.then(() => {}, () => {});
    return result;
  }
  load(owner: ScheduledSubmissionOwner): Promise<ScheduledSubmissionMarker | undefined> {
    const namespace = key(owner), bound = { ...owner };
    return this.serial(async () => {
      const doc = decode(await this.storage.read(namespace), bound, this.maxBytes);
      return doc.pending ? marker(bound, doc.pending) : undefined;
    });
  }
  reserve(owner: ScheduledSubmissionOwner, chatId: number, createdAt: number): Promise<ScheduledSubmissionMarker> {
    const namespace = key(owner), bound = { ...owner };
    if (!validChat(chatId) || !validTime(createdAt)) return Promise.reject(new Error('定时文字提交保护目标或时间无效'));
    return this.serial(async () => {
      const doc = decode(await this.storage.read(namespace), bound, this.maxBytes);
      if (doc.pending) throw new Error('存在未确认的定时文字创建，请先检查定时队列');
      const token = await this.storage.token();
      if (!validToken(token)) throw new Error('无法生成独立的定时文字提交令牌');
      doc.pending = { chatId, token, createdAt };
      await this.persist(namespace, doc, bound);
      return marker(bound, doc.pending);
    });
  }
  clear(owner: ScheduledSubmissionOwner, expected: ScheduledSubmissionMarker): Promise<void> {
    const namespace = key(owner), bound = { ...owner }, pending = checkedMarker(bound, expected);
    return this.serial(async () => {
      const doc = decode(await this.storage.read(namespace), bound, this.maxBytes);
      if (!doc.pending || doc.pending.chatId !== pending.chatId || doc.pending.token !== pending.token || doc.pending.createdAt !== pending.createdAt) throw new Error('定时文字提交保护已变化，旧确认不能清理新记录');
      doc.pending = null;
      await this.persist(namespace, doc, bound);
    });
  }
  private async persist(namespace: string, doc: Document, owner: ScheduledSubmissionOwner): Promise<void> {
    const encoded = JSON.stringify(doc);
    if (encoded.length > this.maxBytes) throw new Error('定时文字提交保护存储空间不足');
    await this.storage.write(namespace, encoded);
    const actual = decode(await this.storage.read(namespace), owner, this.maxBytes);
    if (JSON.stringify(actual) !== encoded) throw new Error('定时文字提交保护写入未确认，不能继续创建或解锁');
  }
}
