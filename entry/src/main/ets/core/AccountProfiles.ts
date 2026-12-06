import { displayUserText } from './UserIdentity';

export interface AccountProfile { id: string; label: string; }
export interface AccountCatalog { version: number; active: string; profiles: AccountProfile[]; }
export interface ProfilesSnapshot extends AccountCatalog { loaded: boolean; busy: boolean; revision: number; error: string; }
export interface ProfilesStorage { read(): Promise<string | undefined>; write(value: string): Promise<void>; token(): Promise<string>; }
export function validProfileId(id: string): boolean { return typeof id === 'string' && (id === 'legacy' || /^[a-f0-9]{32}$/.test(id)); }
export function defaultCatalog(): AccountCatalog { return { version: 1, active: 'legacy', profiles: [{ id: 'legacy', label: '默认账号' }] }; }
export function emptyProfiles(): ProfilesSnapshot { return { version: 1, active: 'legacy', profiles: [{ id: 'legacy', label: '默认账号' }], loaded: false, busy: false, revision: 0, error: '' }; }
export function decodeAccountCatalog(raw: string | undefined): AccountCatalog {
  if (raw === undefined) return defaultCatalog();
  if (typeof raw !== 'string' || raw.length > 8192) throw new Error('账号配置记录无效');
  const value = JSON.parse(raw) as AccountCatalog;
  if (!value || value.version !== 1 || !Array.isArray(value.profiles) || !value.profiles.length || value.profiles.length > 5 ||
    typeof value.active !== 'string' || !validProfileId(value.active) || value.profiles.some(profile => !profile || typeof profile.id !== 'string' || !validProfileId(profile.id) ||
      typeof profile.label !== 'string' || !profile.label || displayUserText(profile.label, 32) !== profile.label) ||
    new Set(value.profiles.map(profile => profile.id)).size !== value.profiles.length || !value.profiles.some(profile => profile.id === 'legacy') ||
    !value.profiles.some(profile => profile.id === value.active)) throw new Error('账号配置记录无效');
  return { version: 1, active: value.active, profiles: value.profiles.map(profile => ({ id: profile.id, label: profile.label })) };
}
export interface AccountPaths { database: string; media: string; outgoing: string; attachmentKey: string; databaseAlias: string; apiAlias: string; }
export function accountPaths(files: string, cache: string, id: string, demo: boolean): AccountPaths {
  if (!validProfileId(id) || [files, cache].some(root => typeof root !== 'string' || !root.startsWith('/') || root.length < 2 || root.length > 1024 || root.includes('//') || /[\u0000-\u001f\\]/.test(root) || root.split('/').some(part => part === '.' || part === '..'))) throw new Error('账号目录无效');
  const dataRoot = files.replace(/\/$/, ''), cacheRoot = cache.replace(/\/$/, ''), suffix = demo ? `/demo-accounts/${id}` : id === 'legacy' ? '' : `/accounts/${id}`;
  return { database: `${dataRoot}${suffix}/tdlib`, media: `${cacheRoot}${suffix}/tdlib-media`,
    outgoing: demo ? `${dataRoot}/demo-accounts/${id}/outgoing` : `${dataRoot}${suffix}/outgoing`,
    attachmentKey: id === 'legacy' && !demo ? 'unsubmitted_v1' : `unsubmitted_v2.${demo ? 'demo' : 'live'}.${id}`,
    databaseAlias: id === 'legacy' ? 'harmogram.db.v1' : `harmogram.db.profile.v1.${id}`, apiAlias: `harmogram.api.profile.v1.${id}` };
}

export class AccountProfiles {
  private state: ProfilesSnapshot = emptyProfiles();
  private storage: ProfilesStorage;
  private flight?: Promise<void>;
  private listeners = new Set<() => void>();
  constructor(storage: ProfilesStorage) { this.storage = storage; }
  snapshot(): ProfilesSnapshot { return JSON.parse(JSON.stringify(this.state)) as ProfilesSnapshot; }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private changed(): void { this.listeners.forEach(fn => fn()); }
  private run(work: () => Promise<void>): Promise<void> {
    if (this.flight) return Promise.reject(new Error('账号配置正在处理中'));
    this.state.busy = true; this.state.error = '';
    const job = work().catch(() => { this.state.error = '账号配置操作未完成，请重新读取后核对'; throw new Error(this.state.error); })
      .finally(() => { if (this.flight === job) { this.flight = undefined; this.state.busy = false; this.changed(); } });
    this.flight = job; this.changed(); return job;
  }
  load(): Promise<void> {
    return this.run(async () => { const catalog = decodeAccountCatalog(await this.storage.read()); this.state = { ...catalog, loaded: true, busy: true, revision: this.state.revision + 1, error: '' }; });
  }
  private require(): void { if (!this.state.loaded) throw new Error('请先读取账号配置'); }
  private label(value: string): string {
    const name = displayUserText(value, 32);
    if (!name || name !== value.trim()) throw new Error('配置名称需为 1–32 个有效字符');
    return name;
  }
  private async save(next: AccountCatalog): Promise<void> {
    const raw = JSON.stringify(next);
    try {
      await this.storage.write(raw);
      const readback = decodeAccountCatalog(await this.storage.read());
      if (JSON.stringify(readback) !== raw) throw new Error('保存结果不同');
      this.state = { ...readback, loaded: true, busy: true, revision: this.state.revision + 1, error: '' };
    } catch (_) { this.state.loaded = false; ++this.state.revision; throw new Error('保存结果未确认'); }
  }
  add(value: string, current: () => boolean): Promise<void> {
    this.require(); const label = this.label(value);
    return this.run(async () => {
      if (this.state.profiles.length >= 5 || !current()) throw new Error('最多保留五个独立配置');
      if (this.state.profiles.some(profile => profile.label === label)) throw new Error('已有同名配置，请使用不同名称');
      const id = await this.storage.token();
      if (id === 'legacy' || !validProfileId(id) || this.state.profiles.some(profile => profile.id === id) || !current()) throw new Error('新账号配置已失效');
      await this.save({ version: 1, active: this.state.active, profiles: this.state.profiles.concat([{ id, label }]) });
    });
  }
  rename(id: string, value: string, current: () => boolean): Promise<void> {
    this.require(); const label = this.label(value);
    return this.run(async () => {
      if (!current() || !this.state.profiles.some(profile => profile.id === id)) throw new Error('账号配置不存在');
      if (this.state.profiles.some(profile => profile.id !== id && profile.label === label)) throw new Error('已有同名配置，请使用不同名称');
      await this.save({ version: 1, active: this.state.active, profiles: this.state.profiles.map(profile => profile.id === id ? { id, label } : profile) });
    });
  }
  select(id: string, before: () => Promise<void>, current: () => boolean): Promise<void> {
    this.require();
    return this.run(async () => {
      if (!current() || !this.state.profiles.some(profile => profile.id === id)) throw new Error('账号配置不存在');
      if (id === this.state.active) return;
      await before();
      if (!current()) throw new Error('账号切换已取消');
      await this.save({ version: 1, active: id, profiles: this.state.profiles.map(profile => ({ ...profile })) });
    });
  }
}
