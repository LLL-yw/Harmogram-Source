import { asObject, numberValue } from './Models';
import type { TdObject } from './Models';
import { ChatStore } from './ChatStore';
import { TdClient } from './TdClient';

export interface ActivityClock {
  now(): number;
  later(task: () => void, delay: number): ReturnType<typeof setTimeout>;
  cancel(timer: ReturnType<typeof setTimeout>): void;
}
export interface ActivitySender { key: string; kind: string; id: number; action: string; progress: number; expires: number; }
export interface ActivitySnapshot { chatId: number; label: string; senders: ActivitySender[]; }
interface OutgoingActivity {
  chatId: number; desired: boolean; sent: boolean; flight: boolean; lastSend: number; lastEdit: number; revision: number; sentRevision: number;
}
const labels: { [key: string]: string } = {
  chatActionTyping: '正在输入…', chatActionRecordingVoiceNote: '正在录音…', chatActionRecordingVideo: '正在录制视频…',
  chatActionRecordingVideoNote: '正在录制视频消息…', chatActionUploadingPhoto: '正在上传图片…',
  chatActionUploadingVideo: '正在上传视频…', chatActionUploadingVoiceNote: '正在上传语音…',
  chatActionUploadingVideoNote: '正在上传视频消息…', chatActionUploadingDocument: '正在上传文件…',
  chatActionChoosingSticker: '正在选择贴纸…', chatActionChoosingLocation: '正在选择位置…', chatActionChoosingContact: '正在选择联系人…'
};
const defaultClock: ActivityClock = { now: () => Date.now(), later: (task, delay) => setTimeout(task, delay), cancel: timer => clearTimeout(timer) };

// Activity is transient, current-chat state. It never contains or transmits composer text.
export class ChatActivity {
  private client: TdClient;
  private store: ChatStore;
  private allowed: (chatId: number) => boolean;
  private me: () => number;
  private clock: ActivityClock;
  private active: number = 0;
  private focused: boolean = false;
  private visible: boolean = true;
  private stopped: boolean = false;
  private incoming = new Map<string, ActivitySender>();
  private outgoing = new Map<number, OutgoingActivity>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();
  constructor(client: TdClient, store: ChatStore, allowed: (chatId: number) => boolean, me: () => number, clock: ActivityClock = defaultClock) {
    this.client = client; this.store = store; this.allowed = allowed; this.me = me; this.clock = clock;
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  private eligible(chatId: number): boolean {
    const chat = this.store.getChat(chatId);
    return !!chat && chat.kind !== 'secret' && chat.kind !== 'channel' && !(chat.kind === 'private' && chat.peerId === this.me()) && this.allowed(chatId);
  }
  select(chatId: number): void {
    if (this.stopped) return;
    this.cancel(); this.active = Number.isSafeInteger(chatId) ? chatId : 0; this.focused = false; this.incoming.clear(); this.schedule(); this.changed();
  }
  focus(chatId: number, focused: boolean): void {
    if (this.stopped || chatId !== this.active) return;
    this.focused = focused && this.visible;
    if (!this.focused) this.cancel();
  }
  setVisible(visible: boolean): void {
    if (this.stopped) return;
    this.visible = visible;
    if (!visible) { this.focused = false; this.incoming.clear(); this.cancel(); this.changed(); }
    this.schedule();
  }
  typing(chatId: number, hasText: boolean): void {
    if (this.stopped || chatId !== this.active) return;
    if (!hasText || !this.visible || !this.focused || !this.eligible(chatId)) { this.cancel(); return; }
    let entry = this.outgoing.get(chatId);
    if (!entry) {
      if (this.outgoing.size >= 8) return;
      entry = { chatId, desired: true, sent: false, flight: false, lastSend: -Infinity, lastEdit: this.clock.now(), revision: 0, sentRevision: -1 };
      this.outgoing.set(chatId, entry);
    }
    entry.desired = true; entry.lastEdit = this.clock.now(); entry.revision++;
    this.pump(entry); this.schedule();
  }
  cancel(): void {
    this.outgoing.forEach(entry => { entry.desired = false; this.pump(entry); }); this.schedule();
  }
  refreshAccess(): void { if (!this.stopped) { this.outgoing.forEach(entry => this.pump(entry)); this.schedule(); } }
  private pump(entry: OutgoingActivity): void {
    if (this.stopped || entry.flight || this.outgoing.get(entry.chatId) !== entry) return;
    const now = this.clock.now();
    if (entry.desired && (entry.chatId !== this.active || !this.focused || !this.visible || !this.eligible(entry.chatId) || now - entry.lastEdit >= 5500)) entry.desired = false;
    const typing = entry.desired;
    if (typing && (entry.sentRevision === entry.revision || entry.sent && now - entry.lastSend < 4000)) return;
    if (!typing && !entry.sent) { this.outgoing.delete(entry.chatId); return; }
    entry.sent = typing; entry.flight = true;
    if (typing) { entry.lastSend = now; entry.sentRevision = entry.revision; }
    // Serialize cancel behind a pending typing RPC so a late typing response cannot revive it.
    this.client.request('sendChatAction', { chat_id: entry.chatId, topic_id: null, business_connection_id: '',
      action: typing ? { '@type': 'chatActionTyping' } : null }).catch(() => undefined).finally(() => {
      if (this.stopped || this.outgoing.get(entry.chatId) !== entry) return;
      entry.flight = false; this.pump(entry); this.schedule();
    });
  }
  apply(update: TdObject): void {
    if (this.stopped || !this.visible || update['@type'] !== 'updateChatAction' || !this.active || numberValue(update.chat_id) !== this.active || update.topic_id) return;
    const chat = this.store.getChat(this.active);
    if (!chat || chat.kind === 'channel' || chat.kind === 'secret') return;
    const sender = asObject(update.sender_id), kind = sender['@type'] === 'messageSenderUser' ? 'user' : sender['@type'] === 'messageSenderChat' ? 'chat' : '';
    const id = numberValue(kind === 'user' ? sender.user_id : sender.chat_id);
    if (!kind || !Number.isSafeInteger(id) || !id || kind === 'user' && (id <= 0 || id === this.me())) return;
    const action = asObject(update.action), type = action['@type'], key = `${kind}:${id}`;
    if (!labels[type]) { if (this.incoming.delete(key)) { this.changed(); this.schedule(); } return; }
    this.incoming.delete(key);
    if (this.incoming.size >= 32) this.incoming.delete(this.incoming.keys().next().value || '');
    this.incoming.set(key, { key, kind, id, action: type, progress: Math.max(0, Math.min(100, numberValue(action.progress))), expires: this.clock.now() + 5500 });
    this.changed(); this.schedule();
  }
  snapshot(): ActivitySnapshot {
    const now = this.clock.now(), senders = Array.from(this.incoming.values()).filter(sender => sender.expires > now).map(sender => ({ ...sender }));
    const phrases = senders.slice(0, 2).map(sender => {
      const name = sender.kind === 'user' ? this.store.getUser(sender.id)?.name : this.store.getChat(sender.id)?.title;
      return `${(name || (this.store.getChat(this.active)?.kind === 'private' ? '对方' : '某位成员')).slice(0, 32)}${labels[sender.action]}`;
    });
    return { chatId: this.active, senders, label: phrases.join('，') + (senders.length > 2 ? ` 等 ${senders.length} 人正在活动` : '') };
  }
  private schedule(): void {
    if (this.timer !== undefined) this.clock.cancel(this.timer); this.timer = undefined;
    if (this.stopped) return;
    const now = this.clock.now(); let next = Infinity;
    this.incoming.forEach(sender => { next = Math.min(next, sender.expires); });
    this.outgoing.forEach(entry => {
      if (entry.desired) {
        if (entry.lastEdit + 5500 > now) next = Math.min(next, entry.lastEdit + 5500);
        if (!entry.flight && entry.revision !== entry.sentRevision) next = Math.min(next, entry.lastSend + 4000);
      }
    });
    if (!Number.isFinite(next)) return;
    this.timer = this.clock.later(() => {
      this.timer = undefined; let changed = false; const time = this.clock.now();
      this.incoming.forEach((sender, key) => { if (sender.expires <= time) { this.incoming.delete(key); changed = true; } });
      this.outgoing.forEach(entry => this.pump(entry));
      if (changed) this.changed(); this.schedule();
    }, Math.max(1, next - now));
  }
  stop(): void {
    if (this.stopped) return;
    // Best effort cancel for acknowledged activity. Pending RPC activity also expires remotely.
    this.cancel(); this.stopped = true; this.focused = false; this.incoming.clear(); this.outgoing.clear();
    if (this.timer !== undefined) this.clock.cancel(this.timer); this.timer = undefined; this.listeners.clear();
  }
}
