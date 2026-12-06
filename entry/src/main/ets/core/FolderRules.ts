import { asObject } from './Models';
export interface FolderRules { pinned: number; included: number; excluded: number; includeKinds: string[]; excludeKinds: string[]; }
const includeFlags = ['include_contacts','include_non_contacts','include_bots','include_groups','include_channels'];
const excludeFlags = ['exclude_muted','exclude_read','exclude_archived'];
const includeLabels = ['联系人','非联系人','机器人','群组','频道'];
const excludeLabels = ['静音会话','已读会话','归档会话'];
function count(value: unknown): number {
  if (!Array.isArray(value) || value.length > 1000 || value.some(id => typeof id !== 'number' || !Number.isSafeInteger(id) || id === 0) || new Set(value).size !== value.length) return -1;
  return value.length;
}
// Descriptive metadata only. These flags never decide actual membership or permissions.
export function decodeFolderRules(value: unknown): FolderRules | undefined {
  const raw = asObject(value), pinned = count(raw.pinned_chat_ids), included = count(raw.included_chat_ids), excluded = count(raw.excluded_chat_ids);
  if (raw['@type'] !== 'chatFolder' || pinned < 0 || included < 0 || excluded < 0 || includeFlags.concat(excludeFlags).some(flag => typeof raw[flag] !== 'boolean')) return undefined;
  return { pinned, included, excluded, includeKinds: includeLabels.filter((_label,index) => raw[includeFlags[index]] === true), excludeKinds: excludeLabels.filter((_label,index) => raw[excludeFlags[index]] === true) };
}
