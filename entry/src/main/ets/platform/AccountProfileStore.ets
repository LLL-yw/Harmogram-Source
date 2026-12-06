import { common } from '@kit.AbilityKit';
import { preferences } from '@kit.ArkData';
import { cryptoFramework } from '@kit.CryptoArchitectureKit';
import { ProfilesStorage } from '../core/AccountProfiles';
import { accountPaths, AccountPaths } from '../core/AccountProfiles';
import { fileIo as fs } from '@kit.CoreFileKit';

export function prepareAccountPaths(context: common.UIAbilityContext, id: string, demo: boolean): AccountPaths {
  const paths = accountPaths(context.filesDir, context.cacheDir, id, demo);
  const ensure = (directory: string): void => {
    if (!fs.accessSync(directory)) fs.mkdirSync(directory);
    const stat = fs.lstatSync(directory);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('账号目录不是独立目录');
  };
  if (id !== 'legacy' || demo) {
    for (const root of [context.filesDir, context.cacheDir]) {
      const base = `${root}/${demo ? 'demo-accounts' : 'accounts'}`;
      ensure(base); ensure(`${base}/${id}`);
    }
  }
  ensure(paths.database); ensure(paths.media); ensure(paths.outgoing);
  return paths;
}

export class AccountProfileStore implements ProfilesStorage {
  private store: Promise<preferences.Preferences>;
  constructor(context: common.UIAbilityContext) { this.store = preferences.getPreferences(context, 'harmogram_accounts_v1'); }
  async read(): Promise<string | undefined> {
    const store = await this.store;
    if (!await store.has('catalog')) return undefined;
    const value = await store.get('catalog', '');
    if (typeof value !== 'string') throw new Error('账号配置不可读');
    return value;
  }
  async write(value: string): Promise<void> { const store = await this.store; await store.put('catalog', value); await store.flush(); }
  async token(): Promise<string> { return Array.from((await cryptoFramework.createRandom().generateRandom(16)).data).map((byte: number) => byte.toString(16).padStart(2, '0')).join(''); }
}
