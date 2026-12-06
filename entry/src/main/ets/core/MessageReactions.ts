import { asObject, decodeMessage, numberValue } from './Models';
import type { MessageSummary, TdObject } from './Models';
import type { TdClient } from './TdClient';
import type { ChatStore } from './ChatStore';
import { decodeReactions, reactionOptions, validReactionEmoji } from './ReactionModels';
import type { ReactionChoice, ReactionState } from './ReactionModels';

export interface ReactionMenuSnapshot { chatId: number; messageId: number; busy: boolean; choices: ReactionChoice[]; selected: string[]; allowed: boolean; areTags: boolean; canGetMembers: boolean; hint: string; error: string; }
export class MessageReactions {
  private client: TdClient;
  private store: ChatStore;
  private unsubscribe: () => void;
  private listeners = new Set<() => void>();
  private stopped: boolean = false;
  private epoch: number = 0;
  private sequence: number = 0;
  private state: ReactionMenuSnapshot = { chatId: 0, messageId: 0, busy: false, choices: [], selected: [], allowed: false, areTags: false, canGetMembers: false, hint: '', error: '' };
  private flights = new Map<string, { chosen: boolean; job: Promise<void> }>();
  private changes = new Map<string, { revision: number; value: ReactionState }>();
  constructor(client: TdClient, store: ChatStore) { this.client = client; this.store = store; this.unsubscribe = client.subscribe(update => this.update(update)); }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): ReactionMenuSnapshot { return { ...this.state, choices: this.state.choices.map(value => ({ ...value })), selected: this.state.selected.slice() }; }
  private validate(chatId: number, messageId: number): void {
    if (this.stopped) throw new Error('连接已关闭');
    if (!Number.isSafeInteger(chatId) || !chatId || !Number.isSafeInteger(messageId) || messageId <= 0 || this.store.getChat(chatId)?.kind === 'secret') throw new Error('此消息不支持普通回应');
  }
  private message(raw: TdObject, chatId: number, messageId: number, requestedAt: number): MessageSummary {
    const message = decodeMessage(raw);
    if (raw['@type'] !== 'message' || message.chatId !== chatId || message.id !== messageId || message.state !== 'sent' || raw.scheduling_state) throw new Error('消息尚不可回应');
    const update = this.changes.get(`${chatId}:${messageId}`);
    if (update && update.revision > requestedAt) message.reactions = update.value;
    return message;
  }
  async open(chatId: number, messageId: number): Promise<void> {
    this.validate(chatId, messageId); this.clear(); const epoch = this.epoch, revision = this.sequence;
    this.state = { ...this.state, chatId, messageId, busy: true }; this.changed();
    try {
      const [raw, available] = await Promise.all([this.client.request('getMessage', { chat_id: chatId, message_id: messageId }),
        this.client.request('getMessageAvailableReactions', { chat_id: chatId, message_id: messageId, row_size: 8 })]);
      if (this.stopped || epoch !== this.epoch) return;
      const message = this.message(raw, chatId, messageId, revision), options = reactionOptions(available);
      this.state = { ...this.state, choices: options.choices, allowed: options.allowed, areTags: options.areTags || message.reactions?.areTags === true,
        selected: message.reactions?.entries.filter(value => value.kind === 'emoji' && value.chosen).map(value => value.label) || [], canGetMembers: message.reactions?.canGetMembers === true, hint: options.hint };
    } catch (_) { if (!this.stopped && epoch === this.epoch) this.state = { ...this.state, error: '无法读取可用回应，请检查连接后重试' }; }
    finally { if (!this.stopped && epoch === this.epoch) { this.state = { ...this.state, busy: false }; this.changed(); } }
  }
  set(chatId: number, messageId: number, emoji: string, chosen: boolean): Promise<void> {
    try { this.validate(chatId, messageId); if (!validReactionEmoji(emoji) || typeof chosen !== 'boolean') throw new Error('回应选项无效'); }
    catch (error) { return Promise.reject(error); }
    const key = `${chatId}:${messageId}:${emoji}`, previous = this.flights.get(key);
    if (previous) return previous.chosen === chosen ? previous.job : Promise.reject(new Error('此回应正在同步'));
    const job = this.change(chatId, messageId, emoji, chosen).catch(() => { throw new Error(this.stopped ? '连接已关闭' : '回应更新失败，请检查聊天权限、表情权限和连接后重试'); })
      .finally(() => { if (this.flights.get(key)?.job === job) this.flights.delete(key);
        if (this.state.chatId !== chatId || this.state.messageId !== messageId) this.changes.delete(`${chatId}:${messageId}`); });
    this.flights.set(key, { chosen, job }); return job;
  }
  private async change(chatId: number, messageId: number, emoji: string, chosen: boolean): Promise<void> {
    const revision = this.sequence, raw = await this.client.request('getMessage', { chat_id: chatId, message_id: messageId });
    if (this.stopped) throw new Error('连接已关闭');
    const message = this.message(raw, chatId, messageId, revision);
    if (message.reactions?.areTags) throw new Error('消息标签暂不支持');
    const current = message.reactions?.entries.some(value => value.kind === 'emoji' && value.label === emoji && value.chosen) === true;
    if (current === chosen) return;
    if (chosen) {
      const available = await this.client.request('getMessageAvailableReactions', { chat_id: chatId, message_id: messageId, row_size: 8 });
      if (this.stopped) throw new Error('连接已关闭');
      const options = reactionOptions(available);
      if (!options.allowed || options.areTags || !options.choices.some(value => value.emoji === emoji && !value.premium)) throw new Error('此表情不可添加');
      await this.client.request('addMessageReaction', { chat_id: chatId, message_id: messageId, reaction_type: { '@type': 'reactionTypeEmoji', emoji }, is_big: false, update_recent_reactions: true });
    } else await this.client.request('removeMessageReaction', { chat_id: chatId, message_id: messageId, reaction_type: { '@type': 'reactionTypeEmoji', emoji } });
    if (this.stopped) throw new Error('连接已关闭');
  }
  private update(update: TdObject): void {
    if (this.stopped || update['@type'] !== 'updateMessageInteractionInfo') return;
    const chatId = numberValue(update.chat_id), messageId = numberValue(update.message_id), key = `${chatId}:${messageId}`;
    const active = this.state.chatId === chatId && this.state.messageId === messageId;
    if (!active && !Array.from(this.flights.keys()).some(value => value.startsWith(`${key}:`))) return;
    const reactions = decodeReactions(asObject(update.interaction_info).reactions); this.changes.set(key, { revision: ++this.sequence, value: reactions });
    if (active) { this.state = { ...this.state, selected: reactions.entries.filter(value => value.kind === 'emoji' && value.chosen).map(value => value.label), areTags: reactions.areTags, canGetMembers: reactions.canGetMembers }; this.changed(); }
  }
  clear(): void { ++this.epoch; this.state = { chatId: 0, messageId: 0, busy: false, choices: [], selected: [], allowed: false, areTags: false, canGetMembers: false, hint: '', error: '' };
    for (const key of this.changes.keys()) if (!Array.from(this.flights.keys()).some(value => value.startsWith(`${key}:`))) this.changes.delete(key); this.changed(); }
  stop(): void { this.stopped = true; this.unsubscribe(); this.clear(); this.flights.clear(); this.changes.clear(); this.listeners.clear(); }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
}
