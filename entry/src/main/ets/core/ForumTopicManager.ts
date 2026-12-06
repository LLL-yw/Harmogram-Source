import { asObject } from './Models';
import type { TdObject } from './Models';
import { TdClient, TdError } from './TdClient';
import { displayUserText } from './UserIdentity';
export type TopicOperation = 'create' | 'rename' | 'close' | 'reopen';
export interface TopicManagerSnapshot {
  scope: number; chatId: number; topicId: number; name: string; originalName: string; closed: boolean;
  canCreate: boolean; canManage: boolean; busy: boolean; ready: boolean; uncertain: boolean; confirmedId: number; notice: string; error: string;
}
export function emptyTopicManager(scope: number = 0): TopicManagerSnapshot { return { scope, chatId: 0, topicId: 0, name: '', originalName: '', closed: false, canCreate: false, canManage: false, busy: false, ready: false, uncertain: false, confirmedId: 0, notice: '', error: '' }; }
interface TopicAuthority { peerId: number; create: boolean; manage: boolean; }
function signature(info: TdObject): string { return JSON.stringify([info.chat_id, info.forum_topic_id, info.name, info.is_closed, info.is_hidden, info.is_general]); }
function validName(name: string): boolean { return name.trim().length > 0 && name.length <= 128 && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(name); }
export class ForumTopicManager {
  private client: TdClient; private allowed: () => boolean; private now: () => number;
  private state: TopicManagerSnapshot = emptyTopicManager(); private stopped: boolean = false; private mutation: boolean = false;
  private revision: number = 0; private peerId: number = 0; private original: string = ''; private preparedAt: number = 0;
  private listeners = new Set<() => void>(); private unsubscribe: () => void;
  constructor(client: TdClient, allowed: () => boolean, now: () => number = Date.now) {
    this.client = client; this.allowed = allowed; this.now = now;
    this.unsubscribe = client.subscribe(update => {
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') { this.reset(); return; }
      if (!this.state.chatId) return;
      const type = update['@type'], info = asObject(update.info);
      // Reading messages, typing and unread counters do not alter topic authority
      // or its editable attributes. Keep invalidation tied to actual source data;
      // commit still re-reads permissions and compares the exact topic signature.
      const authorityChanged = type === 'updateChatPermissions' && update.chat_id === this.state.chatId ||
        type === 'updateSupergroup' && asObject(update.supergroup).id === this.peerId;
      const topicChanged = type === 'updateForumTopicInfo' && info.chat_id === this.state.chatId &&
        this.state.topicId > 0 && info.forum_topic_id === this.state.topicId;
      if (authorityChanged || topicChanged) { ++this.revision; this.changed(); }
    });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): TopicManagerSnapshot { return { ...this.state }; }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  private live(scope: number): boolean { return !this.stopped && this.allowed() && scope === this.state.scope && !!this.state.chatId; }
  private reset(): void { this.state = emptyTopicManager(this.state.scope + 1); this.peerId = 0; this.original = ''; this.preparedAt = 0; this.mutation = false; ++this.revision; this.changed(); }
  close(scope: number): void { if (scope === this.state.scope && !this.mutation) this.reset(); }
  stop(): void { if (!this.stopped) { this.reset(); this.stopped = true; this.unsubscribe(); this.listeners.clear(); } }
  private async authority(chatId: number, scope: number): Promise<TopicAuthority> {
    const chat = await this.client.request('getChat', { chat_id: chatId }), type = asObject(chat.type);
    if (!this.live(scope)) throw new Error('Scope changed');
    if (chat['@type'] !== 'chat' || chat.id !== chatId || type['@type'] !== 'chatTypeSupergroup' || type.is_channel !== false || !Number.isSafeInteger(type.supergroup_id) || Number(type.supergroup_id) <= 0) throw new Error('Not a forum');
    const peerId = Number(type.supergroup_id); this.peerId = peerId;
    const group = await this.client.request('getSupergroup', { supergroup_id: peerId }), status = asObject(group.status);
    if (!this.live(scope)) throw new Error('Scope changed');
    if (group['@type'] !== 'supergroup' || group.id !== peerId || group.is_channel !== false || group.is_forum !== true) throw new Error('Not a forum');
    const owner = status['@type'] === 'chatMemberStatusCreator' && status.is_member === true;
    const admin = status['@type'] === 'chatMemberStatusAdministrator' && asObject(status.rights).can_manage_topics === true;
    const member = status['@type'] === 'chatMemberStatusMember' || status['@type'] === 'chatMemberStatusRestricted' && status.is_member === true;
    const create = member && asObject(chat.permissions).can_create_topics === true && (status['@type'] !== 'chatMemberStatusRestricted' || asObject(status.permissions).can_create_topics === true);
    return { peerId, manage: owner || admin, create: owner || admin || create };
  }
  private async topic(chatId: number, topicId: number): Promise<TdObject> {
    const raw = await this.client.request('getForumTopic', { chat_id: chatId, forum_topic_id: topicId }), info = asObject(raw.info);
    if (raw['@type'] !== 'forumTopic' || info['@type'] !== 'forumTopicInfo' || info.chat_id !== chatId || info.forum_topic_id !== topicId || typeof info.name !== 'string' || typeof info.is_closed !== 'boolean' || info.is_hidden !== false || info.is_general !== false) throw new Error('Unsupported topic');
    return info;
  }
  async open(chatId: number, topicId: number = 0): Promise<void> {
    if (this.stopped || !this.allowed() || this.state.busy || !Number.isSafeInteger(chatId) || !chatId || !Number.isInteger(topicId) || topicId < 0 || topicId > 2147483647) throw new Error('当前不能管理话题');
    const scope = this.state.scope + 1, revision = this.revision;
    this.state = { ...emptyTopicManager(scope), chatId, topicId, busy: true }; this.changed();
    try {
      const authority = await this.authority(chatId, scope), info = topicId ? await this.topic(chatId, topicId) : undefined;
      if (!this.live(scope) || revision !== this.revision) throw new Error('Topic changed');
      this.original = info ? signature(info) : ''; this.preparedAt = this.now();
      this.state = { ...this.state, ready: true, canCreate: authority.create, canManage: authority.manage, name: info ? displayUserText(info.name, 128) : '', originalName: info ? displayUserText(info.name, 128) : '', closed: info?.is_closed === true };
    } catch (_) { if (this.live(scope)) this.state.error = '无法读取管理权限或话题资料，请重新读取'; }
    finally { if (this.live(scope)) { this.state.busy = false; this.changed(); } }
  }
  setName(scope: number, name: string): void { if (this.live(scope) && this.state.ready && !this.state.busy && !this.state.uncertain && name.length <= 128) { this.state.name = name; this.state.error = ''; this.changed(); } }
  async commit(scope: number, operation: TopicOperation): Promise<void> {
    if (!this.live(scope) || this.state.busy || !this.state.ready || this.state.uncertain || !['create','rename','close','reopen'].includes(operation)) throw new Error('请重新读取话题后操作');
    const chatId = this.state.chatId, topicId = this.state.topicId, name = this.state.name.trim();
    if ((operation === 'create') !== (topicId === 0) || (operation === 'create' || operation === 'rename') && !validName(name) || operation === 'close' && this.state.closed || operation === 'reopen' && !this.state.closed) throw new Error('请检查话题名称和状态');
    const revision = this.revision; this.state.busy = true; this.state.error = ''; this.state.notice = ''; this.changed(); let dispatched = false, acknowledged = false;
    try {
      const authority = await this.authority(chatId, scope), info = topicId ? await this.topic(chatId, topicId) : undefined;
      if (!this.live(scope) || revision !== this.revision || this.now() - this.preparedAt < 0 || this.now() - this.preparedAt > 60000 || (operation === 'create' ? !authority.create : !authority.manage) || info && signature(info) !== this.original) throw new Error('Permission or topic changed');
      this.state.ready = false; this.mutation = true; dispatched = true;
      let id = topicId;
      if (operation === 'create') {
        const result = await this.client.request('createForumTopic', { chat_id: chatId, name, is_name_implicit: false, icon: { '@type': 'forumTopicIcon', color: 7322096, custom_emoji_id: '0' } });
        if (result['@type'] !== 'forumTopicInfo' || result.chat_id !== chatId || !Number.isInteger(result.forum_topic_id) || Number(result.forum_topic_id) <= 0 || Number(result.forum_topic_id) > 2147483647 || result.name !== name) throw new Error('Unexpected created topic');
        acknowledged = true;
        id = Number(result.forum_topic_id);
      } else {
        const result = operation === 'rename' ? await this.client.request('editForumTopic', { chat_id: chatId, forum_topic_id: topicId, name, edit_icon_custom_emoji: false, icon_custom_emoji_id: '0' }) : await this.client.request('toggleForumTopicIsClosed', { chat_id: chatId, forum_topic_id: topicId, is_closed: operation === 'close' });
        if (result['@type'] !== 'ok') throw new Error('Unexpected acknowledgement');
        acknowledged = true;
      }
      if (!this.live(scope)) return;
      const confirmed = await this.topic(chatId, id); if (!this.live(scope)) return;
      if ((operation === 'create' || operation === 'rename') && confirmed.name !== name || (operation === 'close' || operation === 'reopen') && confirmed.is_closed !== (operation === 'close')) throw new Error('Readback mismatch');
      this.state.confirmedId = id; this.state.originalName = displayUserText(confirmed.name, 128); this.state.name = this.state.originalName; this.state.closed = confirmed.is_closed === true;
      this.state.notice = operation === 'create' ? '新话题已回读确认' : operation === 'rename' ? '话题名称已回读确认' : operation === 'close' ? '话题关闭已回读确认' : '话题重新开放已回读确认';
    } catch (error) {
      if (!this.live(scope)) return;
      this.state.ready = false; this.state.uncertain = dispatched && (acknowledged || !(error instanceof TdError && error.code !== 408));
      this.state.error = this.state.uncertain ? '操作结果待确认，请重新读取目录和话题，避免重复操作' : '操作未提交或被拒绝，请重新读取权限和话题后再试';
    } finally { if (this.live(scope)) { this.mutation = false; this.state.busy = false; this.changed(); } }
  }
}
