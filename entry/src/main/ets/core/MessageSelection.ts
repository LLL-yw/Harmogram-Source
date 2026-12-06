import { asObject, numberValue } from './Models';
import type { MessageSummary, TdObject } from './Models';
import { ChatStore } from './ChatStore';
import { MessageActions } from './MessageActions';
import type { ActionTarget } from './MessageActions';
import { TdClient } from './TdClient';
import { forwardFlags } from './ForwardOptions';
import { isScheduledMessage } from './MessageSchedule';
import type { ForwardOptions } from './ForwardOptions';

export interface SelectionSnapshot { chatId: number; ids: number[]; busy: boolean; }
export interface SelectionPlan {
  id: number; chatId: number; ids: number[]; count: number; preview: string;
  canCopy: boolean; canForward: boolean; canDeleteSelf: boolean; canDeleteAll: boolean;
  canForwardCopy?: boolean;
}
export interface BulkForwardResult { accepted: number; failed: number; uncertain: number; }

// One chat, at most 100 settled messages. Public snapshots/plans never own the mutable IDs.
export class MessageSelection {
  private client: TdClient;
  private store: ChatStore;
  private actions: MessageActions;
  private chatId: number = 0;
  private ids = new Set<number>();
  private epoch: number = 0;
  private stopped: boolean = false;
  private busy: boolean = false;
  private serial: number = 0;
  private plan: SelectionPlan | undefined;
  private plannedAt: number = 0;
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  constructor(client: TdClient, store: ChatStore, actions: MessageActions) {
    this.client = client; this.store = store; this.actions = actions;
    this.unsubscribe = store.subscribe(() => this.reconcile());
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  snapshot(): SelectionSnapshot { return { chatId: this.chatId, ids: Array.from(this.ids).sort((a, b) => a - b), busy: this.busy }; }
  private editable(): void {
    if (this.stopped) throw new Error('连接已关闭');
    if (this.busy) throw new Error('批量操作正在处理');
  }
  private selectable(chatId: number, id: number): MessageSummary {
    if (!Number.isSafeInteger(chatId) || !chatId || !Number.isSafeInteger(id) || id <= 0) throw new Error('消息不可选择');
    const message = this.store.listMessages(chatId).find(value => value.id === id);
    if (!message || message.state !== 'sent' || this.store.isDeleted(chatId, id)) throw new Error('仅能选择当前已加载且发送成功的消息');
    return message;
  }
  enter(chatId: number, id: number): void {
    this.editable(); this.selectable(chatId, id);
    this.clear(); this.chatId = chatId; this.ids.add(id); this.changed();
  }
  toggle(chatId: number, id: number): void {
    this.editable();
    if (!this.chatId || chatId !== this.chatId) throw new Error('会话已切换');
    if (this.ids.has(id)) this.ids.delete(id);
    else {
      this.selectable(chatId, id);
      if (this.ids.size >= 100) throw new Error('一次最多选择 100 条消息');
      this.ids.add(id);
    }
    this.plan = undefined; this.epoch++; this.changed();
  }
  private reconcile(): void {
    if (this.stopped || this.busy || !this.chatId) return;
    let changed = false;
    this.ids.forEach(id => { if (this.store.isDeleted(this.chatId, id)) { this.ids.delete(id); changed = true; } });
    if (changed) { this.plan = undefined; this.epoch++; this.changed(); }
  }
  clear(): void { this.epoch++; this.chatId = 0; this.ids.clear(); this.plan = undefined; this.busy = false; this.changed(); }
  private current(epoch: number): void {
    if (this.stopped || epoch !== this.epoch) throw new Error('选择已关闭或会话已切换，请检查操作结果');
  }
  private async inspect(chatId: number, ids: number[], epoch: number): Promise<ActionTarget[]> {
    const targets: ActionTarget[] = new Array(ids.length); let next = 0; let failure: Error | undefined;
    await Promise.all(Array.from({ length: Math.min(4, ids.length) }, async () => {
      while (!failure && next < ids.length) {
        try {
          this.current(epoch); const index = next++;
          if (this.store.isDeleted(chatId, ids[index])) throw new Error('所选消息已删除，请重新选择');
          const target = await this.actions.inspect(chatId, ids[index]); this.current(epoch);
          if (target.message.state !== 'sent') throw new Error('所选消息状态已变化，请重新选择');
          targets[index] = target;
        } catch (error) { failure = error instanceof Error ? error : new Error('消息权限检查失败'); }
      }
    }));
    this.current(epoch); if (failure) throw failure;
    if (ids.some(id => this.store.isDeleted(chatId, id))) throw new Error('所选消息已删除，请重新选择');
    return targets;
  }
  private text(target: ActionTarget): string {
    return target.message.media ? target.message.media.caption : target.message.contentType === 'messageText' ? target.message.text : '';
  }
  async prepare(): Promise<SelectionPlan> {
    this.editable(); this.reconcile();
    const state = this.snapshot();
    if (!state.chatId || !state.ids.length) throw new Error('请先选择消息');
    const epoch = this.epoch; this.busy = true; this.plan = undefined; this.changed();
    try {
      const targets = await this.inspect(state.chatId, state.ids, epoch);
      const kind = this.store.getChat(state.chatId)?.kind;
      const text = targets.map(target => this.text(target)).join('\n\n');
      const plan: SelectionPlan = { id: ++this.serial, chatId: state.chatId, ids: state.ids.slice(), count: state.ids.length,
        preview: targets.map(target => target.message.text || '媒体消息').join(' / ').slice(0, 240),
        canCopy: targets.every(target => target.canCopy && !!this.text(target).trim()) && text.length <= 65536,
        canForward: targets.every(target => target.canForward),
        canForwardCopy: targets.every(target => target.canForwardCopy === true),
        canDeleteSelf: !['supergroup', 'channel', 'secret'].includes(kind || '') && targets.every(target => target.canDeleteSelf),
        canDeleteAll: targets.every(target => target.canDeleteAll) };
      this.plan = plan; this.plannedAt = Date.now(); return { ...plan, ids: plan.ids.slice() };
    } finally { if (epoch === this.epoch) { this.busy = false; this.changed(); this.reconcile(); } }
  }
  private consume(id: number): SelectionPlan {
    this.editable(); this.reconcile();
    const plan = this.plan;
    if (!plan || plan.id !== id || Date.now() - this.plannedAt > 300000) throw new Error('所选范围已变化或确认已过期，请重新检查');
    this.plan = undefined; this.busy = true; this.changed(); return plan;
  }
  private finish(epoch: number): void { if (epoch === this.epoch) { this.busy = false; this.changed(); this.reconcile(); } }
  async copy(id: number): Promise<string> {
    const plan = this.consume(id), epoch = this.epoch;
    try {
      if (!plan.canCopy) throw new Error('所选消息不能全部复制文字或说明');
      const targets = await this.inspect(plan.chatId, plan.ids, epoch);
      if (targets.some(target => !target.canCopy || !this.text(target).trim())) throw new Error('复制权限或文字已变化，请重新检查');
      const text = targets.map(target => this.text(target)).join('\n\n');
      if (text.length > 65536) throw new Error('所选文字过长，请减少消息数量');
      return text;
    } finally { this.finish(epoch); }
  }
  async remove(id: number, revoke: boolean): Promise<void> {
    const plan = this.consume(id), epoch = this.epoch;
    try {
      if (revoke ? !plan.canDeleteAll : !plan.canDeleteSelf) throw new Error('所选消息没有共同的删除权限');
      const targets = await this.inspect(plan.chatId, plan.ids, epoch);
      const chat = await this.client.request('getChat', { chat_id: plan.chatId }); this.current(epoch);
      if (chat['@type'] !== 'chat' || numberValue(chat.id) !== plan.chatId) throw new Error('会话信息不可用，请重新检查');
      const type = asObject(chat.type), forced = type['@type'] === 'chatTypeSupergroup' || type['@type'] === 'chatTypeSecret';
      if (!revoke && forced) throw new Error('此会话删除会对所有成员生效，请重新确认范围');
      if (targets.some(target => revoke ? !target.canDeleteAll : !target.canDeleteSelf)) throw new Error('删除权限已变化，请重新检查');
      if (plan.ids.some(messageId => this.store.isDeleted(plan.chatId, messageId))) throw new Error('所选消息已删除，请重新检查');
      const result = await this.client.request('deleteMessages', { chat_id: plan.chatId, message_ids: plan.ids, revoke }); this.current(epoch);
      if (result['@type'] !== 'ok') throw new Error('删除结果未确认，请刷新检查后再操作');
      // TDLib updates own message deletion; acknowledgement alone does not fabricate store updates.
      plan.ids.forEach(messageId => this.ids.delete(messageId));
    } finally { this.finish(epoch); }
  }
  async forward(id: number, toChatId: number, options?: ForwardOptions): Promise<BulkForwardResult> {
    const flags = forwardFlags(options);
    if (!Number.isSafeInteger(toChatId) || !toChatId) throw new Error('请选择目标会话');
    const plan = this.consume(id), epoch = this.epoch;
    try {
      if (flags.sendCopy ? !plan.canForwardCopy : !plan.canForward) throw new Error(flags.sendCopy ? '所选消息不能全部发送内容副本' : '所选消息不能全部转发');
      const targets = await this.inspect(plan.chatId, plan.ids, epoch);
      if (targets.some(target => flags.sendCopy ? !target.canForwardCopy : !target.canForward)) throw new Error('转发权限已变化，请重新检查');
      const chat = await this.client.request('getChat', { chat_id: toChatId }); this.current(epoch);
      if (chat['@type'] !== 'chat' || numberValue(chat.id) !== toChatId) throw new Error('目标会话不可用');
      if (asObject(chat.type)['@type'] === 'chatTypePrivate' && (asObject(chat.block_list)['@type'] === 'blockListMain' || this.store.getChat(toChatId)?.blockList === 'main')) throw new Error('请先取消屏蔽目标发送者后再转发');
      if (asObject(chat.type)['@type'] === 'chatTypeSecret') throw new Error('暂不支持批量转发到加密聊天');
      if (plan.ids.some(messageId => this.store.isDeleted(plan.chatId, messageId))) throw new Error('所选消息已删除，请重新检查');
      const result = await this.client.request('forwardMessages', { chat_id: toChatId, topic_id: null, from_chat_id: plan.chatId,
        message_ids: plan.ids, options: null, send_copy: flags.sendCopy, remove_caption: flags.removeCaption }); this.current(epoch);
      if (result['@type'] !== 'messages' || !Array.isArray(result.messages) || result.messages.length !== plan.ids.length) throw new Error('转发结果未确认，请检查目标会话；重试可能重复发送');
      const outcome: BulkForwardResult = { accepted: 0, failed: 0, uncertain: 0 }, seen = new Set<number>();
      result.messages.forEach((value, index) => {
        if (value === null) { outcome.failed++; return; }
        const message = asObject(value), messageId = numberValue(message.id);
        if (message['@type'] !== 'message' || message.chat_id !== toChatId || !Number.isSafeInteger(message.id) || messageId <= 0 || seen.has(messageId) || isScheduledMessage(message)) { outcome.uncertain++; return; }
        const sending = asObject(message.sending_state)['@type'];
        if (message.sending_state && sending !== 'messageSendingStatePending' && sending !== 'messageSendingStateFailed') { outcome.uncertain++; return; }
        seen.add(messageId); this.store.mergeSent(message);
        if (sending === 'messageSendingStateFailed') outcome.failed++;
        else { outcome.accepted++; this.ids.delete(plan.ids[index]); }
      });
      return outcome;
    } finally { this.finish(epoch); }
  }
  stop(): void { this.stopped = true; this.clear(); this.unsubscribe(); this.listeners.clear(); }
}
