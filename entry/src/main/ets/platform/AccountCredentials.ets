import { asset } from '@kit.AssetStoreKit';
import { util } from '@kit.ArkTS';
import { BusinessError } from '@kit.BasicServicesKit';
import { validProfileId } from '../core/AccountProfiles';
import { ApiCredentials, validateApiCredentials } from '../core/LoginPreparation';

export class AccountCredentials {
  private static alias(id: string): Uint8Array {
    if (!validProfileId(id)) throw new Error('账号配置无效');
    return new util.TextEncoder().encodeInto(`harmogram.api.profile.v1.${id}`);
  }
  static async read(id: string): Promise<ApiCredentials | undefined> {
    const query: asset.AssetMap = new Map(); query.set(asset.Tag.ALIAS, AccountCredentials.alias(id)); query.set(asset.Tag.RETURN_TYPE, asset.ReturnType.ALL);
    let rows: Array<asset.AssetMap>;
    try { rows = await asset.query(query); }
    catch (error) { if ((error as BusinessError).code === 24000002) return undefined; throw new Error('无法读取此账号的 API 配置'); }
    if (!rows.length) return undefined;
    if (rows.length !== 1) throw new Error('账号 API 配置记录无效');
    const secret = rows[0].get(asset.Tag.SECRET) as Uint8Array;
    if (!(secret instanceof Uint8Array) || secret.length < 1 || secret.length > 256) throw new Error('账号 API 配置不可读');
    try {
      const value = JSON.parse(util.TextDecoder.create('utf-8', { fatal: true }).decodeToString(secret)) as ApiCredentials;
      validateApiCredentials(value.apiId, value.apiHash);
      return { apiId: value.apiId, apiHash: value.apiHash };
    } catch (_) { throw new Error('账号 API 配置内容无效'); }
  }
  static async save(id: string, value: ApiCredentials): Promise<void> {
    validateApiCredentials(value.apiId, value.apiHash);
    const alias = AccountCredentials.alias(id), old = await AccountCredentials.read(id);
    if (old && old.apiId === value.apiId && old.apiHash === value.apiHash) return;
    const fields: asset.AssetMap = new Map(); fields.set(asset.Tag.SECRET, new util.TextEncoder().encodeInto(JSON.stringify({ apiId: value.apiId, apiHash: value.apiHash })));
    try {
      if (old) { const query: asset.AssetMap = new Map(); query.set(asset.Tag.ALIAS, alias); await asset.update(query, fields); }
      else { fields.set(asset.Tag.ALIAS, alias); fields.set(asset.Tag.ACCESSIBILITY, asset.Accessibility.DEVICE_FIRST_UNLOCKED); await asset.add(fields); }
      const saved = await AccountCredentials.read(id);
      if (!saved || saved.apiId !== value.apiId || saved.apiHash !== value.apiHash) throw new Error();
    } catch (_) { throw new Error('API 配置保存结果不明，请重新读取后检查'); }
  }
}
