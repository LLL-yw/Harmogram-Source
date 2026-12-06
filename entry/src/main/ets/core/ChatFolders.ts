import { asObject } from './Models';
import type { TdObject } from './Models';
import { nonzeroInt64 } from './Int64';
import { TdClient, TdError } from './TdClient';
import { ChatStore } from './ChatStore';
import { decodeFolderRules } from './FolderRules';
import type { FolderRules } from './FolderRules';
export interface FolderInfo { id: number; name: string; icon: string; color: number; shared: boolean; }
export interface FolderCatalogProof { revision: number; ids: number[]; }
export interface FolderOrderingProof { revision:number; folders:FolderInfo[]; mainPosition:number; tags:boolean; }
export interface FolderChatRow { chatId: number; title: string; kind: string; unread: number; markedUnread: boolean; pinned: boolean; order: string; }
export interface FoldersSnapshot { scope: number; active: boolean; received: boolean; folders: FolderInfo[]; folderId: number; folderName: string; rows: FolderChatRow[]; rules?: FolderRules; loading: boolean; opening: boolean; exhausted: boolean; limited: boolean; error: string; }
export function emptyFolders(scope: number = 0): FoldersSnapshot { return { scope, active: false, received: false, folders: [], folderId: 0, folderName: '', rows: [], loading: false, opening: false, exhausted: false, limited: false, error: '' }; }
const id = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value !== 0;
function folderName(value: unknown): string {
  const name = asObject(value), formatted = asObject(name.text), text = formatted.text;
  return name['@type'] === 'chatFolderName' && formatted['@type'] === 'formattedText' && typeof text === 'string' && text.trim() && Array.from(text).length <= 64 && !/[\u0000-\u001f\u007f]/.test(text) ? text : '';
}
export function decodeFolderInfo(value: unknown): FolderInfo | undefined {
  const raw = asObject(value), name = folderName(raw.name), icon = asObject(raw.icon).name;
  if (raw['@type'] !== 'chatFolderInfo' || !Number.isInteger(raw.id) || Number(raw.id) <= 0 || Number(raw.id) > 2147483647 || !name || typeof raw.is_shareable !== 'boolean') return undefined;
  return { id: Number(raw.id), name, icon: typeof icon === 'string' && icon.length <= 64 ? icon : '', color: Number.isInteger(raw.color_id) && Number(raw.color_id) >= 0 && Number(raw.color_id) <= 6 ? Number(raw.color_id) : -1, shared: raw.is_shareable };
}
interface ProvenChat { raw: TdObject; revision: number; order: string; pinned: boolean; }
export class ChatFolders {
  private state: FoldersSnapshot = emptyFolders();
  private catalog: FolderInfo[] = [];
  private received: boolean = false;
  private catalogError: string = '';
  private catalogSignature: string = '';
  private catalogRevision: number = 0;
  private mainPosition:number = 0;
  private tags:boolean = false;
  private positionRevision: number = 0;
  private owner: number = 0;
  private limit: number = 0;
  private readingIds = new Set<number>();
  private stopped: boolean = false;
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  private client: TdClient;
  private store: ChatStore;
  private allowed: () => boolean;
  constructor(client: TdClient, store: ChatStore, allowed: () => boolean) {
    this.client = client; this.store = store; this.allowed = allowed;
    this.unsubscribe = client.subscribe(update => {
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') { this.clearCatalog(); this.close(this.state.scope); return; }
      if (update['@type'] === 'updateChatFolders') { this.catalogUpdate(update); return; }
      if (!this.state.active || !this.state.folderId) return;
      const position = asObject(update.position), list = asObject(position.list);
      const affectsPosition = update['@type'] === 'updateChatPosition' && list['@type'] === 'chatListFolder' && list.chat_folder_id === this.state.folderId;
      const known = this.readingIds.has(Number(update.chat_id)) || this.state.rows.some(row => row.chatId === update.chat_id);
      const affectsLast = update['@type'] === 'updateChatLastMessage' && (known || Array.isArray(update.positions) && update.positions.some(value => asObject(asObject(value).list)['@type'] === 'chatListFolder' && asObject(asObject(value).list).chat_folder_id === this.state.folderId));
      const newChat = asObject(update.chat);
      const affectsRow = ['updateChatTitle', 'updateChatHasProtectedContent', 'updateChatReadInbox', 'updateChatIsMarkedAsUnread'].includes(update['@type']) && known || update['@type'] === 'updateNewChat' && (this.readingIds.has(Number(newChat.id)) || this.state.rows.some(row => row.chatId === newChat.id));
      if (affectsPosition || affectsLast || affectsRow) { ++this.positionRevision; if (!this.state.loading) this.invalidate('文件夹会话已变化，请重新读取'); }
    });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  creationCatalog(ownerId: number): FolderCatalogProof {
    if (this.stopped || !this.allowed() || !this.received || this.catalogError || !Number.isSafeInteger(ownerId) || ownerId <= 0 || this.owner !== ownerId) throw new Error('文件夹目录尚未与当前账号核对，请返回刷新');
    return { revision: this.catalogRevision, ids: this.catalog.map(info => info.id) };
  }
  orderingCatalog(ownerId:number):FolderOrderingProof {
    this.creationCatalog(ownerId);
    return {revision:this.catalogRevision,folders:this.catalog.map(info=>({...info})),mainPosition:this.mainPosition,tags:this.tags};
  }
  snapshot(): FoldersSnapshot { return { ...this.state, folders: this.state.folders.map(value => ({ ...value })), rows: this.state.rows.map(value => ({ ...value })), rules: this.state.rules ? { ...this.state.rules, includeKinds: this.state.rules.includeKinds.slice(), excludeKinds: this.state.rules.excludeKinds.slice() } : undefined }; }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  private owns(scope: number): boolean { return !this.stopped && this.state.active && this.state.scope === scope; }
  private guard(scope: number): void { if (!this.owns(scope) || !this.allowed()) throw new Error('文件夹页面或授权状态已变化'); }
  private clearCatalog(): void { this.catalog = []; this.mainPosition=0; this.tags=false; this.received = false; this.catalogError = ''; this.catalogSignature = ''; this.owner = 0; ++this.catalogRevision; }
  private catalogUpdate(update: TdObject): void {
    const raw = update.chat_folders, infos = Array.isArray(raw) && raw.length <= 100 ? raw.map(decodeFolderInfo) : [];
    const valid = Array.isArray(raw) && raw.length <= 100 && infos.length === raw.length && infos.every(info => !!info) && new Set(infos.map(info => info?.id)).size === infos.length && Number.isInteger(update.main_chat_list_position) && Number(update.main_chat_list_position) >= 0 && Number(update.main_chat_list_position) <= infos.length && typeof update.are_tags_enabled === 'boolean';
    const signature = valid ? JSON.stringify([infos, update.main_chat_list_position, update.are_tags_enabled]) : 'invalid';
    if (signature === this.catalogSignature) return;
    this.catalogSignature = signature; ++this.catalogRevision; this.received = valid;
    this.catalog = valid ? infos as FolderInfo[] : []; this.catalogError = valid ? '' : '文件夹目录无效，等待重新同步';
    this.mainPosition=valid?Number(update.main_chat_list_position):0;this.tags=valid?update.are_tags_enabled===true:false;
    if (this.state.active && this.owner) {
      const scope = this.state.scope + 1; this.limit = 0;
      this.state = { ...emptyFolders(scope), active: true, received: this.received, folders: this.catalog.map(info => ({ ...info })), error: this.catalogError || (this.state.folderId ? '文件夹目录已更新，请重新选择' : '') }; this.changed();
    }
  }
  private invalidate(error: string): void { this.state = { ...this.state, scope: this.state.scope + 1, rows: [], rules: undefined, loading: false, opening: false, error }; this.limit = 0; this.readingIds.clear(); this.changed(); }
  private async account(scope: number): Promise<void> {
    try {
      this.guard(scope); const user = await this.client.request('getMe'); this.guard(scope);
      if (user['@type'] !== 'user' || !id(user.id) || user.id <= 0) throw new Error('当前账号无法确认');
      if (this.owner && this.owner !== user.id) throw new Error('账号已变化，请重新同步文件夹');
      this.owner = user.id;
    } catch (error) { if (this.owns(scope) && this.owner) { this.clearCatalog(); this.close(scope); } throw error; }
  }
  async openCatalog(): Promise<void> {
    if (this.stopped || !this.allowed()) throw new Error('当前不能读取文件夹');
    const scope = this.state.scope + 1; this.limit = 0; this.readingIds.clear();
    this.state = { ...emptyFolders(scope), active: true, loading: true }; this.changed();
    try {
      await this.account(scope); this.guard(scope);
      this.state.received = this.received; this.state.folders = this.catalog.map(info => ({ ...info }));
      this.state.error = this.catalogError || (this.received ? '' : '文件夹目录尚未同步，请稍后重开');
    } catch (error) { if (this.owns(scope)) this.state.error = error instanceof Error ? error.message : '文件夹目录读取失败'; }
    finally { if (this.owns(scope)) { this.state.loading = false; this.changed(); } }
  }
  async openFolder(folderId: number): Promise<void> {
    if (this.stopped || !this.allowed() || !this.owner || !this.received || !this.catalog.some(info => info.id === folderId)) throw new Error('文件夹来源未确认，请重新读取目录');
    const info = this.catalog.find(value => value.id === folderId)!, scope = this.state.scope + 1;
    this.limit = 0; this.readingIds.clear(); this.state = { ...emptyFolders(scope), active: true, received: true, folders: this.catalog.map(value => ({ ...value })), folderId, folderName: info.name, loading: true }; this.changed();
    await this.load(scope, 20);
  }
  async restore(folderId: number): Promise<void> {
    if (!Number.isInteger(folderId) || folderId <= 0 || folderId > 2147483647) throw new Error('原文件夹标识无效');
    const opening = this.openCatalog(), scope = this.state.scope;
    await opening;
    if (!this.owns(scope) || this.state.error || !this.state.received) return;
    if (!this.state.folders.some(info => info.id === folderId)) { this.state.error = '原文件夹已删除或不可见，请重新选择'; this.changed(); return; }
    await this.openFolder(folderId);
  }
  async more(scope: number): Promise<void> {
    this.guard(scope);
    if (!this.state.folderId || this.state.loading || this.state.opening || this.state.error || this.state.limited || this.state.exhausted) throw new Error('请先重新读取当前文件夹');
    this.state.loading = true; this.changed(); await this.load(scope, Math.min(100, this.limit + 20));
  }
  private async chat(chatId: number, folderId: number, scope: number): Promise<ProvenChat> {
    const revision = this.store.currentRevision(), raw = await this.client.request('getChat', { chat_id: chatId }); this.guard(scope);
    const type = asObject(raw.type), kind = type['@type'];
    if (raw['@type'] !== 'chat' || raw.id !== chatId || typeof raw.title !== 'string' || !raw.title.trim() || Array.from(raw.title).length > 256 || !['chatTypePrivate', 'chatTypeBasicGroup', 'chatTypeSupergroup', 'chatTypeSecret'].includes(kind) || kind === 'chatTypeSupergroup' && typeof type.is_channel !== 'boolean' || typeof raw.has_protected_content !== 'boolean' || !Number.isInteger(raw.unread_count) || Number(raw.unread_count) < 0 || Number(raw.unread_count) > 2147483647 || !Array.isArray(raw.positions)) throw new Error('会话资料暂无法确认');
    const positions = raw.positions.map(asObject).filter(value => asObject(value.list)['@type'] === 'chatListFolder' && asObject(value.list).chat_folder_id === folderId);
    const order = positions.length === 1 ? nonzeroInt64(positions[0].order) : '';
    if (!order || order.startsWith('-') || typeof positions[0].is_pinned !== 'boolean') throw new Error('会话已不在此文件夹，或位置无法确认');
    return { raw, revision, order, pinned: positions[0].is_pinned === true };
  }
  private cache(proven: ProvenChat): FolderChatRow {
    this.store.applySocialSnapshot({ '@type': 'updateNewChat', chat: proven.raw }, proven.revision);
    const chat = this.store.getChat(Number(proven.raw.id));
    if (!chat || !chat.kind || !chat.title) throw new Error('会话资料已变化，请重新读取');
    return { chatId: chat.id, title: chat.title, kind: chat.kind, unread: Math.max(0, chat.unreadCount), markedUnread: chat.isMarkedAsUnread === true, pinned: proven.pinned, order: proven.order };
  }
  private async load(scope: number, limit: number): Promise<void> {
    const folderId = this.state.folderId, catalogRevision = this.catalogRevision;
    try {
      await this.account(scope); this.guard(scope);
      const info = this.catalog.find(value => value.id === folderId), folder = await this.client.request('getChatFolder', { chat_folder_id: folderId }); this.guard(scope);
      if (!info || catalogRevision !== this.catalogRevision || folder['@type'] !== 'chatFolder' || folderName(folder.name) !== info.name || folder.is_shareable !== info.shared) throw new Error('文件夹资料已变化，请重新读取目录');
      this.state.rules = decodeFolderRules(folder);
      let exhausted = false;
      try { await this.client.request('loadChats', { chat_list: { '@type': 'chatListFolder', chat_folder_id: folderId }, limit: 20 }); }
      catch (error) { if (error instanceof TdError && error.code === 404) exhausted = true; else throw error; }
      this.guard(scope); const positionRevision = this.positionRevision;
      const page = await this.client.request('getChats', { chat_list: { '@type': 'chatListFolder', chat_folder_id: folderId }, limit }); this.guard(scope);
      const ids = page.chat_ids;
      if (page['@type'] !== 'chats' || !Array.isArray(ids) || ids.length > limit || ids.some(value => !id(value)) || new Set(ids).size !== ids.length) throw new Error('文件夹会话列表无效');
      this.readingIds = new Set(ids as number[]);
      const proven: ProvenChat[] = [];
      for (let offset = 0; offset < ids.length; offset += 4) { const batch = await Promise.all(ids.slice(offset, offset + 4).map(value => this.chat(Number(value), folderId, scope))); this.guard(scope); proven.push(...batch); }
      if (catalogRevision !== this.catalogRevision || positionRevision !== this.positionRevision) throw new Error('文件夹位置已变化，请重新读取');
      this.state.rows = proven.map(value => this.cache(value)); this.limit = limit; this.state.error = '';
      this.state.exhausted = exhausted; this.state.limited = limit >= 100 && !exhausted;
    } catch (error) { if (this.owns(scope)) { this.state.rows = []; this.state.error = error instanceof Error ? error.message : '文件夹读取失败'; } }
    finally { if (this.owns(scope)) { this.readingIds.clear(); this.state.loading = false; this.changed(); } }
  }
  async target(scope: number, chatId: number): Promise<number> {
    this.guard(scope); const folderId = this.state.folderId;
    if (!folderId || this.state.loading || this.state.opening || this.state.error || !this.state.rows.some(row => row.chatId === chatId && row.kind !== 'secret')) throw new Error('请先读取并选择当前文件夹里的会话');
    const revision = this.positionRevision, catalogRevision = this.catalogRevision; this.state.opening = true; this.changed();
    try {
      await this.account(scope); const proven = await this.chat(chatId, folderId, scope); this.guard(scope);
      if (revision !== this.positionRevision || catalogRevision !== this.catalogRevision || !this.catalog.some(info => info.id === folderId) || asObject(proven.raw.type)['@type'] === 'chatTypeSecret') throw new Error('会话来源已变化，请重新读取');
      this.cache(proven); return chatId;
    } catch (error) { if (this.owns(scope)) this.invalidate(error instanceof Error ? error.message : '无法打开会话，请重新读取'); throw error; }
    finally { if (this.owns(scope)) { this.state.opening = false; this.changed(); } }
  }
  close(scope: number): void { if (scope === this.state.scope) { this.state = emptyFolders(scope + 1); this.limit = 0; this.readingIds.clear(); this.changed(); } }
  suspend(): void { this.close(this.state.scope); }
  stop(): void { if (!this.stopped) { this.suspend(); this.clearCatalog(); this.stopped = true; this.unsubscribe(); this.listeners.clear(); } }
}
