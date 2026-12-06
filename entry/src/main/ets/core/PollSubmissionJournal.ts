// Storage protocol. Native adapter is independently diagnosed before PollCreation integration.
// No question, option, answer, explanation, or chat draft belongs in this journal.
export interface PollSubmissionOwner { mode: 'demo' | 'live'; userId: number; }
export interface PollSubmissionMarker { chatId: number; token: string; createdAt: number; }
export interface PollSubmissionStorage {
  readonly maxBytes?: number;
  // undefined only for confirmed absence. Locked/corrupt/unavailable storage must reject.
  // Namespace is an internal logical key, not a plaintext Asset alias containing an account ID.
  read(namespace: string): Promise<string | undefined>;
  // Native adapter must protect contents and finish its persistence operation before resolving.
  // Readback below is API-state confirmation, not a guarantee against sudden power loss.
  write(namespace: string, value: string): Promise<void>;
  // 16 bytes from the platform CSPRNG, lowercase hex. No clocks/counters/Math.random in production.
  token(): Promise<string>;
}
interface JournalDocument { version: number; mode: string; userId: number; markers: PollSubmissionMarker[]; }
const MAX_MARKERS = 128;
const validId = (value: number): boolean => Number.isSafeInteger(value) && value !== 0;
const validTime = (value: number): boolean => Number.isSafeInteger(value) && value >= 0;
const validToken = (value: string): boolean => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
function namespace(owner: PollSubmissionOwner): string {
  if (!owner || !['demo', 'live'].includes(owner.mode) || !Number.isSafeInteger(owner.userId) || owner.userId <= 0) throw new Error('提交保护的账号来源无效');
  return `harmogram.poll-submission.v1.${owner.mode}.${owner.userId}`;
}
function checkedMarker(value: PollSubmissionMarker): PollSubmissionMarker {
  if (!value || !validId(value.chatId) || !validToken(value.token) || !validTime(value.createdAt) || Object.keys(value).sort().join(',') !== 'chatId,createdAt,token') throw new Error('提交保护记录无效，不能忽略旧记录');
  return { chatId: value.chatId, token: value.token, createdAt: value.createdAt };
}
function decode(raw: string | undefined, owner: PollSubmissionOwner): JournalDocument {
  if (raw === undefined) return { version: 1, mode: owner.mode, userId: owner.userId, markers: [] };
  if (typeof raw !== 'string' || raw.length > 24000) throw new Error('提交保护记录无法读取');
  let doc: JournalDocument;
  try { doc = JSON.parse(raw) as JournalDocument; } catch (_) { throw new Error('提交保护记录损坏，不能自动清空'); }
  if (!doc || Object.keys(doc).sort().join(',') !== 'markers,mode,userId,version' || doc.version !== 1 || doc.mode !== owner.mode || doc.userId !== owner.userId || !Array.isArray(doc.markers) || doc.markers.length > MAX_MARKERS) throw new Error('提交保护记录与当前账号不符或格式无效');
  const markers = doc.markers.map(checkedMarker);
  if (new Set(markers.map(item => item.chatId)).size !== markers.length || new Set(markers.map(item => item.token)).size !== markers.length) throw new Error('提交保护记录重复，不能覆盖');
  return { version: 1, mode: owner.mode, userId: owner.userId, markers };
}
export class PollSubmissionJournal {
  // Across actor/service replacements too: an old read/clear cannot race a new reservation.
  private static work: Promise<void> = Promise.resolve();
  private storage: PollSubmissionStorage;
  private maxBytes: number;
  constructor(storage: PollSubmissionStorage) {
    const limit = storage.maxBytes === undefined ? 24000 : storage.maxBytes;
    if (!Number.isInteger(limit) || limit < 1 || limit > 24000) throw new Error('提交保护存储容量无效');
    this.storage = storage; this.maxBytes = limit;
  }
  private serial<T>(operation: () => Promise<T>): Promise<T> {
    const result = PollSubmissionJournal.work.then(operation);
    PollSubmissionJournal.work = result.then(() => {}, () => {});
    return result;
  }
  load(owner: PollSubmissionOwner, chatId: number): Promise<PollSubmissionMarker | undefined> {
    const key = namespace(owner), bound = { ...owner };
    if (!validId(chatId)) return Promise.reject(new Error('聊天来源无效'));
    return this.serial(async () => {
      const marker = decode(await this.storage.read(key), bound).markers.find(item => item.chatId === chatId);
      return marker ? { ...marker } : undefined;
    });
  }
  reserve(owner: PollSubmissionOwner, chatId: number, createdAt: number): Promise<PollSubmissionMarker> {
    const key = namespace(owner), bound = { ...owner };
    if (!validId(chatId) || !validTime(createdAt)) return Promise.reject(new Error('提交保护来源或时间无效'));
    return this.serial(async () => {
      const doc = decode(await this.storage.read(key), bound);
      if (doc.markers.some(item => item.chatId === chatId)) throw new Error('此聊天存在未确认提交，请先检查聊天记录');
      if (doc.markers.length >= MAX_MARKERS) throw new Error('未确认提交过多，请先检查已有记录');
      const token = await this.storage.token();
      if (!validToken(token) || doc.markers.some(item => item.token === token)) throw new Error('无法生成独立的提交保护令牌');
      const marker = { chatId, token, createdAt };
      doc.markers.push(marker);
      await this.persist(key, doc, bound);
      return { ...marker };
    });
  }
  clear(owner: PollSubmissionOwner, marker: PollSubmissionMarker): Promise<void> {
    const key = namespace(owner), bound = { ...owner }, expected = checkedMarker(marker);
    return this.serial(async () => {
      const doc = decode(await this.storage.read(key), bound), existing = doc.markers.find(item => item.chatId === expected.chatId);
      if (!existing || existing.token !== expected.token || existing.createdAt !== expected.createdAt) throw new Error('提交保护已变化，旧确认不能清理新记录');
      doc.markers = doc.markers.filter(item => item.chatId !== expected.chatId);
      await this.persist(key, doc, bound);
    });
  }
  private async persist(key: string, doc: JournalDocument, owner: PollSubmissionOwner): Promise<void> {
    const encoded = JSON.stringify(doc);
    // The checked document consists entirely of ASCII, so length equals UTF-8 byte count.
    if (encoded.length > this.maxBytes) throw new Error('提交保护存储空间不足，请先检查已有记录');
    await this.storage.write(key, encoded);
    const actual = decode(await this.storage.read(key), owner);
    if (JSON.stringify(actual) !== encoded) throw new Error('提交保护写入未确认，不能继续发送或解锁');
  }
}
