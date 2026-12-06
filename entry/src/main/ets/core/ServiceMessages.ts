import { asObject, decodeMessage, numberValue } from './Models';
import type { ChatSummary, MessageSummary, TdObject } from './Models';
import type { TdClient } from './TdClient';
import type { ChatStore } from './ChatStore';
import type { ServiceMessageDescription } from './ServiceMessageText';

export interface ServiceMessageTarget { chat: ChatSummary; messageId: number; }
function reference(value?: ServiceMessageDescription): string {
  if (value?.kind === 'pinned' && value.pinnedMessageId) return `message:${value.pinnedMessageId}`;
  if (value?.kind === 'upgraded' && value.supergroupId) return `supergroup:${value.supergroupId}`;
  if (value?.kind === 'upgraded' && value.basicGroupId) return `group:${value.basicGroupId}`;
  return '';
}
export function serviceReferenceLabel(value?: ServiceMessageDescription): string {
  const target = reference(value);
  return target.startsWith('message:') ? '查看原消息' : target.startsWith('supergroup:') ? '查看升级后的群' : target.startsWith('group:') ? '查看原群' : '';
}

// Only one explicit navigation at a time. No prefetch or join RPC is issued for historical events.
export class ServiceMessages {
  private client: TdClient;
  private store: ChatStore;
  private stopped: boolean = false;
  private epoch: number = 0;
  private active: { chatId: number; eventId: number; targetChatId: number; targetMessageId: number } | undefined;
  private unsubscribe: () => void;
  constructor(client: TdClient, store: ChatStore) {
    this.client = client; this.store = store;
    this.unsubscribe = client.subscribe(update => this.update(update));
  }
  cancel(): void { ++this.epoch; this.active = undefined; }
  stop(): void { this.stopped = true; this.cancel(); this.unsubscribe(); }
  async resolve(message: MessageSummary): Promise<ServiceMessageTarget> {
    if (this.stopped || this.active || !Number.isSafeInteger(message.chatId) || !message.chatId || !Number.isSafeInteger(message.id) || message.id <= 0) throw new Error('当前无法打开服务消息引用');
    const expected = reference(message.service);
    if (!expected) throw new Error('此服务消息没有可打开的引用');
    const epoch = ++this.epoch;
    this.active = { chatId: message.chatId, eventId: message.id, targetChatId: 0, targetMessageId: 0 };
    const valid = (): void => { if (this.stopped || epoch !== this.epoch) throw new Error('此跳转已失效，请重新打开'); };
    try {
      const raw = await this.client.request('getMessage', { chat_id: message.chatId, message_id: message.id }); valid();
      const event = decodeMessage(raw);
      if (raw['@type'] !== 'message' || event.chatId !== message.chatId || event.id !== message.id || event.state !== 'sent' || reference(event.service) !== expected) throw new Error('服务消息已变化，请刷新后重试');
      let chat: TdObject, messageId = 0;
      if (event.service?.pinnedMessageId) {
        messageId = event.service.pinnedMessageId;
        if (messageId === message.id) throw new Error('原消息引用无效');
        this.active!.targetChatId = message.chatId; this.active!.targetMessageId = messageId;
        const original = await this.client.request('getMessage', { chat_id: message.chatId, message_id: messageId }); valid();
        if (original['@type'] !== 'message' || numberValue(original.id) !== messageId || numberValue(original.chat_id) !== message.chatId) throw new Error('无法读取原消息');
        chat = await this.client.request('getChat', { chat_id: message.chatId }); valid();
        if (numberValue(chat.id) !== message.chatId) throw new Error('原会话不匹配');
      } else if (event.service?.supergroupId) {
        chat = await this.client.request('createSupergroupChat', { supergroup_id: event.service.supergroupId, force: false }); valid();
        const type = asObject(chat.type);
        if (type['@type'] !== 'chatTypeSupergroup' || numberValue(type.supergroup_id) !== event.service.supergroupId) throw new Error('升级后的群引用不匹配');
      } else {
        chat = await this.client.request('createBasicGroupChat', { basic_group_id: event.service!.basicGroupId, force: false }); valid();
        const type = asObject(chat.type);
        if (type['@type'] !== 'chatTypeBasicGroup' || numberValue(type.basic_group_id) !== event.service!.basicGroupId) throw new Error('原群引用不匹配');
      }
      if (chat['@type'] !== 'chat' || !numberValue(chat.id)) throw new Error('会话引用无效');
      this.store.mergeChat(chat);
      return { chat: this.store.getChat(numberValue(chat.id))!, messageId };
    } catch (error) {
      // Do not echo TDLib error payloads into a history row or notification.
      throw new Error(this.stopped || epoch !== this.epoch ? '此跳转已失效，请重新打开' : '无法打开引用，消息可能已删除或当前无访问权限');
    } finally { if (epoch === this.epoch) this.active = undefined; }
  }
  private update(update: TdObject): void {
    const active = this.active; if (!active) return;
    const chatId = numberValue(update.chat_id), id = numberValue(update.message_id);
    const ids = [chatId === active.chatId ? active.eventId : 0, chatId === active.targetChatId ? active.targetMessageId : 0].filter(value => value > 0);
    if (update['@type'] === 'updateMessageContent' && ids.includes(id) || update['@type'] === 'updateDeleteMessages' && update.is_permanent === true && Array.isArray(update.message_ids) && update.message_ids.some(id => ids.includes(numberValue(id)))) this.cancel();
  }
}
