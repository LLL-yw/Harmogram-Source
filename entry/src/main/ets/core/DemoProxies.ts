import { asObject, numberValue, textValue } from './Models';
import type { TdObject } from './Models';

// Synthetic configuration and latency only; this transport never opens a proxy socket.
export class DemoProxies {
  private values = new Map<number, TdObject>();
  private sequence: number = 0;
  reset(): void { this.values.clear(); this.sequence = 0; }
  handle(request: TdObject): TdObject | undefined {
    const method = request['@type'], id = numberValue(request.proxy_id);
    if (method === 'getProxies') return { '@type': 'addedProxies', proxies: Array.from(this.values.values()) };
    if (method === 'pingProxy') return { '@type': 'seconds', seconds: 0.123 };
    if (!['addProxy', 'editProxy', 'enableProxy', 'disableProxy', 'removeProxy'].includes(method)) return undefined;
    if (['editProxy', 'enableProxy', 'removeProxy'].includes(method) && !this.values.has(id)) return { '@type': 'error', code: 404, message: '演示代理不存在' };
    if (method === 'addProxy' || method === 'editProxy') {
      const proxy = asObject(request.proxy), previous = this.values.get(id);
      const changed = previous && JSON.stringify(previous.proxy) !== JSON.stringify(proxy);
      let enable = request.enable === true || (method === 'editProxy' && previous?.is_enabled === true && !!changed);
      if (method === 'editProxy' && changed) this.values.delete(id);
      const duplicate = Array.from(this.values.values()).find(value => JSON.stringify(value.proxy) === JSON.stringify(proxy));
      enable = enable || duplicate?.is_enabled === true;
      const proxyId = duplicate ? numberValue(duplicate.id) : method === 'editProxy' ? id : ++this.sequence;
      if (enable) this.values.forEach(value => { value.is_enabled = false; });
      const value: TdObject = { '@type': 'addedProxy', id: proxyId,
        last_used_date: 0, is_enabled: enable, comment: textValue(request.comment), proxy };
      this.values.set(numberValue(value.id), value); return value;
    }
    if (method === 'disableProxy' || method === 'enableProxy') this.values.forEach(value => { value.is_enabled = false; });
    if (method === 'enableProxy') this.values.get(id)!.is_enabled = true;
    if (method === 'removeProxy') this.values.delete(id);
    return { '@type': 'ok' };
  }
}
