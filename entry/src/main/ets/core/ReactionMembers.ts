import { asObject, numberValue, textValue } from './Models';
import type { TdObject } from './Models';
import { decodeReactions, validReactionEmoji } from './ReactionModels';
import type { TdClient } from './TdClient';
import type { ChatStore } from './ChatStore';
import type { SocialService } from './SocialService';
export interface ReactionMember { key: string; name: string; username: string; emoji: string; date: number; }
export interface ReactionMembersSnapshot { chatId: number; messageId: number; emoji: string; busy: boolean; ready: boolean; exhausted: boolean; limited: boolean; total: number; members: ReactionMember[]; error: string; }
interface MemberSource { key: string; id: number; kind: string; emoji: string; date: number; }
export class ReactionMembers {
  private client: TdClient;
  private store: ChatStore;
  private social: SocialService;
  private listeners = new Set<() => void>();
  private epoch: number = 0;
  private stopped: boolean = false;
  private offset: string = '';
  private flight: Promise<void> | undefined;
  private state: ReactionMembersSnapshot = { chatId: 0, messageId: 0, emoji: '', busy: false, ready: false, exhausted: false, limited: false, total: 0, members: [], error: '' };
  constructor(client: TdClient, store: ChatStore, social: SocialService) { this.client = client; this.store = store; this.social = social; }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): ReactionMembersSnapshot { return { ...this.state, members: this.state.members.map(value => ({ ...value })) }; }
  async open(chatId: number, messageId: number, emoji: string = ''): Promise<void> {
    if (this.stopped) throw new Error('连接已关闭');
    if (!Number.isSafeInteger(chatId) || !chatId || !Number.isSafeInteger(messageId) || messageId <= 0 || emoji && !validReactionEmoji(emoji) || this.store.getChat(chatId)?.kind === 'secret') throw new Error('消息或回应类型无效');
    this.clear(); const epoch = this.epoch; this.state = { ...this.state, chatId, messageId, emoji, busy: true }; this.changed();
    try {
      const raw = await this.client.request('getMessage', { chat_id: chatId, message_id: messageId });
      if (this.stopped || epoch !== this.epoch) return;
      const reactions = decodeReactions(asObject(raw.interaction_info).reactions);
      if (raw['@type'] !== 'message' || numberValue(raw.chat_id) !== chatId || numberValue(raw.id) !== messageId) throw new Error('结果无效');
      if (!reactions.canGetMembers || reactions.areTags) { this.state = { ...this.state, busy: false, error: '此消息未开放回应成员列表' }; this.changed(); return; }
      this.state = { ...this.state, ready: true, busy: false }; await this.more();
    } catch (_) { if (!this.stopped && epoch === this.epoch) this.state = { ...this.state, busy: false, error: '无法读取回应成员，请检查权限和连接后重试' }; }
    finally { if (!this.stopped && epoch === this.epoch) this.changed(); }
  }
  more(): Promise<void> {
    if (this.stopped) return Promise.reject(new Error('连接已关闭'));
    if (this.flight) return this.flight;
    if (!this.state.ready || this.state.exhausted || this.state.limited) return Promise.resolve();
    const epoch = this.epoch, offset = this.offset, chatId = this.state.chatId, messageId = this.state.messageId, emoji = this.state.emoji;
    this.state = { ...this.state, busy: true, error: '' }; this.changed();
    const job = this.client.request('getMessageAddedReactions', { chat_id: chatId, message_id: messageId,
      reaction_type: emoji ? { '@type': 'reactionTypeEmoji', emoji } : null, offset, limit: 40 }).then(async raw => {
      if (this.stopped || epoch !== this.epoch) return;
      const next = textValue(raw.next_offset), total = numberValue(raw.total_count);
      if (raw['@type'] !== 'addedReactions' || !Array.isArray(raw.reactions) || raw.reactions.length > 40 || !Number.isInteger(total) || total < 0 || next.length > 2048 || next && next === offset) throw new Error('分页结果无效');
      const sources: MemberSource[] = [];
      for (const value of raw.reactions) { const source = this.source(value); if (source) sources.push(source); }
      const seen = new Set(this.state.members.map(value => value.key)), pending: MemberSource[] = [];
      let overflow = false;
      for (const source of sources) { if (seen.has(source.key) || emoji && source.emoji !== emoji) continue;
        if (this.state.members.length + pending.length >= 200) { overflow = true; continue; } seen.add(source.key); pending.push(source); }
      const members: ReactionMember[] = [];
      for (let index = 0; index < pending.length && !this.stopped && epoch === this.epoch; index += 4) members.push(...await Promise.all(pending.slice(index, index + 4).map(source => this.member(source))));
      if (this.stopped || epoch !== this.epoch) return;
      this.offset = next; const all = this.state.members.concat(members);
      this.state = { ...this.state, members: all, total, exhausted: !next, limited: all.length >= 200 && (!!next || overflow) };
    }).catch(() => { if (!this.stopped && epoch === this.epoch) this.state = { ...this.state, error: '回应成员读取失败，请刷新或重试' }; })
      .finally(() => { if (this.flight === job) { this.flight = undefined; this.state = { ...this.state, busy: false }; this.changed(); } });
    this.flight = job; return job;
  }
  private source(value: unknown): MemberSource | undefined {
    const raw = asObject(value), type = asObject(raw.type), sender = asObject(raw.sender_id), user = sender['@type'] === 'messageSenderUser', id = numberValue(user ? sender.user_id : sender.chat_id);
    if (raw['@type'] !== 'addedReaction') return undefined;
    if (!Number.isSafeInteger(id) || !id || user && id <= 0 || !['messageSenderUser', 'messageSenderChat'].includes(sender['@type'])) return undefined;
    let emoji = '', key = '';
    if (type['@type'] === 'reactionTypeEmoji' && validReactionEmoji(textValue(type.emoji))) { emoji = textValue(type.emoji); key = `emoji:${emoji}`; }
    else if (type['@type'] === 'reactionTypeCustomEmoji' && typeof type.custom_emoji_id === 'string' && /^\d{1,19}$/.test(type.custom_emoji_id)) { emoji = '自定义表情'; key = `custom:${type.custom_emoji_id}`; }
    else return undefined;
    return { key: `${user ? 'user' : 'chat'}:${id}:${key}`, id, kind: user ? 'user' : 'chat', emoji, date: Math.max(0, numberValue(raw.date)) };
  }
  private async member(source: MemberSource): Promise<ReactionMember> {
    let name = '未加载的用户', username = '';
    try { if (source.kind === 'user') { const user = await this.social.user(source.id); name = user.name; username = user.username; }
      else name = this.store.getChat(source.id)?.title || (await this.social.chat(source.id)).title || '聊天身份'; }
    catch (_) { name = source.kind === 'user' ? '未加载的用户' : '聊天身份'; }
    return { key: source.key, name, username, emoji: source.emoji, date: source.date };
  }
  clear(): void { ++this.epoch; this.flight = undefined; this.offset = ''; this.state = { chatId: 0, messageId: 0, emoji: '', busy: false, ready: false, exhausted: false, limited: false, total: 0, members: [], error: '' }; this.changed(); }
  stop(): void { this.stopped = true; this.clear(); this.listeners.clear(); }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
}
