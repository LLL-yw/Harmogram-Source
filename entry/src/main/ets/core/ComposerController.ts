import type { MessageSummary, TdObject } from './Models';
import { DraftService, emptyDraft } from './DraftService';
import type { ChatDraft } from './DraftService';
import { MessageTextDraft, validateText } from './MessageActions';
import type { UserSummary } from './SocialModels';
import { validateAttachment } from './OutgoingAttachment';
import type { OutgoingAttachment, AttachmentStorage } from './OutgoingAttachment';
import { styleText, textBoundary } from './TextStyles';
import { isPickerEmoji } from './EmojiPicker';
import { blockCodeText } from './BlockCode';
import { quoteText } from './BlockQuote';
import type { TextStyle } from './TextStyles';

export interface ComposerCommands {
  editCaption?(chatId: number, messageId: number, text: string, entities: TdObject[], original: string, above: boolean, active: () => boolean): Promise<void>;
  canQuote?(chatId: number): boolean;
  send(chatId: number, draft: ChatDraft): Promise<MessageSummary>;
  edit(chatId: number, messageId: number, text: string, entities: TdObject[]): Promise<void>;
  sendAttachment?(chatId: number, draft: ChatDraft, file: OutgoingAttachment): Promise<MessageSummary>;
}
export interface ComposerSnapshot {
  editingCaption?: boolean; canPositionCaption?: boolean; captionAbove?: boolean;
  chatId: number; text: string; editingId: number; replyId: number; replyLabel: string; sending: boolean;
  error: string; syncError: string; syncPending: boolean; conflict: boolean; supported: boolean;
  attachment?: OutgoingAttachment;
  entities?: TdObject[];
}
export function emptyComposer(): ComposerSnapshot {
  return { chatId: 0, text: '', editingId: 0, replyId: 0, replyLabel: '', sending: false,
    error: '', syncError: '', syncPending: false, conflict: false, supported: true };
}

// Normal drafts belong to chats. Editing is a separate temporary buffer and never becomes a chat draft.
export class ComposerController {
  private drafts: DraftService;
  private commands: ComposerCommands;
  private chatId: number = 0;
  private editingId: number = 0;
  private editBuffer = new MessageTextDraft();
  private editEpoch: number = 0;
  private captionSource = '';
  private canPositionCaption = false;
  private captionAbove = false;
  private stopped: boolean = false;
  private submitting = new Set<number>();
  private errors = new Map<number, string>();
  private listeners = new Set<() => void>();
  private attachments = new Map<number, OutgoingAttachment>();
  private storage: AttachmentStorage | undefined;
  private unsubscribe: () => void;
  constructor(drafts: DraftService, commands: ComposerCommands, storage?: AttachmentStorage) {
    this.drafts = drafts; this.commands = commands;
    this.storage = storage;
    this.unsubscribe = drafts.subscribe(chatId => { if (chatId === this.chatId) this.changed(); });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  snapshot(): ComposerSnapshot {
    if (!this.chatId) return emptyComposer();
    const draft = this.drafts.get(this.chatId);
    return { chatId: this.chatId, text: this.editingId ? this.editBuffer.text : draft.text, editingId: this.editingId,
      editingCaption: !!this.editingId && !!this.captionSource, canPositionCaption: !!this.editingId && this.canPositionCaption, captionAbove: !!this.editingId && this.captionAbove,
      replyId: this.editingId ? 0 : draft.replyId, replyLabel: draft.replyLabel, sending: this.submitting.has(this.chatId),
      error: this.errors.get(this.chatId) || '', syncError: draft.error, syncPending: draft.dirty,
      conflict: draft.conflict, supported: this.editingId ? true : draft.supported && draft.loaded,
      attachment: !this.editingId && this.attachments.has(this.chatId) ? { ...this.attachments.get(this.chatId)! } : undefined,
      entities: JSON.parse(JSON.stringify(this.editingId ? this.editBuffer.entities : draft.entities)) as TdObject[] };
  }
  hasAttachment(chatId: number): boolean { return this.attachments.has(chatId); }
  attach(file: OutgoingAttachment): void {
    if (this.stopped || !this.chatId || this.editingId || this.submitting.has(this.chatId) || !this.snapshot().supported || this.snapshot().conflict) throw new Error('当前不能添加附件');
    validateAttachment(file);
    const previous = this.attachments.get(this.chatId);
    if (previous?.id === file.id) return;
    if (!previous && this.attachments.size >= 6) throw new Error('最多为 6 个聊天保留附件，请先移除或发送');
    this.attachments.set(this.chatId, { ...file });
    if (previous) this.storage?.release(previous).catch(() => undefined);
    this.errors.delete(this.chatId); this.changed();
  }
  removeAttachment(): void {
    if (this.submitting.has(this.chatId)) return;
    const previous = this.attachments.get(this.chatId);
    this.attachments.delete(this.chatId);
    if (previous) this.storage?.release(previous).catch(() => undefined);
    this.changed();
  }
  setAttachmentSelfDestruct(seconds: number): void {
    const file = this.attachments.get(this.chatId);
    if (!file || this.stopped || this.editingId || this.submitting.has(this.chatId)) throw new Error('当前不能修改附件发送方式');
    const next: OutgoingAttachment = { ...file, selfDestruct: seconds === 0 ? undefined : seconds };
    validateAttachment(next); this.attachments.set(this.chatId, next); this.errors.delete(this.chatId); this.changed();
  }
  appendBotCommand(command: string): void {
    if (!/^[a-z0-9_]{1,32}$/.test(command)) throw new Error('机器人命令无效');
    this.appendBotText('/' + command, true);
  }
  appendBotKeyboardText(text: string): void {
    if (!text.trim() || Array.from(text).length > 1024 || /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(text)) throw new Error('回复键盘文字无效');
    this.appendBotText(text, /^\/[a-z0-9_]{1,32}$/.test(text));
  }
  private appendBotText(value: string, commandEntity: boolean): void {
    const state = this.snapshot();
    if (!this.chatId || this.stopped || state.sending || state.editingId || state.attachment || !state.supported || state.conflict) throw new Error('当前不能填入机器人文字');
    const draft = this.drafts.get(this.chatId), prefix = draft.text ? `${draft.text}\n` : '', text = prefix + value;
    const entities: TdObject[] = commandEntity ? draft.entities.concat([{ '@type': 'textEntity', offset: prefix.length, length: value.length, type: { '@type': 'textEntityTypeBotCommand' } }]) : draft.entities;
    validateText(text, entities); this.drafts.update(this.chatId, text, entities, draft.replyId, draft.replyLabel); this.changed();
  }
  select(chatId: number): void {
    this.chatId = chatId; this.captionSource = ''; this.editingId = 0; this.editEpoch++; this.editBuffer.reset(); this.changed();
  }
  change(text: string): void {
    if (!this.chatId || this.stopped || this.submitting.has(this.chatId)) return;
    this.errors.delete(this.chatId);
    if (this.editingId) { if (text === this.editBuffer.text) return; this.editBuffer.edit(text); this.changed(); }
    else {
      const draft = this.drafts.get(this.chatId);
      if (text === draft.text) return;
      const buffer = new MessageTextDraft(); buffer.reset(draft.text, draft.entities); buffer.edit(text);
      this.drafts.update(this.chatId, text, buffer.entities, draft.replyId, draft.replyLabel);
    }
  }
  mention(user: UserSummary): void {
    if (this.editingId || this.submitting.has(this.chatId) || !this.chatId) return;
    const draft = this.drafts.get(this.chatId);
    const prefix = draft.text && !/\s$/.test(draft.text) ? ' ' : '';
    const label = `@${user.username || user.name}`;
    const entity: TdObject = { '@type': 'textEntity', offset: draft.text.length + prefix.length, length: label.length,
      type: { '@type': 'textEntityTypeMentionName', user_id: user.id } };
    this.drafts.update(this.chatId, `${draft.text}${prefix}${label} `, draft.entities.concat([entity]), draft.replyId, draft.replyLabel);
  }
  insertEmoji(emoji: string, start: number, end: number): number {
    const state = this.snapshot();
    if (!isPickerEmoji(emoji) || this.stopped || !this.chatId || state.sending || !state.supported || state.conflict ||
      !textBoundary(state.text, start) || !textBoundary(state.text, end) || end < start) throw new Error('当前输入位置无法插入表情');
    const text = state.text.slice(0, start) + emoji + state.text.slice(end);
    const delta = emoji.length - (end - start);
    const entities: TdObject[] = [];
    for (const entity of state.entities || []) {
      const offset = Number(entity.offset), length = Number(entity.length);
      if (offset + length <= start) entities.push(entity);
      else if (offset >= end) entities.push({ ...entity, offset: offset + delta });
      else if (offset <= start && offset + length >= end && ['textEntityTypeBold', 'textEntityTypeItalic', 'textEntityTypeUnderline', 'textEntityTypeStrikethrough', 'textEntityTypeSpoiler'].includes((entity.type as TdObject)?.['@type'])) {
        entities.push({ ...entity, length: length + delta });
      }
    }
    validateText(text, entities, state.attachment || state.editingCaption ? 1024 : 4096);
    if (this.editingId) { this.editBuffer.reset(text, entities); this.changed(); }
    else {
      this.drafts.update(this.chatId, text, entities, state.replyId, state.replyLabel);
    }
    return start + emoji.length;
  }
  format(start: number, end: number, style: TextStyle): void {
    const state = this.snapshot();
    if (this.stopped || !this.chatId || state.sending || !state.supported || state.conflict) throw new Error('当前不能修改文字格式');
    const entities = styleText(state.text, state.entities || [], start, end, style);
    if (this.editingId) { this.editBuffer.reset(state.text, entities); this.changed(); }
    else { const draft = this.drafts.get(this.chatId); this.drafts.update(this.chatId, draft.text, entities, draft.replyId, draft.replyLabel); }
  }
  blockCode(start: number, end: number, language: string): void {
    const state = this.snapshot();
    if (this.stopped || !this.chatId || state.sending || !state.supported || state.conflict) throw new Error('当前不能修改文字格式');
    const entities = blockCodeText(state.text, state.entities || [], start, end, language);
    if (this.editingId) { this.editBuffer.reset(state.text, entities); this.changed(); }
    else { const draft = this.drafts.get(this.chatId); this.drafts.update(this.chatId, draft.text, entities, draft.replyId, draft.replyLabel); }
  }
  quote(start: number, end: number, expandable: boolean = false): void {
    const state = this.snapshot();
    if (this.stopped || !this.chatId || state.sending || !state.supported || state.conflict || this.commands.canQuote?.(this.chatId) === false) throw new Error('当前聊天不能修改引用格式');
    const entities = quoteText(state.text, state.entities || [], start, end, expandable);
    if (this.editingId) { this.editBuffer.reset(state.text, entities); this.changed(); }
    else { const draft = this.drafts.get(this.chatId); this.drafts.update(this.chatId, draft.text, entities, draft.replyId, draft.replyLabel); }
  }
  reply(message: MessageSummary): void {
    if (message.chatId !== this.chatId || this.submitting.has(this.chatId)) throw new Error('会话已切换');
    this.captionSource = ''; this.editingId = 0; this.editEpoch++; this.editBuffer.reset();
    const draft = this.drafts.get(this.chatId);
    this.drafts.update(this.chatId, draft.text, draft.entities, message.id, message.text);
  }
  cancelReply(): void {
    const draft = this.drafts.get(this.chatId);
    this.drafts.update(this.chatId, draft.text, draft.entities);
  }
  edit(message: MessageSummary, captionSource: string = ''): void {
    if (message.chatId !== this.chatId || this.submitting.has(this.chatId)) throw new Error('会话已切换');
    this.captionSource = captionSource;
    this.canPositionCaption = !!captionSource && !message.mediaAlbumId && ['photo', 'video', 'animation'].includes(message.media?.kind || '');
    this.captionAbove = !!captionSource && message.media?.captionAbove === true;
    this.editingId = message.id; this.editEpoch++;
    this.editBuffer.reset(captionSource ? message.media?.caption || '' : message.text, message.textEntities || []); this.changed();
  }
  positionCaption(above: boolean): void {
    if (!this.editingId || !this.canPositionCaption || this.submitting.has(this.chatId)) return;
    this.captionAbove = above; this.changed();
  }
  cancelEdit(): void { this.captionSource = ''; this.editingId = 0; this.editEpoch++; this.editBuffer.reset(); this.changed(); }
  reconcile(isDeleted: (id: number) => boolean): void {
    const draft = this.chatId ? this.drafts.get(this.chatId) : emptyDraft();
    if (draft.supported && draft.replyId && isDeleted(draft.replyId)) this.cancelReply();
    if (this.editingId && isDeleted(this.editingId)) {
      this.cancelEdit(); this.errors.set(this.chatId, '编辑的消息已删除'); this.changed();
    }
  }
  resolve(useRemote: boolean): void { this.drafts.resolve(this.chatId, useRemote); }
  saveDraft(): Promise<void> { return this.drafts.flush(this.chatId); }
  async submit(): Promise<void> {
    const chatId = this.chatId;
    if (this.stopped || !chatId || this.submitting.has(chatId)) throw new Error('当前不能提交消息');
    const draft = this.drafts.get(chatId);
    const editingId = this.editingId;
    const editEpoch = this.editEpoch;
    const editText = this.editBuffer.text;
    const editEntities = JSON.parse(JSON.stringify(this.editBuffer.entities)) as TdObject[];
    const attachment = !editingId ? this.attachments.get(chatId) : undefined;
    if (!editingId && (!draft.supported || draft.conflict)) throw new Error('请先处理此聊天的同步草稿');
    this.submitting.add(chatId); this.errors.delete(chatId); this.changed();
    try {
      if (editingId) {
        if (this.captionSource) {
          if (!this.commands.editCaption) throw new Error('当前连接不支持编辑说明');
          await this.commands.editCaption(chatId, editingId, editText, editEntities, this.captionSource, this.captionAbove,
            () => !this.stopped && this.chatId === chatId && this.editEpoch === editEpoch);
        } else await this.commands.edit(chatId, editingId, editText, editEntities);
        if (this.chatId === chatId && this.editEpoch === editEpoch) this.cancelEdit();
      } else {
        if (attachment && !this.commands.sendAttachment) throw new Error('当前连接不支持附件发送');
        const sent = attachment ? await this.commands.sendAttachment!(chatId, draft, { ...attachment }) : await this.commands.send(chatId, draft);
        if (!this.stopped) {
          // Accepted files remain available to TDLib for upload, retry and local preview.
          if (attachment && this.attachments.get(chatId)?.id === attachment.id) this.attachments.delete(chatId);
          this.drafts.clearAccepted(chatId, draft.revision);
          if (sent.state === 'failed') this.errors.set(chatId, '消息发送失败，请从消息菜单重试');
        }
      }
    } catch (error) {
      if (!this.stopped) this.errors.set(chatId, error instanceof Error ? error.message : '提交失败，输入仍保留');
      throw error;
    } finally { this.submitting.delete(chatId); this.changed(); }
  }
  hasLocalAttachments(): boolean { return this.attachments.size > 0; }
  stop(): void {
    this.stopped = true; this.captionSource = ''; this.unsubscribe(); this.listeners.clear(); this.editBuffer.reset(); this.errors.clear();
    // In-flight outcomes may be uncertain; do not remove files TDLib might already own.
    this.attachments.forEach((file, chatId) => { if (!this.submitting.has(chatId)) this.storage?.release(file).catch(() => undefined); });
    this.attachments.clear();
  }
}
