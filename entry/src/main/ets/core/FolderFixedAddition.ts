import {renameFolderSnapshot} from './FolderRename';
import {folderFixedEntries} from './FolderFixedChats';
import {folderTypeConfiguration} from './FolderTypeConfiguration';
import type {TdObject} from './Models';

export type FolderFixedAdditionKind='pinned'|'included'|'excluded';
// This pure builder grants no authority to select a chat. FolderFixedAdding
// separately binds loaded non-secret targets to owner, fresh metadata, complete
// source and typed limits. Existing-target editing remains a separate flow.
export function addFixedFolderConfiguration(value:unknown,chatId:number,kind:FolderFixedAdditionKind,chosenLimit:number):TdObject{
 const folder=renameFolderSnapshot(value),entries=folderFixedEntries(folder);
 if(typeof chatId!=='number'||!Number.isSafeInteger(chatId)||chatId===0||!['pinned','included','excluded'].includes(kind))throw new Error('请选择确切的现有会话和固定名单位置');
 if(entries.some(entry=>entry.chatId===chatId))throw new Error('会话已在固定名单，请使用单项调整');
 const field=`${kind}_chat_ids`,candidate:TdObject={...folder,[field]:(folder[field] as number[]).concat(chatId)};
 folderFixedEntries(candidate); // Bound the resulting complete set too.
 const types={contacts:folder.include_contacts===true,nonContacts:folder.include_non_contacts===true,bots:folder.include_bots===true,groups:folder.include_groups===true,channels:folder.include_channels===true};
 const checked=folderTypeConfiguration(candidate,types,chosenLimit);
 if(!Object.values(types).some(Boolean)&&(checked.excluded_chat_ids as number[]).length)throw new Error('未选择自动类型时不能保留固定排除，请先核对类型范围');
 return checked;
}
