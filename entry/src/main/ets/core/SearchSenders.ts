import { asObject } from './Models';
import type { TdObject } from './Models';
import { ChatStore } from './ChatStore';
import { TdClient } from './TdClient';
import { searchSender } from './SearchOptions';
import type { SearchSender } from './SearchOptions';
import { displayUserText } from './UserIdentity';
export interface SearchSenderChoice extends SearchSender { name: string; username: string; }
export interface SearchSendersSnapshot { scope: number; chatId: number; query: string; busy: boolean; items: SearchSenderChoice[]; error: string; }
export class SearchSenders {
  private client: TdClient;
  private store: ChatStore;
  private allowed: () => boolean;
  private state: SearchSendersSnapshot = { scope: 0, chatId: 0, query: '', busy: false, items: [], error: '' };
  private stopped: boolean = false;
  private hydration: Promise<void> = Promise.resolve();
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  constructor(client: TdClient, store: ChatStore, allowed: () => boolean) {
    this.client = client; this.store = store; this.allowed = allowed;
    this.unsubscribe = client.subscribe(update => { if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') this.close(this.state.scope); });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): SearchSendersSnapshot { return { ...this.state, items: this.state.items.map(item => ({ ...item })) }; }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  private current(scope: number): boolean { return !this.stopped && this.allowed() && scope === this.state.scope; }
  close(scope: number): void { if (scope !== this.state.scope) return; this.state = { scope: scope + 1, chatId: 0, query: '', busy: false, items: [], error: '' }; this.changed(); }
  stop(): void { if (this.stopped) return; this.close(this.state.scope); this.stopped = true; this.unsubscribe(); this.listeners.clear(); }
  private reference(value: unknown): SearchSender | undefined {
    const raw = asObject(value), kind = raw['@type'] === 'messageSenderUser' ? 'user' : raw['@type'] === 'messageSenderChat' ? 'chat' : '';
    const id = kind === 'user' ? raw.user_id : raw.chat_id;
    if (!kind || typeof id !== 'number') return undefined;
    try { const result = { kind, id }; searchSender(result); return result; } catch (_) { return undefined; }
  }
  private async choice(ref: SearchSender, scope: number): Promise<SearchSenderChoice | undefined> {
    if (!this.current(scope)) return undefined;
    if (ref.kind === 'user') {
      let user = this.store.getUser(ref.id);
      if (!user) {
        const revision = this.store.currentRevision(), raw = await this.client.request('getUser', { user_id: ref.id });
        if (!this.current(scope) || raw['@type'] !== 'user' || raw.id !== ref.id) return undefined;
        this.store.applySocialSnapshot({ '@type': 'updateUser', user: raw }, revision); user = this.store.getUser(ref.id);
      }
      return user ? { ...ref, name: displayUserText(user.name) || '未知用户', username: displayUserText(user.username, 64) } : undefined;
    }
    let chat = this.store.getChat(ref.id);
    if (!chat) {
      const revision = this.store.currentRevision(), raw = await this.client.request('getChat', { chat_id: ref.id });
      if (!this.current(scope) || raw['@type'] !== 'chat' || raw.id !== ref.id) return undefined;
      this.store.applySocialSnapshot({ '@type': 'updateNewChat', chat: raw }, revision); chat = this.store.getChat(ref.id);
    }
    return chat ? { ...ref, name: displayUserText(chat.title) || '匿名来源', username: '' } : undefined;
  }
  async open(chatId: number, input: string = ''): Promise<void> {
    const query = input.trim();
    if (this.stopped || !this.allowed()) throw new Error('请先连接后选择发送者');
    if (!Number.isSafeInteger(chatId) || !chatId || !this.store.getChat(chatId) || query.length > 64 || /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(query)) throw new Error('请选择有效聊天或发送者关键词');
    const scope = this.state.scope + 1;
    this.state = { scope, chatId, query, busy: true, items: [], error: '' }; this.changed();
    const cached: SearchSender[] = [];
    this.store.listMessages(chatId).forEach(message => { if (message.senderId) { const ref = { kind: message.senderKind || '', id: message.senderId }; try { searchSender(ref); cached.push(ref); } catch (_) {} } });
    const chat = this.store.getChat(chatId)!;
    if (chat.kind === 'private' && chat.peerId) cached.push({ kind: 'user', id: chat.peerId });
    if (chat.kind === 'channel') cached.push({ kind: 'chat', id: chatId });
    let members: SearchSender[] = [];
    let error = '';
    try {
      if (chat.kind === 'group' || chat.kind === 'supergroup') {
        try {
          const raw = await this.client.request('searchChatMembers', { chat_id: chatId, query, limit: 40, filter: null });
          if (!this.current(scope)) return;
          if (raw['@type'] !== 'chatMembers' || !Array.isArray(raw.members)) throw new Error('Invalid members');
          members = raw.members.slice(0, 40).map(item => asObject(item)['@type'] === 'chatMember' ? this.reference(asObject(item).member_id) : undefined).filter((ref): ref is SearchSender => !!ref);
        } catch (_) { if (!this.current(scope)) return; error = '成员候选暂不可用，可选择已加载消息的来源'; }
      }
      const refs = (query ? members.concat(cached) : cached.concat(members)).filter((ref, index, values) => values.findIndex(other => other.kind === ref.kind && other.id === ref.id) === index).slice(0, 80);
      const choices: SearchSenderChoice[] = [];
      const work = this.hydration.catch(() => undefined).then(async () => {
        for (let index = 0; index < refs.length && this.current(scope); index += 4) {
          const values = await Promise.all(refs.slice(index, index + 4).map(ref => this.choice(ref, scope).catch(() => undefined)));
          values.forEach(value => { if (value && (!query || `${value.name} ${value.username}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()))) choices.push(value); });
        }
      });
      this.hydration = work.catch(() => undefined); await work;
      if (this.current(scope)) { this.state.items = choices.slice(0, 40); this.state.error = error; }
    } finally { if (this.current(scope)) { this.state.busy = false; this.changed(); } }
  }
}
