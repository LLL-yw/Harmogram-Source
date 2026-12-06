import { asObject, numberValue, textValue } from './Models';
import type { TdObject } from './Models';
import { TdClient } from './TdClient';

export interface ChatDraft {
  text: string;
  entities: TdObject[];
  replyId: number;
  replyLabel: string;
  revision: number;
  supported: boolean;
  loaded: boolean;
  dirty: boolean;
  error: string;
  conflict: boolean;
}
interface DraftEntry {
  value: ChatDraft;
  remote: ChatDraft | undefined;
  timer: ReturnType<typeof setTimeout> | undefined;
  flight: Promise<void> | undefined;
  sentSignature: string;
}
export function emptyDraft(): ChatDraft {
  return { text: '', entities: [], replyId: 0, replyLabel: '', revision: 0, supported: true, loaded: false, dirty: false, error: '', conflict: false };
}
function copy(value: ChatDraft): ChatDraft { return { ...value, entities: JSON.parse(JSON.stringify(value.entities)) as TdObject[] }; }
function signature(value: ChatDraft): string { return JSON.stringify([value.text, value.entities, value.replyId, value.supported]); }
function decode(value: unknown): ChatDraft {
  const draft = asObject(value);
  if (!draft['@type']) return { ...emptyDraft(), loaded: true };
  const content = asObject(draft.content);
  const text = asObject(content.text);
  const reply = asObject(draft.reply_to);
  // JSON int64 is a decimal string; treating it as an int53 number would silently drop effects.
  const noEffect = draft.effect_id === undefined || draft.effect_id === null || draft.effect_id === 0 || draft.effect_id === '0';
  const supported = content['@type'] === 'draftMessageContentText' && noEffect && !asObject(draft.suggested_post_info)['@type'] &&
    (!reply['@type'] || (reply['@type'] === 'inputMessageReplyToMessage' && !asObject(reply.quote)['@type'] &&
      !numberValue(reply.checklist_task_id) && !textValue(reply.poll_option_id)));
  return { ...emptyDraft(), supported, loaded: true, text: textValue(text.text),
    entities: Array.isArray(text.entities) ? text.entities.map(asObject) : [],
    replyId: reply['@type'] === 'inputMessageReplyToMessage' ? numberValue(reply.message_id) : 0,
    replyLabel: reply['@type'] === 'inputMessageReplyToMessage' ? '回复消息' : '',
    error: supported ? '' : '此聊天有暂不支持的草稿，请在其他客户端处理' };
}

export class DraftService {
  private client: TdClient;
  private entries = new Map<number, DraftEntry>();
  private listeners = new Set<(chatId: number) => void>();
  private stopped: boolean = false;
  private ready: boolean = false;
  private epoch: number = 0;
  private delayMs: number;
  constructor(client: TdClient, delayMs: number = 500) { this.client = client; this.delayMs = delayMs; }
  subscribe(listener: (chatId: number) => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  private changed(chatId: number): void { this.listeners.forEach(listener => listener(chatId)); }
  private entry(chatId: number): DraftEntry {
    let entry = this.entries.get(chatId);
    if (!entry) {
      entry = { value: emptyDraft(), remote: undefined, timer: undefined, flight: undefined, sentSignature: '' };
      this.entries.set(chatId, entry);
    }
    return entry;
  }
  get(chatId: number): ChatDraft { return copy(this.entries.get(chatId)?.value || emptyDraft()); }
  update(chatId: number, text: string, entities: TdObject[], replyId: number = 0, replyLabel: string = ''): void {
    if (this.stopped || !chatId) return;
    const entry = this.entry(chatId);
    if (!entry.value.loaded) throw new Error('草稿尚未加载，请稍后输入');
    if (!entry.value.supported) throw new Error(entry.value.error);
    entry.value = { ...entry.value, text, entities: JSON.parse(JSON.stringify(entities)) as TdObject[], replyId, replyLabel,
      revision: entry.value.revision + 1, dirty: true, error: '' };
    this.schedule(chatId, entry);
    this.changed(chatId);
  }
  clearAccepted(chatId: number, revision: number): void {
    const entry = this.entry(chatId);
    if (entry.value.revision !== revision) return;
    // Send requests do not clear the cloud draft; explicitly clear only the accepted snapshot.
    this.update(chatId, '', []);
  }
  setReady(ready: boolean): void {
    this.ready = ready;
    if (ready) this.entries.forEach((entry, chatId) => { if (entry.value.dirty) this.schedule(chatId, entry); });
  }
  apply(update: TdObject): void {
    let chatId = 0;
    let value: unknown;
    if (update['@type'] === 'updateNewChat') { const chat = asObject(update.chat); chatId = numberValue(chat.id); value = chat.draft_message; }
    else if (update['@type'] === 'updateChatDraftMessage') { chatId = numberValue(update.chat_id); value = update.draft_message; }
    else return;
    if (!chatId || this.stopped) return;
    const entry = this.entry(chatId);
    const remote = decode(value);
    const loaded = entry.value.loaded;
    entry.value = { ...entry.value, loaded: true };
    const key = signature(remote);
    if ((entry.flight && key === entry.sentSignature) || key === signature(entry.value)) { if (!loaded) this.changed(chatId); return; }
    if (entry.value.dirty || entry.flight) {
      entry.remote = copy(remote); entry.value = { ...entry.value, conflict: true };
    } else entry.value = { ...remote, revision: entry.value.revision + 1 };
    this.changed(chatId);
  }
  resolve(chatId: number, useRemote: boolean): void {
    const entry = this.entry(chatId);
    if (!entry.remote) return;
    if (entry.flight) throw new Error('草稿保存中，请稍后处理同步冲突');
    if (useRemote) {
      if (entry.timer !== undefined) clearTimeout(entry.timer);
      entry.timer = undefined;
      entry.value = { ...entry.remote, revision: entry.value.revision + 1, conflict: false, dirty: false };
    } else {
      if (!entry.remote.supported) throw new Error('另一端有不支持的草稿，不能自动覆盖');
      entry.value = { ...entry.value, revision: entry.value.revision + 1, conflict: false, dirty: true };
      this.schedule(chatId, entry);
    }
    entry.remote = undefined;
    this.changed(chatId);
  }
  async load(chatId: number): Promise<void> {
    if (!this.ready || this.stopped) return;
    const entry = this.entry(chatId);
    const revision = entry.value.revision;
    const epoch = this.epoch;
    let chat: TdObject;
    try { chat = await this.client.request('getChat', { chat_id: chatId }); }
    catch (error) {
      if (!this.stopped && epoch === this.epoch && revision === entry.value.revision) {
        entry.value = { ...entry.value, error: '草稿加载失败，请重新打开聊天' }; this.changed(chatId);
      }
      throw error;
    }
    if (this.stopped || epoch !== this.epoch || revision !== entry.value.revision || chat['@type'] !== 'chat' || numberValue(chat.id) !== chatId) return;
    this.apply({ '@type': 'updateNewChat', chat });
  }
  private schedule(chatId: number, entry: DraftEntry): void {
    if (entry.timer !== undefined) clearTimeout(entry.timer);
    if (!this.ready || this.stopped || entry.value.conflict) return;
    entry.timer = setTimeout(() => { entry.timer = undefined; this.flush(chatId).catch(() => undefined); }, this.delayMs);
  }
  flush(chatId: number): Promise<void> {
    const entry = this.entry(chatId);
    if (entry.timer !== undefined) clearTimeout(entry.timer);
    entry.timer = undefined;
    if (entry.flight) return entry.flight;
    if (!this.ready || this.stopped || !entry.value.dirty || entry.value.conflict || !entry.value.supported) return Promise.resolve();
    const draft = copy(entry.value);
    const epoch = this.epoch;
    entry.sentSignature = signature(draft);
    const request = this.client.request('setChatDraftMessage', { chat_id: chatId, topic_id: null,
      draft_message: draft.text || draft.replyId ? { '@type': 'draftMessage', date: Math.floor(Date.now() / 1000), effect_id: 0,
        suggested_post_info: null, reply_to: draft.replyId ? { '@type': 'inputMessageReplyToMessage', message_id: draft.replyId,
          quote: null, checklist_task_id: 0, poll_option_id: '' } : null,
        content: { '@type': 'draftMessageContentText', text: { '@type': 'formattedText', text: draft.text, entities: draft.entities },
          link_preview_options: { '@type': 'linkPreviewOptions', is_disabled: false } } } : null
    }).then(response => {
      if (this.stopped || epoch !== this.epoch) return;
      if (response['@type'] !== 'ok') throw new Error('草稿保存未确认');
      if (entry.value.revision === draft.revision) entry.value = { ...entry.value, dirty: false, error: '' };
      this.changed(chatId);
    }).catch(error => {
      if (this.stopped || epoch !== this.epoch) return;
      entry.sentSignature = '';
      entry.value = { ...entry.value, error: error instanceof Error ? error.message : '草稿保存失败，文字仍保留在当前连接中' };
      this.changed(chatId);
      throw error;
    }).finally(() => {
      if (entry.flight === request) {
        entry.flight = undefined;
        if (!this.stopped && entry.value.dirty && !entry.value.error && !entry.value.conflict) this.schedule(chatId, entry);
      }
    });
    entry.flight = request;
    return request;
  }
  async flushAll(): Promise<void> {
    for (let pass = 0; pass < 3; pass++) {
      await Promise.all(Array.from(this.entries.keys()).map(chatId => this.flush(chatId)));
      if (!Array.from(this.entries.values()).some(entry => entry.value.dirty && !entry.value.error && !entry.value.conflict)) break;
    }
  }
  hasUnsaved(): boolean { return Array.from(this.entries.values()).some(entry => entry.value.dirty || !!entry.value.conflict); }
  stop(): void {
    this.stopped = true; this.epoch++; this.ready = false;
    this.entries.forEach(entry => { if (entry.timer !== undefined) clearTimeout(entry.timer); });
    this.entries.clear(); this.listeners.clear();
  }
}
