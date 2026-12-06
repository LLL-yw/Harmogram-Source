import { common } from '@kit.AbilityKit';
import { preferences } from '@kit.ArkData';
import { userAuth } from '@kit.UserAuthenticationKit';
import { cryptoFramework } from '@kit.CryptoArchitectureKit';
import { LockStorage, LockAuthentication } from '../core/AppLock';

export class AppLockStorage implements LockStorage {
  private store: Promise<preferences.Preferences>;
  constructor(context: common.UIAbilityContext) { this.store = preferences.getPreferences(context, 'harmogram_applock_v1'); }
  async read(): Promise<boolean> {
    const value = await (await this.store).get('enabled', false);
    if (typeof value !== 'boolean') throw new Error('应用锁设置不可读');
    return value;
  }
  async write(enabled: boolean): Promise<void> { const store = await this.store; await store.put('enabled', enabled); await store.flush(); }
}

export class SystemLockAuthentication implements LockAuthentication {
  private instance: userAuth.UserAuthInstance | undefined;
  private finish: ((accepted: boolean) => void) | undefined;
  private epoch: number = 0;
  private types(): userAuth.UserAuthType[] {
    const types: userAuth.UserAuthType[] = [];
    for (const type of [userAuth.UserAuthType.PIN, userAuth.UserAuthType.FINGERPRINT, userAuth.UserAuthType.FACE]) {
      try { userAuth.getAvailableStatus(type, userAuth.AuthTrustLevel.ATL3); types.push(type); } catch (_) {}
    }
    return types;
  }
  async available(): Promise<boolean> { return this.types().length > 0; }
  async authenticate(): Promise<boolean> {
    if (this.instance) throw new Error('系统认证正在进行');
    const epoch = ++this.epoch, types = this.types();
    if (!types.length) throw new Error('请在系统设置中配置锁屏密码或可用的生物认证');
    const challenge = (await cryptoFramework.createRandom().generateRandom(32)).data;
    if (epoch !== this.epoch) return false;
    const instance = userAuth.getUserAuthInstance({ challenge, authType: types, authTrustLevel: userAuth.AuthTrustLevel.ATL3 }, { title: '验证身份以访问 Harmogram' });
    this.instance = instance;
    return new Promise<boolean>((resolve) => {
      let finished = false, timer = -1;
      const done = (accepted: boolean): void => {
        if (finished) return; finished = true;
        if (timer !== -1) clearTimeout(timer);
        try { instance.off('result', callback); } catch (_) {}
        if (this.instance === instance) { this.instance = undefined; this.finish = undefined; }
        resolve(accepted && epoch === this.epoch);
      };
      const callback: userAuth.IAuthCallback = { onResult: (result: userAuth.UserAuthResult): void => {
        done(result.result === userAuth.UserAuthResultCode.SUCCESS && result.authType !== undefined && types.includes(result.authType));
      } };
      this.finish = done;
      try {
        instance.on('result', callback); timer = setTimeout(() => this.cancel(), 120000); instance.start();
      } catch (_) { this.cancel(); done(false); }
    });
  }
  cancel(): void {
    ++this.epoch;
    try { this.instance?.cancel(); } catch (_) {}
    this.finish?.(false);
  }
}
