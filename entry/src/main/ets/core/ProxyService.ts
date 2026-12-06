import { asObject, numberValue, textValue } from './Models';
import type { TdObject } from './Models';
import { TdClient } from './TdClient';

export interface ProxyDraft {
  kind: string; server: string; port: number; username: string; password: string;
  secret: string; httpOnly: boolean; comment: string;
}
export interface ProxySummary { id: number; kind: string; server: string; port: number; enabled: boolean; comment: string; }
export interface ProxySnapshot { items: ProxySummary[]; busy: boolean; loaded: boolean; error: string; }
export function emptyProxyDraft(): ProxyDraft {
  return { kind: 'socks5', server: '', port: 1080, username: '', password: '', secret: '', httpOnly: false, comment: '' };
}
function validHost(host: string): boolean {
  if (!host || host.length > 253) return false;
  if (host.includes(':')) {
    if (!/^[0-9a-fA-F:]+$/.test(host) || host.includes(':::')) return false;
    const parts = host.split('::');
    if (parts.length > 2) return false;
    const groups = parts.flatMap(part => part ? part.split(':') : []);
    return groups.every(group => /^[0-9a-fA-F]{1,4}$/.test(group)) &&
      (parts.length === 2 ? groups.length < 8 : groups.length === 8);
  }
  if (/^[\d.]+$/.test(host)) return host.split('.').length === 4 && host.split('.').every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255);
  return host.split('.').every(label => /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/.test(label));
}
export function proxyObject(draft: ProxyDraft): TdObject {
  const host = draft.server.trim();
  if (!validHost(host)) throw new Error('请输入有效的域名、IPv4 或 IPv6 地址，不含协议和路径');
  if (!Number.isInteger(draft.port) || draft.port < 1 || draft.port > 65535) throw new Error('代理端口应为 1 至 65535');
  if ([draft.username, draft.password].some(value => value.length > 256 || /[\u0000-\u001f]/.test(value))) throw new Error('代理认证字段过长或包含控制字符');
  if (draft.comment.length > 100 || /[\u0000-\u001f]/.test(draft.comment)) throw new Error('代理备注最多 100 字符');
  let type: TdObject;
  if (draft.kind === 'socks5') type = { '@type': 'proxyTypeSocks5', username: draft.username, password: draft.password };
  else if (draft.kind === 'http') type = { '@type': 'proxyTypeHttp', username: draft.username, password: draft.password, http_only: draft.httpOnly };
  else if (draft.kind === 'mtproto') {
    const secret = draft.secret.trim();
    // Pinned TDLib ProxySecret: 16 bytes, dd + 16 bytes, or ee + 16 bytes + domain (max 182 bytes).
    if (!/^[0-9a-fA-F]+$/.test(secret) || secret.length % 2 || !(secret.length === 32 ||
      (secret.length === 34 && /^dd/i.test(secret)) || (secret.length >= 36 && secret.length <= 398 && /^ee/i.test(secret)))) {
      throw new Error('MTProto 密钥需为 Telegram 支持的十六进制格式');
    }
    type = { '@type': 'proxyTypeMtproto', secret };
  } else throw new Error('不支持的代理类型');
  return { '@type': 'proxy', server: host, port: draft.port, type };
}

// This list deliberately omits passwords/secrets. Only the edit form requests a private copy.
export class ProxyService {
  private client: TdClient;
  private values = new Map<number, TdObject>();
  private listeners = new Set<() => void>();
  private busy: boolean = false;
  private loaded: boolean = false;
  private stopped: boolean = false;
  private error: string = '';
  constructor(client: TdClient) { this.client = client; }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  private changed(): void { if (!this.stopped) this.listeners.forEach(listener => listener()); }
  snapshot(): ProxySnapshot {
    return { busy: this.busy, loaded: this.loaded, error: this.error, items: Array.from(this.values.values()).map(value => {
      const proxy = asObject(value.proxy), kind = textValue(asObject(proxy.type)['@type']).replace('proxyType', '').toLowerCase();
      return { id: numberValue(value.id), kind, server: textValue(proxy.server), port: numberValue(proxy.port),
        enabled: value.is_enabled === true, comment: textValue(value.comment) };
    }) };
  }
  draft(id: number): ProxyDraft {
    const value = this.values.get(id);
    if (!value || this.stopped) throw new Error('代理已不可用，请刷新');
    const proxy = asObject(value.proxy), type = asObject(proxy.type);
    return { kind: textValue(type['@type']).replace('proxyType', '').toLowerCase(), server: textValue(proxy.server), port: numberValue(proxy.port),
      username: textValue(type.username), password: textValue(type.password), secret: textValue(type.secret),
      httpOnly: type.http_only === true, comment: textValue(value.comment) };
  }
  private async load(): Promise<void> {
    const result = await this.client.request('getProxies');
    if (this.stopped) throw new Error('连接已关闭');
    if (result['@type'] !== 'addedProxies' || !Array.isArray(result.proxies) || result.proxies.length > 512) throw new Error('代理列表暂不可用');
    const values = new Map<number, TdObject>();
    for (const item of result.proxies) {
      const value = asObject(item), proxy = asObject(value.proxy), id = numberValue(value.id);
      if (value['@type'] !== 'addedProxy' || !Number.isInteger(id) || id <= 0 || values.has(id) || proxy['@type'] !== 'proxy') throw new Error('代理列表暂不可用');
      values.set(id, value);
    }
    this.values = values; this.loaded = true;
  }
  private async run(action: () => Promise<void>): Promise<void> {
    if (this.stopped) throw new Error('连接已关闭');
    if (this.busy) throw new Error('正在处理代理，请稍后再试');
    this.busy = true; this.error = ''; this.changed();
    try { await action(); if (this.stopped) throw new Error('连接已关闭'); }
    catch (_) {
      // TDLib errors may echo credentials. Keep them out of observable state and UI logs.
      this.error = '代理操作未确认，请检查配置与网络后刷新；避免重复添加';
      this.loaded = false; this.values.clear();
      throw new Error(this.stopped ? '连接已关闭' : this.error);
    } finally { this.busy = false; this.changed(); }
  }
  refresh(): Promise<void> { return this.run(() => this.load()); }
  async save(draft: ProxyDraft, enable: boolean, id: number = 0): Promise<void> {
    if (this.stopped) throw new Error('连接已关闭');
    if (!this.loaded) throw new Error('请先刷新代理配置');
    const proxy = proxyObject(draft);
    if (id && !this.values.has(id)) throw new Error('代理已不可用，请刷新');
    await this.run(async () => {
      if (id) {
        const edited = await this.client.request('editProxy', { proxy_id: id, proxy, enable, comment: draft.comment.trim() });
        // TDLib preserves activation when an active proxy is edited, even with enable=false.
        if (!enable && edited['@type'] === 'addedProxy' && edited.is_enabled === true && !this.stopped) await this.client.request('disableProxy');
      }
      else await this.client.request('addProxy', { proxy, enable, comment: draft.comment.trim() });
      if (this.stopped) throw new Error('连接已关闭');
      await this.load();
    });
  }
  async enable(id: number): Promise<void> {
    if (!this.values.has(id)) throw new Error('代理已不可用，请刷新');
    await this.run(async () => { await this.client.request('enableProxy', { proxy_id: id }); if (!this.stopped) await this.load(); });
  }
  async disable(): Promise<void> {
    if (!this.loaded) throw new Error('请先刷新代理配置');
    await this.run(async () => { await this.client.request('disableProxy'); if (!this.stopped) await this.load(); });
  }
  async remove(id: number): Promise<void> {
    if (!this.values.has(id)) throw new Error('代理已不可用，请刷新');
    await this.run(async () => { await this.client.request('removeProxy', { proxy_id: id }); if (!this.stopped) await this.load(); });
  }
  async ping(id: number): Promise<number> {
    const value = this.values.get(id);
    if (!value) throw new Error('代理已不可用，请刷新');
    let seconds = 0;
    await this.run(async () => {
      const result = await this.client.request('pingProxy', { proxy: asObject(value.proxy) });
      if (result['@type'] !== 'seconds' || typeof result.seconds !== 'number' || !Number.isFinite(result.seconds) || result.seconds < 0) throw new Error('测速结果无效');
      seconds = result.seconds;
    });
    return Math.round(seconds * 1000);
  }
  stop(): void { this.stopped = true; this.values.clear(); this.loaded = false; this.listeners.clear(); this.error = ''; }
}
