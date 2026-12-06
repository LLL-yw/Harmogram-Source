import { asObject, numberValue, textValue } from './Models';
import type { TdObject } from './Models';
import { TdError } from './TdClient';
import type { TdClient } from './TdClient';
import type { ChatStore } from './ChatStore';
import { blockListKind, blockListObject, decodeBlockSender } from './BlockModels';
import type { BlockSender } from './BlockModels';
export type { BlockSender } from './BlockModels';

export interface BlockEntry extends BlockSender { title: string; }
export interface BlockTarget extends BlockEntry { chatId: number; list: string; revision: number; }
export interface BlockPlan { token: number; target: BlockTarget; blocked: boolean; expiresAt: number; }
export interface BlockingSnapshot {
  items: BlockEntry[]; total: number; loaded: boolean; exhausted: boolean; limited: boolean; stale: boolean;
  busy: boolean; error: string; notice: string; target?: BlockTarget; planToken: number;
}
function senderKey(sender: BlockSender): string { return `${sender.kind}:${sender.id}`; }
function senderObject(sender: BlockSender): TdObject {
  if (sender.kind === 'user' && Number.isSafeInteger(sender.id) && sender.id > 0) return { '@type': 'messageSenderUser', user_id: sender.id };
  if (sender.kind === 'chat' && Number.isSafeInteger(sender.id) && sender.id !== 0) return { '@type': 'messageSenderChat', chat_id: sender.id };
  throw new Error('发送者标识无效');
}
function title(value: unknown, fallback: string): string {
  return Array.from(textValue(value).replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').trim()).slice(0, 128).join('') || fallback;
}

export class MessageBlocking {
  private client: TdClient;
  private store: ChatStore;
  private allowed: () => boolean;
  private now: () => number;
  private state: BlockingSnapshot = { items: [], total: 0, loaded: false, exhausted: false, limited: false, stale: false, busy: false, error: '', notice: '', planToken: 0 };
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  private stopped: boolean = false;
  private epoch: number = 0;
  private revision: number = 0;
  private changeFloor: number = 0;
  private offset: number = 0;
  private sequence: number = 0;
  private pending: BlockPlan | undefined;
  private changes = new Map<number, { revision: number; list: string }>();
  constructor(client: TdClient, store: ChatStore, allowed: () => boolean = () => true, now: () => number = Date.now) {
    this.client = client; this.store = store; this.allowed = allowed; this.now = now;
    this.unsubscribe = client.subscribe(update => {
      if (update['@type'] === 'updateChatBlockList' && numberValue(update.chat_id)) {
        const chatId = numberValue(update.chat_id), list = blockListKind(update.block_list); ++this.revision;
        this.changes.delete(chatId); this.changes.set(chatId, { revision: this.revision, list });
        while (this.changes.size > 256) { const first = this.changes.keys().next().value; if (first !== undefined) { this.changeFloor = Math.max(this.changeFloor, this.changes.get(first)!.revision); this.changes.delete(first); } }
        if (this.pending?.target.chatId === chatId) this.cancelPlan();
        if (this.state.target?.chatId === chatId) this.state.target = { ...this.state.target, list };
        if (this.state.loaded) this.state.stale = true; this.changed();
      }
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') this.clear();
    });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): BlockingSnapshot { return JSON.parse(JSON.stringify(this.state)) as BlockingSnapshot; }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  cancelPlan(): void { this.pending = undefined; this.state.planToken = 0; }
  clear(): void {
    ++this.epoch; this.offset = 0; this.pending = undefined; this.changes.clear();
    this.state = { items: [], total: 0, loaded: false, exhausted: false, limited: false, stale: false, busy: false, error: '', notice: '', planToken: 0 }; this.changed();
  }
  stop(): void { this.stopped = true; this.clear(); this.unsubscribe(); this.listeners.clear(); }
  private guard(epoch: number): void { if (this.stopped || !this.allowed() || epoch !== this.epoch) throw new Error('屏蔽操作已失效，请重新登录'); }
  private begin(): number {
    if (this.stopped || !this.allowed()) throw new Error('请先登录账号');
    if (this.state.busy) throw new Error('屏蔽操作进行中，请稍候');
    this.state.busy = true; this.state.error = ''; this.state.notice = ''; this.changed(); return this.epoch;
  }
  private finish(epoch: number): void { if (!this.stopped && epoch === this.epoch) { this.state.busy = false; this.changed(); } }
  private async entry(sender: BlockSender, epoch: number): Promise<BlockEntry> {
    let name = sender.kind === 'user' ? this.store.getUser(sender.id)?.name : this.store.getChat(sender.id)?.title;
    if (!name) {
      try {
        const raw = sender.kind === 'user' ? await this.client.request('getUser', { user_id: sender.id }) : await this.client.request('getChat', { chat_id: sender.id }); this.guard(epoch);
        if (numberValue(raw.id) === sender.id && raw['@type'] === (sender.kind === 'user' ? 'user' : 'chat')) name = sender.kind === 'user' ? `${textValue(raw.first_name)} ${textValue(raw.last_name)}`.trim() : textValue(raw.title);
      } catch (_) { this.guard(epoch); }
    }
    return { ...sender, title: title(name, `${sender.kind === 'user' ? '用户' : '会话'} ${sender.id}`) };
  }
  private async page(append: boolean, epoch: number): Promise<void> {
    const revision = this.revision, offset = append ? this.offset : 0;
    const response = await this.client.request('getBlockedMessageSenders', { block_list: { '@type': 'blockListMain' }, offset, limit: 40 }); this.guard(epoch);
    if (response['@type'] !== 'messageSenders' || !Array.isArray(response.senders) || response.senders.length > 40) throw new Error('屏蔽列表格式无效');
    const senders: BlockSender[] = [];
    for (const value of response.senders) { const sender = decodeBlockSender(value); if (!sender) throw new Error('屏蔽发送者标识无效'); if (!senders.some(item => senderKey(item) === senderKey(sender))) senders.push(sender); }
    const items = append ? [...this.state.items] : [], seen = new Set(items.map(senderKey));
    const incoming = senders.filter(sender => !seen.has(senderKey(sender))); let index = 0;
    const resolved: BlockEntry[] = new Array(incoming.length);
    const workers = Array.from({ length: Math.min(4, incoming.length) }, async () => {
      while (index < incoming.length) { const position = index++; resolved[position] = await this.entry(incoming[position], epoch); }
    });
    await Promise.allSettled(workers); this.guard(epoch);
    if (revision !== this.revision || Array.from(resolved).some(item => !item)) throw new Error('屏蔽列表已变化，请刷新');
    if (append && response.senders.length && !incoming.length) throw new Error('屏蔽列表没有推进，请刷新');
    this.state.items = items.concat(resolved).slice(0, 200); this.state.total = Math.max(0, numberValue(response.total_count));
    this.offset = offset + response.senders.length; this.state.loaded = true; this.state.stale = false;
    this.state.exhausted = response.senders.length === 0; this.state.limited = this.state.items.length >= 200 && !this.state.exhausted;
  }
  async refresh(): Promise<void> { await this.load(false); }
  async more(): Promise<void> {
    if (!this.state.loaded || this.state.stale || this.state.exhausted || this.state.limited) return;
    await this.load(true);
  }
  private async load(append: boolean): Promise<void> {
    const epoch = this.begin(); this.cancelPlan();
    try { await this.page(append, epoch); } catch (_) { if (!this.stopped && epoch === this.epoch) { this.state.stale = true; this.state.error = '屏蔽列表读取失败，请刷新后重试'; } }
    finally { this.finish(epoch); }
  }
  private async target(sender: BlockSender, epoch: number): Promise<BlockTarget> {
    senderObject(sender);
    const revision = this.revision, me = await this.client.request('getMe'); this.guard(epoch);
    const meId = numberValue(me.id); if (me['@type'] !== 'user' || meId <= 0 || sender.kind === 'user' && sender.id === meId) throw new Error('不能屏蔽当前账号');
    const raw = sender.kind === 'user' ? await this.client.request('createPrivateChat', { user_id: sender.id, force: false }) : await this.client.request('getChat', { chat_id: sender.id }); this.guard(epoch);
    const type = asObject(raw.type), chatId = numberValue(raw.id);
    if (raw['@type'] !== 'chat' || !chatId || sender.kind === 'user' && (type['@type'] !== 'chatTypePrivate' || numberValue(type.user_id) !== sender.id) ||
      sender.kind === 'chat' && (chatId !== sender.id || type['@type'] !== 'chatTypeSupergroup')) throw new Error('发送者会话身份不匹配');
    const change = this.changes.get(chatId), list = change && change.revision > revision ? change.list : blockListKind(raw.block_list);
    let name = title(raw.title, '');
    if (sender.kind === 'user') {
      const user = await this.client.request('getUser', { user_id: sender.id }); this.guard(epoch);
      if (user['@type'] !== 'user' || numberValue(user.id) !== sender.id || asObject(user.type)['@type'] === 'userTypeUnknown') throw new Error('用户身份不可用');
      name = title(`${textValue(user.first_name)} ${textValue(user.last_name)}`, `用户 ${sender.id}`);
    }
    const entry = name ? { ...sender, title: name } : await this.entry(sender, epoch); this.guard(epoch);
    // A status update may also arrive while resolving the display name.
    const latest = this.changes.get(chatId), currentList = latest && latest.revision > revision ? latest.list : list;
    if (revision < this.changeFloor) throw new Error('屏蔽更新较多，请重试');
    if (currentList !== 'unknown') {
      if (!this.store.getChat(chatId)?.kind) this.store.mergeChat({ ...raw, block_list: blockListObject(currentList) });
      else this.store.apply({ '@type': 'updateChatBlockList', chat_id: chatId, block_list: blockListObject(currentList) });
    }
    const result = { ...entry, chatId, list: currentList, revision: this.revision };
    this.state.target = result; return result;
  }
  async inspect(sender: BlockSender): Promise<void> {
    const epoch = this.begin(); this.cancelPlan(); this.state.target = undefined;
    try { await this.target(sender, epoch); } catch (_) { if (!this.stopped && epoch === this.epoch) this.state.error = '无法读取此发送者的屏蔽状态，请刷新'; }
    finally { this.finish(epoch); }
  }
  async prepare(sender: BlockSender, blocked: boolean): Promise<BlockPlan> {
    const epoch = this.begin(); this.cancelPlan();
    try {
      if (typeof blocked !== 'boolean') throw new Error('屏蔽选项无效');
      const target = await this.target(sender, epoch);
      this.current(target);
      if (target.list === 'unknown' || blocked === (target.list === 'main')) throw new Error('屏蔽状态已变化，请重新选择');
      this.pending = { token: ++this.sequence, target, blocked, expiresAt: this.now() + 300000 }; this.state.planToken = this.pending.token;
      return JSON.parse(JSON.stringify(this.pending)) as BlockPlan;
    } catch (_) { throw new Error('无法准备屏蔽操作，请刷新状态后重试');
    } finally { this.finish(epoch); }
  }
  private current(target: BlockTarget): void {
    if (target.revision < this.changeFloor || (this.changes.get(target.chatId)?.revision || 0) > target.revision) throw new Error('屏蔽状态已变化');
  }
  async commit(plan: BlockPlan): Promise<void> {
    const expected = this.pending;
    if (!expected || JSON.stringify(expected) !== JSON.stringify(plan) || this.now() > expected.expiresAt) { this.cancelPlan(); throw new Error('屏蔽确认已过期或变化，请重新选择'); }
    const epoch = this.begin(); this.cancelPlan();
    try {
      const fresh = await this.target(expected.target, epoch);
      this.current(fresh);
      if (fresh.list !== expected.target.list || fresh.chatId !== expected.target.chatId || fresh.title !== expected.target.title) throw new Error('屏蔽对象或状态已变化');
      const response = await this.client.request('setMessageSenderBlockList', { sender_id: senderObject(fresh), block_list: expected.blocked ? { '@type': 'blockListMain' } : null }); this.guard(epoch);
      if (response['@type'] !== 'ok') throw new Error('屏蔽响应无效');
      this.state.notice = expected.blocked ? '屏蔽请求已确认，请核对当前状态' : '取消屏蔽请求已确认，请核对当前状态';
      try { await this.target(fresh, epoch); if (this.state.loaded) await this.page(false, epoch); }
      catch (_) { this.guard(epoch); this.state.stale = true; this.state.error = '请求已确认，但状态刷新失败，请手动刷新'; }
    } catch (error) {
      if (!this.stopped && epoch === this.epoch) { this.state.stale = true; this.state.error = error instanceof TdError && error.code === 408 ? '屏蔽结果尚未确认，请刷新核对，不会自动重试' : '无法更新屏蔽状态，请刷新并重新确认'; }
      throw new Error(this.stopped || epoch !== this.epoch ? '屏蔽操作已失效' : this.state.error);
    } finally { this.finish(epoch); }
  }
}
