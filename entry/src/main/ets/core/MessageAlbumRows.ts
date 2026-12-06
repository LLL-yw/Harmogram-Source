import { messageRenderFingerprint } from './Models';
import type { MessageSummary } from './Models';
import { nonzeroInt64 } from './Int64';

export interface MessageRow extends MessageSummary { rowKey: string; albumMembers: MessageSummary[]; }
function albumSource(message: MessageSummary): string {
  const album = nonzeroInt64(message.mediaAlbumId), media = message.media;
  if (!album || message.persistentMediaBlocked || !media || !['user', 'chat'].includes(message.senderKind || '') || !Number.isSafeInteger(message.senderId) || !message.senderId ||
    !((message.contentType === 'messagePhoto' && media.kind === 'photo') || (message.contentType === 'messageVideo' && media.kind === 'video'))) return '';
  return `${message.chatId}:${album}:${message.senderKind}:${message.senderId}:${message.outgoing}`;
}
// Only contiguous, compatible members are combined. Keep each original message for actions, provenance and receipts.
export function messageAlbumRows(messages: MessageSummary[], focusedId: number = 0): MessageRow[] {
  const rows: MessageRow[] = [], occurrences = new Map<string, number>(); let previousSource = '';
  const focused = messages.find(message => message.id === focusedId), expanded = focused ? albumSource(focused) : '';
  for (const message of messages) {
    const original = albumSource(message), source = expanded && original === expanded ? '' : original, previous = rows[rows.length - 1];
    if (source && source === previousSource && previous && previous.albumMembers.length < 10 &&
      message.date >= previous.date && message.date - previous.date <= 300) previous.albumMembers.push(message);
    else {
      const occurrence = (occurrences.get(source) || 0) + 1; if (source) occurrences.set(source, occurrence);
      rows.push({ ...message, rowKey: source ? `album:${source}:${occurrence}` : `message:${message.chatId}:${message.id}`, albumMembers: [message] });
    }
    previousSource = source;
  }
  return rows;
}
export function albumRowFingerprint(row: MessageRow): string { return JSON.stringify([row.rowKey, row.albumMembers.map(messageRenderFingerprint)]); }
export function albumRowIndex(rows: MessageRow[], messageId: number): number { return rows.findIndex(row => row.albumMembers.some(message => message.id === messageId)); }
export function albumTileRows(row: MessageRow): MessageSummary[][] {
  const result: MessageSummary[][] = [];
  for (let index = 0; index < row.albumMembers.length; index += 2) result.push(row.albumMembers.slice(index, index + 2));
  return result;
}
export function albumVisibleIds(rows: MessageRow[]): number[] { return rows.filter(row => row.albumMembers.length === 1).map(row => row.id); }
