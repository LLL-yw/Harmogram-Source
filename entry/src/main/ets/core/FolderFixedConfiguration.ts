import {renameFolderSnapshot} from './FolderRename';
import {folderFixedEntries} from './FolderFixedChats';
import type {TdObject} from './Models';

export type FolderFixedTarget='pinned'|'included'|'excluded'|'removed';
export interface FolderFixedChange {chatId:number;from:FolderFixedTarget;to:FolderFixedTarget;}
const kinds:FolderFixedTarget[]=['pinned','included','excluded','removed'];
const listKinds=['pinned','included','excluded'];
function limitOf(value:number):void{if(!Number.isInteger(value)||value<0||value>1000)throw new Error('固定名单限制无法确认');}
function hasTypes(folder:TdObject):boolean{return ['include_contacts','include_non_contacts','include_bots','include_groups','include_channels'].some(key=>folder[key]===true);}
// A single, explicit relocation of an already configured target. No insertion,
// implicit unpin, bulk cleanup, membership inference, or transport side effect.
// Non-pinned lists are sets in TDLib (DialogFilter.cpp:678-698); canonicalize
// their order for comparison only. Secret chats require separate classification.
export function fixedFolderConfiguration(value:unknown,change:FolderFixedChange,chosenLimit:number):TdObject{
  limitOf(chosenLimit);const folder=renameFolderSnapshot(value),entries=folderFixedEntries(folder);
  if(folder.is_shareable)throw new Error('共享文件夹暂不能编辑固定名单');
  if(!change||typeof change!=='object'||Array.isArray(change)||Object.keys(change).length!==3||Object.keys(change).some(key=>!['chatId','from','to'].includes(key))||!Number.isSafeInteger(change.chatId)||change.chatId===0||!kinds.includes(change.from)||!kinds.includes(change.to)||change.from==='removed'||change.from===change.to)throw new Error('请明确选择不同的固定名单位置');
  const entry=entries.find(row=>row.chatId===change.chatId);if(!entry||entry.kind!==change.from)throw new Error('原名单位置已变化');
  const lists:Record<string,number[]>={};
  for(const kind of listKinds)lists[kind]=(folder[`${kind}_chat_ids`] as number[]).filter(id=>id!==change.chatId);
  if(change.to!=='removed')lists[change.to].push(change.chatId);
  if(lists.pinned.length+lists.included.length>chosenLimit||lists.excluded.length>chosenLimit)throw new Error('新固定名单超出可核对数量限制');
  if(!hasTypes(folder)&&!lists.pinned.length&&!lists.included.length)throw new Error('至少保留一种类型或一个固定包含会话');
  // TDLib silently drops exclusions without automatic types. Require an
  // explicit user change instead of reporting a lossy request as preserved.
  if(!hasTypes(folder)&&lists.excluded.length)throw new Error('未选择自动类型时不能保留固定排除，请先核对类型范围');
  if(['include_contacts','include_non_contacts','include_bots','include_groups','include_channels'].every(key=>folder[key]===true)&&folder.exclude_archived&&!folder.exclude_read&&!folder.exclude_muted)throw new Error('此组合与主聊天列表相同');
  return {...folder,pinned_chat_ids:lists.pinned,included_chat_ids:lists.included,excluded_chat_ids:lists.excluded};
}
export function sameFixedFolderConfiguration(left:unknown,right:unknown):boolean{
  const canonical=(value:unknown):TdObject=>{const folder=renameFolderSnapshot(value);folderFixedEntries(folder);return {...folder,included_chat_ids:(folder.included_chat_ids as number[]).slice().sort((a,b)=>a-b),excluded_chat_ids:(folder.excluded_chat_ids as number[]).slice().sort((a,b)=>a-b)};};
  try{return JSON.stringify(canonical(left))===JSON.stringify(canonical(right));}catch(_){return false;}
}

// Existing pinned targets only. Position is one-based and relative to the
// complete pin list, never a filtered visible subset.
export function fixedPinnedPositionConfiguration(value:unknown,chatId:number,position:number,chosenLimit:number):TdObject{
  const folder=renameFolderSnapshot(value),entries=folderFixedEntries(folder),entry=entries.find(row=>row.chatId===chatId),pins=folder.pinned_chat_ids as number[];
  if(!entry||entry.kind!=='pinned'||!Number.isInteger(position)||position<1||position>pins.length||position===entry.rank)throw new Error('请明确选择不同的完整置顶顺序');
  // Reuse every preservation and no-loss gate of the relocation builder.
  const included=fixedFolderConfiguration(folder,{chatId,from:'pinned',to:'included'},chosenLimit);
  const expected=fixedFolderConfiguration(included,{chatId,from:'included',to:'pinned'},chosenLimit),ordered=(expected.pinned_chat_ids as number[]).filter(id=>id!==chatId);
  ordered.splice(position-1,0,chatId);return {...expected,pinned_chat_ids:ordered};
}
