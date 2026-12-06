import type { TdObject } from './Models';

export interface SearchSender { kind: string; id: number; }
export interface SearchOptions { kind: string; chatType: string; minDate: number; maxDate: number; sender?: SearchSender; forumTopicId?: number; }
export function emptySearchOptions(): SearchOptions { return { kind: 'all', chatType: 'all', minDate: 0, maxDate: 0 }; }
export function searchFilter(kind: string): TdObject | null {
  switch (kind) {
    case 'all': return null;
    case 'photo': return { '@type': 'searchMessagesFilterPhoto' };
    case 'video': return { '@type': 'searchMessagesFilterVideo' };
    case 'animation': return { '@type': 'searchMessagesFilterAnimation' };
    case 'audio': return { '@type': 'searchMessagesFilterAudio' };
    case 'voice': return { '@type': 'searchMessagesFilterVoiceNote' };
    case 'document': return { '@type': 'searchMessagesFilterDocument' };
    case 'url': return { '@type': 'searchMessagesFilterUrl' };
    case 'pinned': return { '@type': 'searchMessagesFilterPinned' };
    default: throw new Error('不支持的消息类型');
  }
}
export function searchChatFilter(kind: string): TdObject | null {
  switch (kind) {
    case 'all': return null;
    case 'private': return { '@type': 'searchMessagesChatTypeFilterPrivate' };
    case 'group': return { '@type': 'searchMessagesChatTypeFilterGroup' };
    case 'channel': return { '@type': 'searchMessagesChatTypeFilterChannel' };
    default: throw new Error('不支持的聊天类型');
  }
}
export function validateSearchOptions(value: SearchOptions, chatId: number): SearchOptions {
  searchFilter(value.kind); searchChatFilter(value.chatType);
  if (!chatId && value.kind === 'pinned') throw new Error('置顶列表只支持当前聊天');
  if (![value.minDate, value.maxDate].every(date => Number.isSafeInteger(date) && date >= 0 && date <= 2147483647) ||
      (value.minDate && value.maxDate && value.minDate > value.maxDate)) throw new Error('请填写有效的起止日期');
  if (chatId && (value.minDate || value.maxDate || value.chatType !== 'all')) throw new Error('日期和聊天类型筛选仅用于全部聊天');
  const result: SearchOptions = { kind: value.kind, chatType: value.chatType, minDate: value.minDate, maxDate: value.maxDate };
  if (value.sender !== undefined) { searchSender(value.sender); if (!chatId) throw new Error('发送者筛选只支持当前聊天'); result.sender = { kind: value.sender.kind, id: value.sender.id }; }
  if (value.forumTopicId !== undefined) { searchForumTopic(value.forumTopicId); if (!chatId) throw new Error('话题筛选只支持当前聊天'); result.forumTopicId = value.forumTopicId; }
  return result;
}
export function searchForumTopic(value?: number): TdObject | null {
  if (value === undefined) return null;
  if (!Number.isInteger(value) || value <= 0 || value > 2147483647) throw new Error('请选择有效论坛话题');
  return { '@type': 'messageTopicForum', forum_topic_id: value };
}
export function searchSender(value?: SearchSender): TdObject | null {
  if (value === undefined) return null;
  if (!value || !Number.isSafeInteger(value.id) || value.id === 0 || !['user', 'chat'].includes(value.kind) || (value.kind === 'user' && value.id < 0)) throw new Error('请选择有效的消息发送者');
  return value.kind === 'user' ? { '@type': 'messageSenderUser', user_id: value.id } : { '@type': 'messageSenderChat', chat_id: value.id };
}
// Calendar dates use the device's local timezone; the end date includes its whole day.
export function searchDate(input: string, end: boolean = false): number {
  const value = input.trim(); if (!value) return 0;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('日期格式应为 YYYY-MM-DD');
  const year = Number(value.slice(0, 4)), month = Number(value.slice(5, 7)), day = Number(value.slice(8, 10));
  const date = new Date(year, month - 1, day, end ? 23 : 0, end ? 59 : 0, end ? 59 : 0);
  const seconds = Math.floor(date.getTime() / 1000);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day || seconds <= 0 || seconds > 2147483647) {
    throw new Error('日期超出支持范围或不存在');
  }
  return seconds;
}
