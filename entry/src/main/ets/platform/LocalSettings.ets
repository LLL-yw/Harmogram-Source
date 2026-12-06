import { common } from '@kit.AbilityKit';
import { preferences } from '@kit.ArkData';
import { accountPaths } from '../core/AccountProfiles';

export interface LocalOptions { autoScroll: boolean; }
// Only preferences and never-submitted file names. API credentials and DB keys use ASSET; login tokens stay in TDLib's encrypted DB.
export class LocalSettings {
  private store: Promise<preferences.Preferences>;
  private attachmentKey: string;
  constructor(context: common.UIAbilityContext, profileId: string = 'legacy', demo: boolean = false) {
    this.attachmentKey = accountPaths(context.filesDir, context.cacheDir, profileId, demo).attachmentKey;
    this.store = preferences.getPreferences(context, 'harmogram_settings_v1');
  }
  async load(): Promise<LocalOptions> {
    const store = await this.store;
    return { autoScroll: await store.get('auto_scroll', true) !== false };
  }
  async save(options: LocalOptions): Promise<void> {
    const store = await this.store; await store.put('auto_scroll', options.autoScroll); await store.flush();
  }
  async readAttachments(): Promise<string[]> {
    const store = await this.store;
    const raw = await store.get(this.attachmentKey, '[]');
    try {
      const names = JSON.parse(typeof raw === 'string' ? raw : '[]') as string[];
      if (!Array.isArray(names) || names.length > 512 || names.some((name: string) => typeof name !== 'string')) return [];
      return names;
    } catch (_) { return []; }
  }
  async saveAttachments(names: string[]): Promise<void> {
    const store = await this.store; await store.put(this.attachmentKey, JSON.stringify(names)); await store.flush();
  }
}
