import { ChatStore } from './ChatStore';
import { TdClient } from './TdClient';
export class SearchIdentities {
  private client: TdClient; private store: ChatStore; private allowed: () => boolean; private now: () => number;
  private stopped: boolean = false; private generation: number = 0; private tail: Promise<void> = Promise.resolve();
  private checked = new Map<string, number>();
  constructor(client: TdClient, store: ChatStore, allowed: () => boolean, now: () => number = Date.now) { this.client = client; this.store = store; this.allowed = allowed; this.now = now; }
  cancel(): void { ++this.generation; }
  stop(): void { this.stopped = true; this.cancel(); this.checked.clear(); }
  hydrate(chatIds: readonly number[], current: () => boolean): Promise<void> {
    const generation = ++this.generation, ids = Array.from(new Set(chatIds.filter(id => Number.isSafeInteger(id) && id !== 0))).slice(0, 80);
    const live = (): boolean => !this.stopped && this.allowed() && generation === this.generation && current();
    const work = this.tail.catch(() => undefined).then(async () => {
      for (let offset = 0; offset < ids.length && live(); offset += 4) await Promise.all(ids.slice(offset, offset + 4).map(id => this.one(id, live).catch(() => undefined)));
    });
    this.tail = work.catch(() => undefined); return work;
  }
  private async one(chatId: number, live: () => boolean): Promise<void> {
    if (!live()) return;
    let chat = this.store.getChat(chatId);
    if (!chat) {
      const revision = this.store.currentRevision(), raw = await this.client.request('getChat', { chat_id: chatId });
      if (!live() || raw['@type'] !== 'chat' || raw.id !== chatId) return;
      this.store.applySocialSnapshot({ '@type': 'updateNewChat', chat: raw }, revision); chat = this.store.getChat(chatId);
    }
    if (!chat || !Number.isSafeInteger(chat.peerId) || !chat.peerId || chat.peerId <= 0 || chat.kind === 'secret') return;
    const kind = chat.kind || '', peerId = chat.peerId, key = `${kind}:${peerId}`, prior = this.checked.get(key), elapsed = prior === undefined ? Infinity : this.now() - prior;
    if (elapsed >= 0 && elapsed < 30000) return;
    const revision = this.store.currentRevision();
    if (kind === 'private') {
      const raw = await this.client.request('getUser', { user_id: peerId });
      const currentChat = this.store.getChat(chatId);
      if (!live() || currentChat?.kind !== kind || currentChat.peerId !== peerId || raw['@type'] !== 'user' || raw.id !== peerId) return;
      this.store.applySocialSnapshot({ '@type': 'updateUser', user: raw }, revision);
    } else if (kind === 'group' || kind === 'supergroup' || kind === 'channel') {
      const basic = kind === 'group';
      const raw = basic ? await this.client.request('getBasicGroup', { basic_group_id: peerId }) : await this.client.request('getSupergroup', { supergroup_id: peerId });
      const currentChat = this.store.getChat(chatId);
      if (!live() || currentChat?.kind !== kind || currentChat.peerId !== peerId || raw['@type'] !== (basic ? 'basicGroup' : 'supergroup') || raw.id !== peerId || !basic && raw.is_channel !== (kind === 'channel')) return;
      this.store.applySocialSnapshot(basic ? { '@type': 'updateBasicGroup', basic_group: raw } : { '@type': 'updateSupergroup', supergroup: raw }, revision);
    } else return;
    this.checked.set(key, this.now());
    while (this.checked.size > 200) { const first = this.checked.keys().next().value; if (first !== undefined) this.checked.delete(first); }
  }
}
