import {asObject} from './Models';
import type {TdObject} from './Models';
import type {FolderOrderingProof} from './ChatFolders';
import {renameFolderSnapshot} from './FolderRename';
import {decodeFolderInviteLinks} from './FolderInviteLinks';
import type {InviteLink} from './FolderInviteLinks';
import {validInviteName} from './FolderInviteRenaming';
import {inviteOptionLimit} from './FolderInviteLimits';

export interface FirstInviteSource {
 owner:number;folderId:number;catalog:FolderOrderingProof;folder:TdObject;chats:TdObject[];
 suitable:TdObject;links:TdObject;maxLinks:TdObject;maxChosen:TdObject;
}
interface ChatIdentity {id:number;title:string;groupId:number;channel:boolean;}
interface FirstInviteProof {
 owner:number;folderId:number;catalog:FolderOrderingProof;folder:TdObject;chats:ChatIdentity[];
 suitable:number[];links:InviteLink[];maxLinks:number;maxChosen:number;
}
export interface FirstInvitePlan {owner:number;folderId:number;title:string;name:string;ids:number[];fingerprint:string;}
const positive=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>0;
const chatId=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value!==0;
const flags=['exclude_muted','exclude_read','exclude_archived','include_contacts','include_non_contacts','include_bots','include_groups','include_channels'];
const same=(left:unknown,right:unknown):boolean=>JSON.stringify(left)===JSON.stringify(right);
// Structural proof only. An operation actor must obtain fresh snapshots, bind
// its lifecycle/account, recheck before dispatch and journal unknown results.
// These functions never issue RPCs, change sharing flags or authorize a write.
export function fixedInviteFolder(value:unknown,shared:boolean):TdObject {
 const folder=renameFolderSnapshot(value);
 if(folder.is_shareable!==shared||(folder.excluded_chat_ids as number[]).length||flags.some(key=>folder[key]!==false))throw new Error('邀请只支持无排除或自动筛选的固定文件夹');
 return folder;
}
export function firstInviteFolder(value:unknown,shared:boolean=false):TdObject {
 const folder=fixedInviteFolder(value,shared),ids=(folder.pinned_chat_ids as number[]).concat(folder.included_chat_ids as number[]);
 if(!ids.length||ids.length>500||new Set(ids).size!==ids.length)throw new Error('首个邀请的固定名单范围无法确认');
 return folder;
}
function catalog(value:FolderOrderingProof):FolderOrderingProof {
 if(!value||!Number.isSafeInteger(value.revision)||value.revision<0||!Array.isArray(value.folders)||!value.folders.length||value.folders.length>100||!Number.isInteger(value.mainPosition)||value.mainPosition<0||value.mainPosition>value.folders.length||typeof value.tags!=='boolean')throw new Error('完整文件夹目录无法确认');
 const folders=value.folders.map(row=>{
  if(!row||!positive(row.id)||row.id>2147483647||typeof row.name!=='string'||!row.name.trim()||Array.from(row.name).length>64||/[\u0000-\u001f\u007f]/.test(row.name)||typeof row.icon!=='string'||row.icon.length>64||!Number.isInteger(row.color)||row.color< -1||row.color>6||typeof row.shared!=='boolean')throw new Error('文件夹目录条目无法确认');
  return {id:row.id,name:row.name,icon:row.icon,color:row.color,shared:row.shared};
 });
 if(new Set(folders.map(row=>row.id)).size!==folders.length)throw new Error('文件夹目录编号重复');
 return {revision:value.revision,folders,mainPosition:value.mainPosition,tags:value.tags};
}
function proof(source:FirstInviteSource,shared:boolean):FirstInviteProof {
 if(!source||!positive(source.owner)||!positive(source.folderId)||source.folderId>2147483647)throw new Error('原账号或文件夹编号无法确认');
 const folder=firstInviteFolder(source.folder,shared),directory=catalog(source.catalog),info=directory.folders.find(row=>row.id===source.folderId),title=asObject(asObject(folder.name).text).text;
 if(!info||info.shared!==shared||info.name!==title||info.color!==folder.color_id)throw new Error('文件夹不属于已核对的原目录');
 const ids=(folder.pinned_chat_ids as number[]).concat(folder.included_chat_ids as number[]);
 if(!Array.isArray(source.chats)||source.chats.length!==ids.length)throw new Error('固定名单来源不完整');
 const chats=source.chats.map((chat,index)=>{
  const type=asObject(chat?.type);
  if(chat?.['@type']!=='chat'||chat.id!==ids[index]||typeof chat.title!=='string'||!chat.title.trim()||chat.title.length>512||/[\u0000-\u001f\u007f]/.test(chat.title)||chat.has_protected_content!==false||type['@type']!=='chatTypeSupergroup'||!positive(type.supergroup_id)||typeof type.is_channel!=='boolean')throw new Error('首个邀请只支持已核对的未保护超级群或频道，普通群升级暂不支持');
  return {id:ids[index],title:chat.title,groupId:type.supergroup_id,channel:type.is_channel};
 });
 const suitable=source.suitable?.chat_ids;
 if(source.suitable?.['@type']!=='chats'||!Array.isArray(suitable)||source.suitable.total_count!==suitable.length||suitable.length>500||suitable.some(id=>!chatId(id)||!ids.includes(id))||new Set(suitable).size!==suitable.length)throw new Error('可用于邀请的确切名单无法确认');
 const links=decodeFolderInviteLinks(source.links),maxLinks=inviteOptionLimit(source.maxLinks,100),maxChosen=inviteOptionLimit(source.maxChosen,1000);
 if(maxLinks<1||maxChosen<1||ids.length>maxChosen||!shared&&links.length!==0)throw new Error('原链接或当前数量限制不允许首次创建');
 return {owner:source.owner,folderId:source.folderId,catalog:directory,folder,chats,suitable:suitable.slice() as number[],links,maxLinks,maxChosen};
}
export function planFirstInvite(source:FirstInviteSource,ids:number[],name:string):FirstInvitePlan {
 const current=proof(source,false);
 if(!validInviteName(name)||!Array.isArray(ids)||!ids.length||ids.length>current.maxChosen||ids.some(id=>!chatId(id)||!current.suitable.includes(id))||new Set(ids).size!==ids.length||!same(ids,current.suitable.filter(id=>ids.includes(id))))throw new Error('请核对首个邀请的名称、适用目标和顺序');
 const title=String(asObject(asObject(current.folder.name).text).text);
 return {owner:current.owner,folderId:current.folderId,title,name,ids:ids.slice(),fingerprint:JSON.stringify({source:current,ids:ids.slice(),name,title})};
}
export interface FirstInviteCandidate {chatId:number;title:string;channel:boolean;}
export interface FirstInviteDescription {title:string;limit:number;chosenLimit:number;rows:FirstInviteCandidate[];}
export function describeFirstInvite(source:FirstInviteSource):FirstInviteDescription {
 const value=proof(source,false);
 return {title:String(asObject(asObject(value.folder.name).text).text),limit:value.maxLinks,chosenLimit:value.maxChosen,rows:value.suitable.map(id=>{const chat=value.chats.find(row=>row.id===id)!;return {chatId:id,title:chat.title,channel:chat.channel};})};
}
function original(plan:FirstInvitePlan):FirstInviteProof {
 if(!plan||typeof plan.fingerprint!=='string'||plan.fingerprint.length>1024*1024)throw new Error('首个邀请来源凭据无效');
 const envelope=JSON.parse(plan.fingerprint) as {source:FirstInviteProof;ids:number[];name:string;title:string},value=envelope.source;
 // A fingerprint is an internal immutable comparison witness, not a signature
 // or a substitute for the actor's token and fresh source reads.
 if(!value||value.owner!==plan.owner||value.folderId!==plan.folderId||!Array.isArray(value.suitable)||!Array.isArray(plan.ids)||!plan.ids.length||!validInviteName(plan.name)||!same(plan.ids,envelope.ids)||plan.name!==envelope.name||plan.title!==envelope.title)throw new Error('首个邀请来源凭据已变化');
 return value;
}
export function recheckFirstInvite(plan:FirstInvitePlan,source:FirstInviteSource):void {
 original(plan);const actual=planFirstInvite(source,plan.ids,plan.name);
 if(actual.fingerprint!==plan.fingerprint||actual.owner!==plan.owner||actual.folderId!==plan.folderId||actual.title!==plan.title)throw new Error('原账号、完整文件夹或邀请权限已变化');
}
export function proveFirstInvite(plan:FirstInvitePlan,source:FirstInviteSource,receipt:TdObject):InviteLink {
 const before=original(plan),after=proof(source,true),created=decodeFolderInviteLinks({'@type':'chatFolderInviteLinks',invite_links:[receipt]})[0];
 if(created.name!==plan.name||!same(created.ids,plan.ids)||!same(after.links,[created]))throw new Error('首个邀请回执或完整链接回读无法确认');
 const expected={...before,folder:{...before.folder,is_shareable:true},catalog:{...before.catalog,revision:before.catalog.revision+1,folders:before.catalog.folders.map(row=>row.id===plan.folderId?{...row,shared:true}:row)},links:[created]};
 if(!same(after,expected))throw new Error('首次共享转换超出独立确认的范围');
 return {url:created.url,name:created.name,ids:created.ids.slice()};
}
