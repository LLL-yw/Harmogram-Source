import type { ChatSummary, MessageSummary } from './Models';

export function readReceipt(message: MessageSummary, chat?: ChatSummary, meId: number = 0): string {
  if (!message.outgoing) return '';
  if (message.state === 'pending') return '◷ 发送中';
  if (message.state === 'failed') return '⚠ 发送失败';
  if (chat?.kind === 'channel') return '✓ 已发布';
  if (meId > 0 && chat?.kind === 'private' && chat.peerId === meId) return '✓ 已保存';
  if (message.id > 0 && (chat?.lastReadOutboxId || 0) >= message.id) {
    return chat?.kind === 'group' || chat?.kind === 'supergroup' ? '✓✓ 有人已读' : '✓✓ 已读';
  }
  return '✓ 已发送';
}
