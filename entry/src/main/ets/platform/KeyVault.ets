import { asset } from '@kit.AssetStoreKit';
import { cryptoFramework } from '@kit.CryptoArchitectureKit';
import { BusinessError } from '@kit.BasicServicesKit';
import { util } from '@kit.ArkTS';
import { validProfileId } from '../core/AccountProfiles';

export class KeyVault {
  private static async existing(alias: Uint8Array): Promise<Uint8Array | undefined> {
    const query: asset.AssetMap = new Map();
    query.set(asset.Tag.ALIAS, alias);
    query.set(asset.Tag.RETURN_TYPE, asset.ReturnType.ALL);
    try {
      const rows: Array<asset.AssetMap> = await asset.query(query);
      if (rows.length === 0) return undefined;
      if (rows.length !== 1) throw new Error('数据库密钥记录无效');
      const secret = rows[0].get(asset.Tag.SECRET) as Uint8Array;
      if (!secret || secret.length !== 32) throw new Error('数据库密钥无效，不能创建新密钥覆盖现有数据');
      return secret;
    } catch (error) {
      if ((error as BusinessError).code === 24000002) return undefined;
      throw new Error((error as BusinessError).message || '无法读取数据库密钥');
    }
  }

  static async databaseKey(profileId: string = 'legacy'): Promise<string> {
    if (!validProfileId(profileId)) throw new Error('账号配置无效');
    const alias = new util.TextEncoder().encodeInto(profileId === 'legacy' ? 'harmogram.db.v1' : `harmogram.db.profile.v1.${profileId}`);
    let key = await KeyVault.existing(alias);
    if (!key) {
      try {
        key = (await cryptoFramework.createRandom().generateRandom(32)).data;
      } catch (error) {
        throw new Error((error as BusinessError).message || '无法生成安全数据库密钥');
      }
      const attributes: asset.AssetMap = new Map();
      attributes.set(asset.Tag.ALIAS, alias);
      attributes.set(asset.Tag.SECRET, key);
      attributes.set(asset.Tag.ACCESSIBILITY, asset.Accessibility.DEVICE_FIRST_UNLOCKED);
      // The default is non-persistent. Explicitly setting this tag requires an extra permission.
      try {
        await asset.add(attributes);
      } catch (error) {
        // Another startup may have saved the key first. Never continue with the losing key.
        if ((error as BusinessError).code !== 24000003) {
          throw new Error((error as BusinessError).message || '无法保存数据库密钥');
        }
        key = await KeyVault.existing(alias);
        if (!key) throw new Error('无法读取数据库密钥');
      }
    }
    return new util.Base64Helper().encodeToStringSync(key);
  }
}
