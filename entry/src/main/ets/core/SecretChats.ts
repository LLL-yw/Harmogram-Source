import { asObject } from './Models';
import type { ChatSummary, TdObject } from './Models';
import { TdClient } from './TdClient';
import { ChatStore } from './ChatStore';

export interface SecretInfo { chatId: number; secretId: number; userId: number; state: string; fingerprint: string; layer: number; ttl: number; }
export function secretFingerprint(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9+/]{48}$/.test(value)) throw new Error('秘密聊天密钥指纹无效');
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', bytes: number[] = [];
  for (let i = 0; i < value.length; i += 4) {
    const n = (alphabet.indexOf(value[i]) << 18) | (alphabet.indexOf(value[i + 1]) << 12) | (alphabet.indexOf(value[i + 2]) << 6) | alphabet.indexOf(value[i + 3]);
    bytes.push(n >>> 16, (n >>> 8) & 255, n & 255);
  }
  return bytes.slice(0, 32).map(byte => byte.toString(16).padStart(2, '0').toUpperCase()).join(' ');
}
function positive(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0; }
function decode(value: TdObject): { id: number; userId: number; state: string; fingerprint: string; layer: number } {
  const state = asObject(value.state)['@type'];
  if (value['@type'] !== 'secretChat' || !positive(value.id) || value.id > 2147483647 || !positive(value.user_id) ||
    !['secretChatStatePending', 'secretChatStateReady', 'secretChatStateClosed'].includes(state) || typeof value.is_outbound !== 'boolean' ||
    typeof value.layer !== 'number' || !Number.isInteger(value.layer) || value.layer < 0 || value.layer > 2147483647) throw new Error('秘密聊天状态格式无效');
  return { id: value.id, userId: value.user_id, state, layer: value.layer, fingerprint: state === 'secretChatStateReady' ? secretFingerprint(value.key_hash) : '' };
}
export class SecretChats {
  private client: TdClient;
  private store: ChatStore;
  private allowed: () => boolean;
  private owner = 0;
  private epoch = 0;
  private stopped = false;
  private changing = false;
  private uncertain = new Set<number>();
  private metadata = new Map<number, string>();
  private chatRevisions = new Map<number, number>();
  private proofs = new Map<number, SecretInfo>();
  private flights = new Map<number, Promise<SecretInfo>>();
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  constructor(client: TdClient, store: ChatStore, allowed: () => boolean) {
    this.client = client; this.store = store; this.allowed = allowed;
    this.unsubscribe = client.subscribe(update => {
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') { this.suspend(); this.owner = 0; this.uncertain.clear(); return; }
      if (update['@type'] === 'updateChatMessageAutoDeleteTime' && typeof update.chat_id === 'number') {
        this.chatRevisions.set(update.chat_id, (this.chatRevisions.get(update.chat_id) || 0) + 1); this.proofs.delete(update.chat_id); this.changed(); return;
      }
      if (update['@type'] !== 'updateSecretChat') return;
      const raw = asObject(update.secret_chat);
      let encoded = '';
      try { encoded = JSON.stringify(decode(raw)); } catch (_) {}
      if (!positive(raw.id) || this.metadata.get(raw.id) === encoded) return;
      this.metadata.set(raw.id, encoded);
      this.proofs.forEach((proof, chatId) => { if (proof.secretId === raw.id) this.proofs.delete(chatId); });
      this.changed();
    });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  private guard(epoch: number, current: () => boolean): void { if (this.stopped || epoch !== this.epoch || !this.allowed() || !current()) throw new Error('秘密聊天操作已结束'); }
  private async account(epoch: number, current: () => boolean): Promise<void> {
    const me = await this.client.request('getMe'); this.guard(epoch, current);
    if (me['@type'] !== 'user' || !positive(me.id) || this.owner && this.owner !== me.id) { this.suspend(); throw new Error('当前账号已变化'); }
    this.owner = me.id;
  }
  canSend(chatId: number): boolean {
    const proof = this.proofs.get(chatId), chat = this.store.getChat(chatId);
    return !this.stopped && this.allowed() && !!proof && proof.state === 'secretChatStateReady' && chat?.kind === 'secret' && chat.secretId === proof.secretId && chat.peerId === proof.userId;
  }
  inspect(chatId: number, current: () => boolean = () => true): Promise<SecretInfo> {
    const previous = this.flights.get(chatId);
    if (previous) return previous.then(info => { this.guard(this.epoch, current); return { ...info }; });
    const epoch = this.epoch;
    const job = this.read(chatId, epoch, current).catch(error => { if (epoch === this.epoch) { this.proofs.delete(chatId); this.changed(); } throw error; })
      .finally(() => { if (this.flights.get(chatId) === job) this.flights.delete(chatId); });
    this.flights.set(chatId, job); return job;
  }
  private async read(chatId: number, epoch: number, current: () => boolean): Promise<SecretInfo> {
    if (!Number.isSafeInteger(chatId) || !chatId) throw new Error('秘密聊天不可用');
    this.guard(epoch, current); await this.account(epoch, current);
    const chatRevision = this.chatRevisions.get(chatId) || 0;
    const revision = this.store.currentRevision(), chat = await this.client.request('getChat', { chat_id: chatId }); this.guard(epoch, current);
    const type = asObject(chat.type);
    if (chat['@type'] !== 'chat' || chat.id !== chatId || type['@type'] !== 'chatTypeSecret' || !positive(type.secret_chat_id) || type.secret_chat_id > 2147483647 || !positive(type.user_id) ||
      typeof chat.message_auto_delete_time !== 'number' || !Number.isInteger(chat.message_auto_delete_time) || chat.message_auto_delete_time < 0 || chat.message_auto_delete_time > 31536000) throw new Error('秘密聊天来源信息无效');
    const before = this.metadata.get(type.secret_chat_id);
    const value = await this.client.request('getSecretChat', { secret_chat_id: type.secret_chat_id }); this.guard(epoch, current);
    const secret = decode(value);
    if (secret.id !== type.secret_chat_id || secret.userId !== type.user_id || this.metadata.get(secret.id) !== before) throw new Error('秘密聊天状态已变化，请刷新');
    await this.account(epoch, current);
    if (this.metadata.get(secret.id) !== before || (this.chatRevisions.get(chatId) || 0) !== chatRevision) throw new Error('秘密聊天状态已变化，请刷新');
    this.store.applySocialSnapshot({ '@type': 'updateNewChat', chat }, revision);
    const stored = this.store.getChat(chatId);
    if (stored?.kind !== 'secret' || stored.secretId !== secret.id || stored.peerId !== secret.userId) throw new Error('秘密聊天目标已变化');
    const info: SecretInfo = { chatId, secretId: secret.id, userId: secret.userId, state: secret.state, fingerprint: secret.fingerprint, layer: secret.layer, ttl: chat.message_auto_delete_time };
    this.metadata.set(secret.id, JSON.stringify(secret)); this.proofs.set(chatId, info); this.changed(); return { ...info };
  }
  async verify(chatId: number): Promise<void> {
    const expected = this.proofs.get(chatId), epoch = this.epoch;
    if (!expected || !this.canSend(chatId)) throw new Error('请先刷新秘密聊天密钥与状态');
    const fresh = await this.inspect(chatId); this.guard(epoch, () => true);
    if (JSON.stringify(fresh) !== JSON.stringify(expected)) {
      this.proofs.delete(chatId); this.changed(); throw new Error('秘密聊天密钥或销毁设置已变化，请重新核对');
    }
    if (!this.canSend(chatId)) throw new Error('秘密聊天尚未就绪或已经结束');
  }
  async create(userId: number, current: () => boolean): Promise<ChatSummary> {
    const epoch = this.epoch;
    if (!positive(userId) || this.changing || this.uncertain.has(userId) || this.uncertain.size >= 50) throw new Error('请先检查是否已有等待中的秘密聊天');
    this.changing = true;
    try {
      await this.account(epoch, current);
      if (userId === this.owner) throw new Error('不能与自己建立秘密聊天');
      const user = await this.client.request('getUser', { user_id: userId }); this.guard(epoch, current);
      if (user['@type'] !== 'user' || user.id !== userId || asObject(user.type)['@type'] !== 'userTypeRegular' || user.have_access !== true) throw new Error('此用户暂不支持秘密聊天');
      await this.account(epoch, current); this.guard(epoch, current);
      this.uncertain.add(userId);
      const chat = await this.client.request('createNewSecretChat', { user_id: userId }); this.guard(epoch, current);
      const type = asObject(chat.type);
      if (chat['@type'] !== 'chat' || typeof chat.id !== 'number' || !Number.isSafeInteger(chat.id) || !chat.id || type['@type'] !== 'chatTypeSecret' || type.user_id !== userId) throw new Error('创建结果需要核对');
      await this.inspect(chat.id, current); this.guard(epoch, current);
      this.uncertain.delete(userId);
      const result = this.store.getChat(chat.id); if (!result) throw new Error('会话来源未确认'); return result;
    } finally { this.changing = false; }
  }
  async change(info: SecretInfo, ttl: number | null, current: () => boolean): Promise<SecretInfo> {
    const epoch = this.epoch;
    if (this.changing || ttl !== null && (!Number.isInteger(ttl) || ttl < 0 || ttl > 31536000)) throw new Error('秘密聊天设置无效');
    this.changing = true;
    try {
      const fresh = await this.inspect(info.chatId, current); this.guard(epoch, current);
      if (JSON.stringify(fresh) !== JSON.stringify(info) || fresh.state !== 'secretChatStateReady') throw new Error('秘密聊天设置或密钥已变化，请重新核对');
      this.proofs.delete(info.chatId); this.changed();
      const result = ttl === null ? await this.client.request('closeSecretChat', { secret_chat_id: fresh.secretId }) :
        await this.client.request('setChatMessageAutoDeleteTime', { chat_id: fresh.chatId, message_auto_delete_time: ttl }); this.guard(epoch, current);
      if (result['@type'] !== 'ok') throw new Error('设置结果未确认');
      const updated = await this.inspect(info.chatId, current);
      if (ttl === null ? updated.state !== 'secretChatStateClosed' : updated.ttl !== ttl) throw new Error('设置结果需要刷新核对');
      return updated;
    } finally { this.changing = false; }
  }
  suspend(): void { ++this.epoch; this.proofs.clear(); this.metadata.clear(); this.chatRevisions.clear(); this.flights.clear(); this.changed(); }
  stop(): void { this.stopped = true; this.suspend(); this.unsubscribe(); this.uncertain.clear(); this.listeners.clear(); }
}
