import { asObject, numberValue } from './Models';
export interface BlockSender { kind: string; id: number; }
export function blockListKind(value: unknown): string {
  if (value === null) return 'none';
  const type = asObject(value)['@type']; return type === 'blockListMain' ? 'main' : type === 'blockListStories' ? 'stories' : 'unknown';
}
export function blockListObject(kind: string): unknown {
  return kind === 'main' ? { '@type': 'blockListMain' } : kind === 'stories' ? { '@type': 'blockListStories' } : kind === 'none' ? null : undefined;
}
export function decodeBlockSender(value: unknown): BlockSender | undefined {
  const item = asObject(value), userId = numberValue(item.user_id), chatId = numberValue(item.chat_id);
  return item['@type'] === 'messageSenderUser' && userId > 0 ? { kind: 'user', id: userId } :
    item['@type'] === 'messageSenderChat' && chatId !== 0 ? { kind: 'chat', id: chatId } : undefined;
}
