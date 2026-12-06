import { numberValue } from './Models';
import type { TdObject } from './Models';
export interface MessageReadDate { kind: 'read' | 'unread' | 'old' | 'peer-private' | 'self-private'; timestamp: number; }
export function decodeReadDate(value: TdObject, sentAt: number): MessageReadDate {
  switch (value['@type']) {
    case 'messageReadDateRead': {
      const timestamp = numberValue(value.read_date);
      if (!Number.isSafeInteger(timestamp) || timestamp <= 0 || timestamp > 2147483647 || timestamp < sentAt) throw new Error('已读时间无效，请刷新后重试');
      return { kind: 'read', timestamp };
    }
    case 'messageReadDateUnread': return { kind: 'unread', timestamp: 0 };
    case 'messageReadDateTooOld': return { kind: 'old', timestamp: 0 };
    case 'messageReadDateUserPrivacyRestricted': return { kind: 'peer-private', timestamp: 0 };
    case 'messageReadDateMyPrivacyRestricted': return { kind: 'self-private', timestamp: 0 };
    default: throw new Error('已读时间结果未知，请刷新后重试');
  }
}
export function readDateLabel(value: MessageReadDate): string {
  if (value.kind === 'unread') return '对方尚未读取';
  if (value.kind === 'old') return '消息时间过久，无法查询已读时间';
  if (value.kind === 'peer-private') return '对方的隐私设置限制了已读时间';
  if (value.kind === 'self-private') return '你的隐私设置限制了已读时间';
  const date = new Date(value.timestamp * 1000), pad = (n: number): string => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())} · 本地时间`;
}
