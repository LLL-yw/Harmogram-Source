import { renameFolderSnapshot } from './FolderRename';
import type { TdObject } from './Models';

export interface FolderTypeSelection {
  contacts:boolean;
  nonContacts:boolean;
  bots:boolean;
  groups:boolean;
  channels:boolean;
}
const selectionKeys=['contacts','nonContacts','bots','groups','channels'];

// Preparation for a separate type editor. No RPC or actor is connected yet.
export function folderTypeConfiguration(value:unknown,selection:FolderTypeSelection,chosenLimit:number):TdObject {
  const folder=renameFolderSnapshot(value);
  if(!selection||typeof selection!=='object'||Array.isArray(selection)||Object.keys(selection).length!==selectionKeys.length||Object.keys(selection).some(key=>!selectionKeys.includes(key))||selectionKeys.some(key=>typeof (selection as unknown as TdObject)[key]!=='boolean'))throw new Error('类型范围无法确认');
  if(!Number.isInteger(chosenLimit)||chosenLimit<0||chosenLimit>1000)throw new Error('固定名单限制无法确认');
  if(folder.is_shareable)throw new Error('共享文件夹暂不能编辑类型范围');
  const pinned=folder.pinned_chat_ids as number[],included=folder.included_chat_ids as number[],excluded=folder.excluded_chat_ids as number[];
  // Conservative until a separate fresh secret-chat classification is implemented.
  if(pinned.length+included.length>chosenLimit||excluded.length>chosenLimit)throw new Error('现有固定名单超出首版可核对范围');
  const result:TdObject={...folder,include_contacts:selection.contacts,include_non_contacts:selection.nonContacts,include_bots:selection.bots,include_groups:selection.groups,include_channels:selection.channels};
  if(!selection.contacts&&!selection.nonContacts&&!selection.bots&&!selection.groups&&!selection.channels&&!pinned.length&&!included.length)throw new Error('至少保留一种类型或一个固定包含会话');
  if(selection.contacts&&selection.nonContacts&&selection.bots&&selection.groups&&selection.channels&&folder.exclude_archived&&!folder.exclude_read&&!folder.exclude_muted)throw new Error('此组合与主聊天列表相同');
  return result;
}
