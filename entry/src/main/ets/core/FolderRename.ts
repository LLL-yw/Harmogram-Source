import { asObject } from './Models';
import type { TdObject } from './Models';
import { nonzeroInt64 } from './Int64';
import { decodeFolderInfo } from './ChatFolders';
import { decodeFolderRules } from './FolderRules';
import type { FolderRules } from './FolderRules';
import { TdClient } from './TdClient';
export interface FolderRenameSnapshot { scope: number; active: boolean; folderId: number; original: string; name: string; reviewed: string; rules?: FolderRules; loading: boolean; busy: boolean; status: string; error: string; }
export function emptyFolderRename(scope: number = 0): FolderRenameSnapshot { return { scope, active:false, folderId:0, original:'', name:'', reviewed:'', loading:false, busy:false, status:'idle', error:'' }; }
const flags = ['exclude_muted','exclude_read','exclude_archived','include_contacts','include_non_contacts','include_bots','include_groups','include_channels'];
const fields = ['@type','@extra','name','icon','color_id','is_shareable','pinned_chat_ids','included_chat_ids','excluded_chat_ids'].concat(flags);
const only = (value: TdObject, keys: string[]): boolean => Object.keys(value).every(key => keys.includes(key));
export function validFolderRename(value: string): boolean { return typeof value === 'string' && value.trim().length > 0 && Array.from(value).length <= 12 && !/[\u0000-\u001f\u007f]/.test(value); }
function ids(value: unknown): number[] {
  if (!Array.isArray(value) || value.length > 1000 || value.some(id => typeof id !== 'number' || !Number.isSafeInteger(id) || id === 0) || new Set(value).size !== value.length) throw new Error('文件夹名单无法确认');
  return value.slice() as number[];
}
// Normalize every pinned-schema field. Unknown fields block editing instead of being silently lost.
export function renameFolderSnapshot(value: unknown): TdObject {
  const raw = asObject(value), name = asObject(raw.name), text = asObject(name.text), icon = asObject(raw.icon);
  if (!only(name,['@type','text','animate_custom_emoji']) || !only(text,['@type','text','entities']) || raw.icon != null && !only(icon,['@type','name'])) throw new Error('文件夹名称或图标包含未知字段');
  if (raw['@type'] !== 'chatFolder' || Object.keys(raw).some(key => !fields.includes(key)) || name['@type'] !== 'chatFolderName' || typeof name.animate_custom_emoji !== 'boolean' || text['@type'] !== 'formattedText' || typeof text.text !== 'string' || !validFolderRename(text.text) || !Array.isArray(text.entities) || text.entities.length > 12 || typeof raw.is_shareable !== 'boolean' || typeof raw.color_id !== 'number' || !Number.isInteger(raw.color_id) || raw.color_id < -1 || raw.color_id > 6 || flags.some(flag => typeof raw[flag] !== 'boolean') || raw.icon != null && (icon['@type'] !== 'chatFolderIcon' || typeof icon.name !== 'string' || !icon.name || icon.name.length > 64)) throw new Error('文件夹完整配置无法确认');
  const entities: TdObject[] = [];
  for (const value of text.entities) {
    const entity = asObject(value), type = asObject(entity.type), emoji = nonzeroInt64(type.custom_emoji_id);
    if (!only(entity,['@type','offset','length','type']) || !only(type,['@type','custom_emoji_id'])) throw new Error('原名称包含未知格式字段');
    if (entity['@type'] !== 'textEntity' || typeof entity.offset !== 'number' || !Number.isInteger(entity.offset) || entity.offset < 0 || typeof entity.length !== 'number' || !Number.isInteger(entity.length) || entity.length <= 0 || entity.offset + entity.length > text.text.length || type['@type'] !== 'textEntityTypeCustomEmoji' || !emoji || emoji.startsWith('-')) throw new Error('原名称格式无法确认');
    entities.push({ '@type':'textEntity', offset:entity.offset, length:entity.length, type:{ '@type':'textEntityTypeCustomEmoji', custom_emoji_id:emoji } });
  }
  return { '@type':'chatFolder', name:{ '@type':'chatFolderName', text:{ '@type':'formattedText', text:text.text, entities }, animate_custom_emoji:name.animate_custom_emoji }, icon:raw.icon == null ? null : { '@type':'chatFolderIcon',name:icon.name }, color_id:raw.color_id, is_shareable:raw.is_shareable, pinned_chat_ids:ids(raw.pinned_chat_ids), included_chat_ids:ids(raw.included_chat_ids), excluded_chat_ids:ids(raw.excluded_chat_ids), exclude_muted:raw.exclude_muted, exclude_read:raw.exclude_read, exclude_archived:raw.exclude_archived, include_contacts:raw.include_contacts, include_non_contacts:raw.include_non_contacts, include_bots:raw.include_bots, include_groups:raw.include_groups, include_channels:raw.include_channels };
}
function title(folder: TdObject): string { return String(asObject(asObject(folder.name).text).text); }
function renamed(folder: TdObject, name: string): TdObject { return { ...folder, name:{ '@type':'chatFolderName', text:{ '@type':'formattedText', text:name, entities:[] }, animate_custom_emoji:asObject(folder.name).animate_custom_emoji } }; }
export class FolderRename {
  private state: FolderRenameSnapshot = emptyFolderRename();
  private folder?: TdObject;
  private owner: number = 0;
  private mode: boolean;
  private revision: number = 0;
  private reviewedAt: number = 0;
  private mutating: boolean = false;
  private stopped: boolean = false;
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  private client: TdClient;
  private allowed: () => boolean;
  private now: () => number;
  constructor(client: TdClient, allowed: () => boolean, now: () => number = Date.now) {
    this.client=client;this.allowed=allowed;this.now=now;this.mode=client.synthetic;
    this.unsubscribe=client.subscribe(update=>{
      if(update['@type']==='updateAuthorizationState' && asObject(update.authorization_state)['@type']!=='authorizationStateReady'){this.owner=0;this.suspend();return;}
      if(update['@type']==='updateChatFolders' && this.state.active){++this.revision;if(!this.state.busy){this.state.reviewed='';this.state.status='stale';this.state.error='文件夹目录已变化，请返回目录重新读取';this.changed();}}
    });
  }
  subscribe(listener:()=>void):()=>void{this.listeners.add(listener);return()=>this.listeners.delete(listener);}
  snapshot():FolderRenameSnapshot{return{...this.state,rules:this.state.rules?{...this.state.rules,includeKinds:this.state.rules.includeKinds.slice(),excludeKinds:this.state.rules.excludeKinds.slice()}:undefined};}
  private changed():void{if(!this.stopped)this.listeners.forEach(fn=>fn());}
  private owns(scope:number):boolean{return !this.stopped && this.state.active && this.state.scope===scope;}
  private guard(scope:number):void{if(!this.owns(scope)||!this.allowed()||this.mode!==this.client.synthetic)throw new Error('页面或授权状态已变化');}
  private async account(scope:number):Promise<void>{this.guard(scope);const user=await this.client.request('getMe');this.guard(scope);if(user['@type']!=='user'||typeof user.id!=='number'||!Number.isSafeInteger(user.id)||user.id<=0||this.owner&&this.owner!==user.id){this.owner=0;this.close(scope);throw new Error('账号无法确认');}this.owner=user.id;}
  private async fresh(scope:number):Promise<TdObject>{await this.account(scope);this.guard(scope);const folder=renameFolderSnapshot(await this.client.request('getChatFolder',{chat_folder_id:this.state.folderId}));this.guard(scope);await this.account(scope);return folder;}
  async open(folderId:number,expectedName:string):Promise<void>{
    if(this.stopped||this.mutating||!this.allowed()||typeof folderId!=='number'||!Number.isInteger(folderId)||folderId<=0||folderId>2147483647||!validFolderRename(expectedName))throw new Error('当前无法重命名此文件夹');
    const scope=this.state.scope+1;this.folder=undefined;this.state={...emptyFolderRename(scope),active:true,folderId,loading:true};this.changed();const revision=this.revision;
    try{const folder=await this.fresh(scope);this.guard(scope);if(title(folder)!==expectedName||revision!==this.revision)throw new Error('文件夹名称已变化');this.folder=folder;this.state.original=title(folder);this.state.rules=decodeFolderRules(folder);this.state.status='editing';}
    catch(_){if(this.owns(scope)){this.folder=undefined;this.state.error='文件夹、账号或完整规则无法确认，请返回目录重新读取';this.state.status='stale';}}
    finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
  }
  setName(scope:number,name:string):void{if(!this.owns(scope)||this.state.loading||this.state.busy||!['editing','review'].includes(this.state.status)||typeof name!=='string'||name.length>48||this.state.name===name)return;this.state.name=name;this.state.reviewed='';this.state.status='editing';this.state.error='';this.changed();}
  async review(scope:number):Promise<void>{
    this.guard(scope);if(!this.folder||this.state.loading||this.state.busy||this.state.status!=='editing'||!validFolderRename(this.state.name)||this.state.name===this.state.original)throw new Error('请输入不同的1至12字名称');
    const name=this.state.name,identity=JSON.stringify(this.folder),revision=this.revision;this.state.loading=true;this.state.error='';this.changed();
    try{const folder=await this.fresh(scope);this.guard(scope);if(JSON.stringify(folder)!==identity||revision!==this.revision)throw new Error('文件夹配置已变化');this.state.reviewed=name;this.state.status='review';this.reviewedAt=this.now();}
    catch(_){if(this.owns(scope)){this.state.status='stale';this.state.reviewed='';this.state.error='文件夹规则或账号已变化，请返回目录重新读取';}}
    finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
  }
  async confirm(scope:number):Promise<void>{
    this.guard(scope);if(!this.folder||!this.state.reviewed||this.state.reviewed!==this.state.name||this.state.status!=='review'||this.state.loading||this.state.busy||this.mutating)throw new Error('请重新核对名称');
    const expected=renamed(this.folder,this.state.reviewed),identity=JSON.stringify(this.folder),revision=this.revision,folderId=this.state.folderId;let dispatched=false;this.mutating=true;this.state.busy=true;this.state.error='';this.changed();
    try{const folder=await this.fresh(scope);this.guard(scope);if(JSON.stringify(folder)!==identity||revision!==this.revision||this.now()<this.reviewedAt||this.now()-this.reviewedAt>60000)throw new Error('配置或确认时间已变化');dispatched=true;
      const result=decodeFolderInfo(await this.client.request('editChatFolder',{chat_folder_id:folderId,folder:expected}));this.guard(scope);if(!result||result.id!==folderId||result.name!==this.state.reviewed)throw new Error('名称回执无法确认');
      const readRevision=this.revision,actual=await this.fresh(scope);this.guard(scope);if(readRevision!==this.revision||JSON.stringify(actual)!==JSON.stringify(expected))throw new Error('名称与完整规则无法回读');this.folder=actual;this.state.status='accepted';this.state.error='';
    }catch(_){if(this.owns(scope)){this.state.status=dispatched?'unconfirmed':'stale';this.state.error=dispatched?'改名请求可能已提交，完整配置未确认。请返回目录刷新，不会自动重试。':'文件夹规则、账号或确认时间已变化，请返回目录重新核对';}}
    finally{this.mutating=false;if(this.owns(scope)){this.state.busy=false;this.changed();}}
  }
  close(scope:number):void{if(scope===this.state.scope){this.state=emptyFolderRename(scope+1);this.folder=undefined;this.reviewedAt=0;this.changed();}}
  suspend():void{this.close(this.state.scope);}
  stop():void{if(!this.stopped){this.suspend();this.owner=0;this.stopped=true;this.unsubscribe();this.listeners.clear();}}
}
