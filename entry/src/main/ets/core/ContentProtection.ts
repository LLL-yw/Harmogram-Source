import { ChatStore } from './ChatStore';
import { ContentWindowPolicy } from './ContentWindowPolicy';
import type { ChatSummary, MessageSummary } from './Models';
export function messageSources(messages: readonly MessageSummary[]): number[] { return Array.from(new Set(messages.map(message => message.canSave === true ? message.chatId : 0))); }
export function chatPreview(chat: ChatSummary): string {
  return chat.kind === 'secret' || chat.hasProtectedContent !== false || !!chat.preview && chat.previewCanSave !== true ? '受保护的消息' : chat.draftText ? `草稿：${chat.draftText}` : chat.preview || '开始聊天';
}
export interface ContentScope { update(chatIds: readonly number[]): void; close(): void; }
// A scope names displayed message sources, never a guessed user/peer identifier.
export class ContentProtection {
  private static nextOwner: number = 0;
  private key: string;
  private store: ChatStore;
  private policy: ContentWindowPolicy;
  private scopes = new Map<number, number[]>();
  private nextScope: number = 0;
  private stopped: boolean = false;
  private unsubscribe: () => void;
  constructor(store: ChatStore, policy: ContentWindowPolicy) {
    this.store = store; this.policy = policy; this.key = `content-${++ContentProtection.nextOwner}`;
    this.unsubscribe = store.subscribeProtection(() => this.refresh());
  }
  open(): ContentScope {
    const id = ++this.nextScope;
    if (!this.stopped) this.scopes.set(id, []);
    return {
      update: (chatIds: readonly number[]): void => {
        if (this.stopped || !this.scopes.has(id)) return;
        this.scopes.set(id, Array.from(new Set(chatIds))); this.refresh();
      },
      close: (): void => { if (this.scopes.delete(id)) this.refresh(); }
    };
  }
  snapshot(): { required: boolean; surfaces: number } { return { required: this.policy.has(this.key), surfaces: this.scopes.size }; }
  private refresh(): void {
    if (this.stopped) return;
    let required = false;
    this.scopes.forEach(ids => { if (ids.some(id => !Number.isSafeInteger(id) || id === 0 || this.store.getChat(id)?.kind === 'secret' || this.store.getChat(id)?.hasProtectedContent !== false)) required = true; });
    this.policy.require(this.key, required);
  }
  clear(): void { this.scopes.clear(); this.policy.release(this.key); }
  stop(): void { if (!this.stopped) { this.stopped = true; this.unsubscribe(); this.clear(); } }
}
