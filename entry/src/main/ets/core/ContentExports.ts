import { asObject, decodeMessage, numberValue } from './Models';
import type { TdObject } from './Models';
import { TdClient } from './TdClient';

// Recheck immediately before exporting outside the app. Cached file availability is not permission.
export class ContentExports {
  private client: TdClient;
  private stopped: boolean = false;
  private epoch: number = 0;
  constructor(client: TdClient) { this.client = client; }
  async requireSave(chatId: number, messageId: number, fileId: number): Promise<void> {
    if (this.stopped) throw new Error('连接已关闭，无法检查保存权限');
    if (!Number.isSafeInteger(chatId) || !chatId || !Number.isSafeInteger(messageId) || messageId <= 0 || !Number.isSafeInteger(fileId) || fileId <= 0) throw new Error('缺少原消息信息，无法确认保存权限');
    const epoch = this.epoch;
    const [raw, properties, chat] = await Promise.all([
      this.client.request('getMessage', { chat_id: chatId, message_id: messageId }),
      this.client.request('getMessageProperties', { chat_id: chatId, message_id: messageId }),
      this.client.request('getChat', { chat_id: chatId })
    ]);
    if (this.stopped || epoch !== this.epoch) throw new Error('连接已关闭，无法确认保存权限');
    if (raw['@type'] !== 'message' || numberValue(raw.chat_id) !== chatId || numberValue(raw.id) !== messageId || properties['@type'] !== 'messageProperties' || chat['@type'] !== 'chat' || numberValue(chat.id) !== chatId) throw new Error('原消息已变化，请重新打开后检查保存权限');
    if (asObject(chat.type)['@type'] === 'chatTypeSecret' || chat.has_protected_content === true || properties.has_protected_content_by_current_user === true || properties.has_protected_content_by_other_user === true) throw new Error('此内容受保护，无法保存到应用外');
    if (chat.has_protected_content !== false || raw.can_be_saved !== true || properties.can_be_saved !== true) throw new Error('此消息不允许保存，或保存权限暂不可确认');
    const message = decodeMessage(raw), media = message.media;
    if (message.state !== 'sent' || !media || media.file.id !== fileId || raw.self_destruct_type || asObject(raw.ephemeral_content)['@type']) throw new Error('原媒体或有效期已变化，请重新打开后检查');
  }
  stop(): void { this.stopped = true; this.epoch++; }
}
