import { asObject, numberValue, textValue } from './Models';
import type { TdObject } from './Models';
import { TdError } from './TdClient';
import type { TdClient } from './TdClient';
import type { ChatStore } from './ChatStore';

export interface SelfProfileValue { userId: number; firstName: string; lastName: string; bio: string; bioMax: number; username: string; activeUsernames: string[]; disabledUsernames: string[]; }
export interface SelfProfileDraft { firstName: string; lastName: string; bio: string; username: string; }
export interface SelfProfileSnapshot { profile?: SelfProfileValue; busy: boolean; stale: boolean; error: string; notice: string; checkedUsername: string; usernameStatus: string; }
class ProfileEditError extends Error {}
function visible(value: unknown, limit: number): string {
  return Array.from(textValue(value).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')).slice(0, limit).join('');
}
export function basicUsername(value: string): string {
  const name = value.trim();
  if (name && (!/^[A-Za-z][A-Za-z0-9_]{3,30}[A-Za-z0-9]$/.test(name) || name.includes('__'))) throw new Error('基础用户名需为 5–32 位英文字母、数字或单下划线，以字母开头且末尾不是下划线');
  return name;
}
export function decodeSelfProfile(user: TdObject, info: TdObject, limit: TdObject): SelfProfileValue {
  const id = numberValue(user.id), bio = asObject(info.bio), usernames = asObject(user.usernames);
  if (user['@type'] !== 'user' || id <= 0 || asObject(user.type)['@type'] !== 'userTypeRegular' || info['@type'] !== 'userFullInfo' || typeof bio.text !== 'string') throw new Error('个人资料格式无效');
  const aliases = (value: unknown): string[] => {
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.length > 100 || value.some(name => typeof name !== 'string' || !/^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(name))) throw new Error('用户名资料无效');
    return Array.from(new Set(value as string[]));
  };
  const max = limit['@type'] === 'optionValueInteger' && /^\d{1,4}$/.test(String(limit.value)) ? Number(limit.value) : 0;
  const editable = textValue(usernames.editable_username);
  if (editable && !/^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(editable)) throw new Error('基础用户名资料无效');
  return { userId: id, firstName: visible(user.first_name, 64), lastName: visible(user.last_name, 64), bio: visible(bio.text, 4096),
    bioMax: max >= 1 && max <= 4096 ? max : 0, username: editable,
    activeUsernames: aliases(usernames.active_usernames), disabledUsernames: aliases(usernames.disabled_usernames) };
}
export function validateProfileDraft(kind: string, draft: SelfProfileDraft, base: SelfProfileValue): SelfProfileDraft {
  if (!['name', 'bio', 'username'].includes(kind)) throw new Error('个人资料操作无效');
  const result = { ...draft };
  if (kind === 'name') {
    if ([draft.firstName, draft.lastName].some(name => /[\u0000-\u001f\u007f-\u009f]/.test(name))) throw new Error('名字和姓氏不能包含换行或控制字符');
    result.firstName = draft.firstName.trim(); result.lastName = draft.lastName.trim();
    if (!result.firstName || [result.firstName, result.lastName].some(name => Array.from(name).length > 64 || /[\u0000-\u001f\u007f-\u009f]/.test(name))) throw new Error('名字需为 1–64 字，姓氏可留空，不能包含换行或控制字符');
  } else if (kind === 'bio') {
    if (!base.bioMax) throw new Error('简介长度限制暂不可用，请刷新后重试');
    if (Array.from(draft.bio).length > base.bioMax || /[\u0000-\u001f\u007f-\u009f]/.test(draft.bio)) throw new Error(`简介最多 ${base.bioMax} 字，不能包含换行或控制字符`);
  } else {
    result.username = basicUsername(draft.username);
    if (!result.username && [...base.activeUsernames, ...base.disabledUsernames].some(name => name.toLowerCase() !== base.username.toLowerCase())) throw new Error('仍有其他激活或停用用户名，当前接口无法完全移除基础用户名');
  }
  return result;
}
function field(profile: SelfProfileValue, kind: string): string {
  return kind === 'name' ? JSON.stringify([profile.firstName, profile.lastName]) : kind === 'bio' ? profile.bio : profile.username;
}

export class SelfProfile {
  private client: TdClient;
  private store: ChatStore;
  private allowed: () => boolean;
  private state: SelfProfileSnapshot = { busy: false, stale: false, error: '', notice: '', checkedUsername: '', usernameStatus: '' };
  private listeners = new Set<() => void>();
  private unsubscribe: () => void;
  private epoch: number = 0;
  private revision: number = 0;
  private userId: number = 0;
  private stopped: boolean = false;
  constructor(client: TdClient, store: ChatStore, allowed: () => boolean = () => true) {
    this.client = client; this.store = store; this.allowed = allowed;
    this.unsubscribe = client.subscribe(update => {
      const profile = this.state.profile, user = asObject(update.user), names = asObject(user.usernames);
      const changedUser = profile && update['@type'] === 'updateUser' && numberValue(user.id) === this.userId &&
        (visible(user.first_name, 64) !== profile.firstName || visible(user.last_name, 64) !== profile.lastName || textValue(names.editable_username) !== profile.username ||
          JSON.stringify(names.active_usernames || []) !== JSON.stringify(profile.activeUsernames) || JSON.stringify(names.disabled_usernames || []) !== JSON.stringify(profile.disabledUsernames));
      const changedBio = profile && update['@type'] === 'updateUserFullInfo' && numberValue(update.user_id) === this.userId && textValue(asObject(asObject(update.user_full_info).bio).text) !== profile.bio;
      const changedLimit = profile && update['@type'] === 'updateOption' && update.name === 'bio_length_max' && String(asObject(update.value).value) !== String(profile.bioMax);
      if (changedUser || changedBio || changedLimit) {
        ++this.revision; this.state.stale = true; this.state.checkedUsername = ''; this.state.usernameStatus = ''; this.changed();
      }
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') this.clear();
    });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): SelfProfileSnapshot { return JSON.parse(JSON.stringify(this.state)) as SelfProfileSnapshot; }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  clear(): void { ++this.epoch; this.userId = 0; this.state = { busy: false, stale: false, error: '', notice: '', checkedUsername: '', usernameStatus: '' }; this.changed(); }
  stop(): void { this.stopped = true; this.clear(); this.unsubscribe(); this.listeners.clear(); }
  private guard(epoch: number): void { if (this.stopped || !this.allowed() || epoch !== this.epoch) throw new Error('个人资料操作已失效，请重新登录'); }
  private begin(): number {
    if (this.stopped || !this.allowed()) throw new Error('请先登录 Telegram 账号');
    if (this.state.busy) throw new Error('个人资料操作进行中');
    this.state.busy = true; this.state.error = ''; this.state.notice = ''; this.changed(); return this.epoch;
  }
  private finish(epoch: number): void { if (!this.stopped && epoch === this.epoch) { this.state.busy = false; this.changed(); } }
  private async read(epoch: number): Promise<SelfProfileValue> {
    const revision = this.revision, storeRevision = this.store.currentRevision();
    const user = await this.client.request('getMe'); this.guard(epoch);
    const userId = numberValue(user.id); if (user['@type'] !== 'user' || userId <= 0 || this.userId && userId !== this.userId) throw new Error('当前账号已变化');
    this.userId = userId;
    const result = await Promise.allSettled([this.client.request('getUserFullInfo', { user_id: userId }), this.client.request('getOption', { name: 'bio_length_max' })]); this.guard(epoch);
    if (revision !== this.revision) throw new Error('个人资料已更新，请重新读取');
    if (result[0].status !== 'fulfilled') throw new Error('个人资料读取失败');
    const profile = decodeSelfProfile(user, result[0].value, result[1].status === 'fulfilled' ? result[1].value : { '@type': 'optionValueEmpty' });
    this.store.applySocialSnapshot({ '@type': 'updateUser', user }, storeRevision);
    this.state.profile = profile; this.state.stale = false; return profile;
  }
  async refresh(): Promise<void> {
    const epoch = this.begin(); this.state.checkedUsername = ''; this.state.usernameStatus = '';
    try { await this.read(epoch); } catch (_) { if (!this.stopped && epoch === this.epoch) { this.state.stale = true; this.state.error = '个人资料读取失败，请刷新后重试'; } }
    finally { this.finish(epoch); }
  }
  private async availability(profile: SelfProfileValue, username: string, epoch: number): Promise<string> {
    if (!username) return 'remove';
    if (username.toLowerCase() === profile.username.toLowerCase()) return 'current';
    const chat = await this.client.request('createPrivateChat', { user_id: profile.userId, force: false }); this.guard(epoch);
    if (chat['@type'] !== 'chat' || !numberValue(chat.id) || asObject(chat.type)['@type'] !== 'chatTypePrivate' || numberValue(asObject(chat.type).user_id) !== profile.userId) throw new Error('当前账号会话不匹配');
    const result = await this.client.request('checkChatUsername', { chat_id: numberValue(chat.id), username }); this.guard(epoch);
    const type = result['@type'];
    return type === 'checkChatUsernameResultOk' ? 'available' : type === 'checkChatUsernameResultUsernameOccupied' ? 'occupied' : type === 'checkChatUsernameResultUsernamePurchasable' ? 'purchasable' : type === 'checkChatUsernameResultUsernameInvalid' ? 'invalid' : 'unavailable';
  }
  async checkUsername(value: string): Promise<void> {
    const username = basicUsername(value), epoch = this.begin();
    try {
      const profile = await this.read(epoch), revision = this.revision;
      const status = await this.availability(profile, username, epoch); this.guard(epoch);
      if (revision !== this.revision) throw new Error('资料已变化，请重试');
      this.state.checkedUsername = username; this.state.usernameStatus = status;
    }
    catch (_) { if (!this.stopped && epoch === this.epoch) { this.state.checkedUsername = username; this.state.usernameStatus = 'unknown'; this.state.error = '用户名检查失败，请稍后重试'; } }
    finally { this.finish(epoch); }
  }
  async save(kind: string, value: SelfProfileDraft, base: SelfProfileValue): Promise<void> {
    let draft = validateProfileDraft(kind, value, base);
    const epoch = this.begin();
    try {
      const current = await this.read(epoch); this.guard(epoch);
      if (current.userId !== base.userId || field(current, kind) !== field(base, kind)) throw new ProfileEditError('此项资料已在其他设备变化，请返回并重新编辑');
      try { draft = validateProfileDraft(kind, draft, current); } catch (error) { throw new ProfileEditError((error as Error).message); }
      const revision = this.revision;
      if (kind === 'username') {
        const status = await this.availability(current, draft.username, epoch); this.guard(epoch);
        this.state.checkedUsername = draft.username; this.state.usernameStatus = status;
        if (!['available', 'current', 'remove'].includes(status)) throw new ProfileEditError('用户名当前不可用，请检查后重新选择');
      }
      if (revision !== this.revision) throw new ProfileEditError('资料已变化，请重新编辑');
      const response = kind === 'name' ? await this.client.request('setName', { first_name: draft.firstName, last_name: draft.lastName }) :
        kind === 'bio' ? await this.client.request('setBio', { bio: draft.bio }) : await this.client.request('setUsername', { username: draft.username });
      this.guard(epoch); if (response['@type'] !== 'ok') throw new Error('个人资料更新响应无效');
      this.state.stale = true; this.state.notice = '更新请求已确认，请核对重新读取的个人资料';
      try { await this.read(epoch); } catch (_) { this.guard(epoch); this.state.error = '更新已确认，但资料刷新失败，请手动刷新'; }
    } catch (error) {
      if (!this.stopped && epoch === this.epoch) {
        this.state.stale = true;
        this.state.error = error instanceof TdError && error.code === 408 ? '更新结果尚未确认，请刷新核对，不会自动重试' :
          error instanceof ProfileEditError ? error.message : '资料更新失败，请检查连接或稍后重试';
      }
      throw new Error(this.stopped || epoch !== this.epoch ? '个人资料操作已失效' : this.state.error);
    } finally { this.finish(epoch); }
  }
}
