import { asset } from '@kit.AssetStoreKit';
import { cryptoFramework } from '@kit.CryptoArchitectureKit';
import { BusinessError } from '@kit.BasicServicesKit';
import { util } from '@kit.ArkTS';
import { ScheduledSubmissionStorage } from '../core/ScheduledSubmissionJournal';

// A separate alias domain: scheduled diagnostics cannot access submission, poll or folder records.
export class ScheduledSubmissionAssets implements ScheduledSubmissionStorage {
  readonly maxBytes: number = 1023;
  private purpose: string;
  constructor(purpose: 'diagnostic' | 'submission') {
    if (purpose !== 'diagnostic' && purpose !== 'submission') throw new Error('定时文字提交保护用途无效');
    this.purpose = purpose;
  }
  private hex(bytes: Uint8Array): string { return Array.from(bytes).map((value: number) => value.toString(16).padStart(2, '0')).join(''); }
  private async alias(namespace: string): Promise<Uint8Array> {
    const match = /^harmogram\.scheduled-text\.v1\.(demo|live)\.([1-9]\d{0,15})$/.exec(namespace);
    if (!match || !Number.isSafeInteger(Number(match[2]))) throw new Error('定时文字提交保护命名空间无效');
    const md = cryptoFramework.createMd('SHA256');
    await md.update({ data: new util.TextEncoder().encodeInto(namespace) });
    const digest = await md.digest();
    return new util.TextEncoder().encodeInto(`harmogram.scheduled.${this.purpose}.v1.${this.hex(digest.data)}`);
  }
  private async secret(alias: Uint8Array): Promise<Uint8Array | undefined> {
    const query: asset.AssetMap = new Map();
    query.set(asset.Tag.ALIAS, alias); query.set(asset.Tag.RETURN_TYPE, asset.ReturnType.ALL);
    try {
      const rows = await asset.query(query);
      if (rows.length !== 1) throw new Error('定时文字提交保护存储返回了异常记录数');
      const value = rows[0].get(asset.Tag.SECRET) as Uint8Array;
      if (!(value instanceof Uint8Array) || value.length < 1 || value.length > this.maxBytes) throw new Error('定时文字提交保护存储记录无效');
      return value;
    } catch (error) {
      if ((error as BusinessError).code === 24000002) return undefined;
      throw new Error('定时文字提交保护存储读取失败，不能忽略已有记录');
    }
  }
  async read(namespace: string): Promise<string | undefined> {
    const bytes = await this.secret(await this.alias(namespace));
    if (!bytes) return undefined;
    return util.TextDecoder.create('utf-8', { fatal: true }).decodeToString(bytes);
  }
  async write(namespace: string, value: string): Promise<void> {
    const bytes = new util.TextEncoder().encodeInto(value);
    if (bytes.length < 1 || bytes.length > this.maxBytes) throw new Error('定时文字提交保护存储空间不足');
    const alias = await this.alias(namespace), existing = await this.secret(alias);
    const attributes: asset.AssetMap = new Map(); attributes.set(asset.Tag.SECRET, bytes);
    try {
      if (existing) {
        const query: asset.AssetMap = new Map(); query.set(asset.Tag.ALIAS, alias);
        await asset.update(query, attributes);
      } else {
        attributes.set(asset.Tag.ALIAS, alias);
        attributes.set(asset.Tag.ACCESSIBILITY, asset.Accessibility.DEVICE_FIRST_UNLOCKED);
        await asset.add(attributes);
      }
    } catch (_) { throw new Error('定时文字提交保护写入失败，请重新读取后检查；不会自动重试'); }
  }
  async token(): Promise<string> { return this.hex((await cryptoFramework.createRandom().generateRandom(16)).data); }
}
