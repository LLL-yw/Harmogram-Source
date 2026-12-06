import { isProxyLink, parseProxyLink } from './ProxyLinks';
import { normalizeTelegramLink } from './SocialModels';
import { isMessageDeepLink } from './MessageDeepLink';
import { isNotificationClickUri } from './NotificationClickIntent';

export interface IncomingLink { id: number; kind: string; uri: string; }
export interface IncomingLinkSnapshot { count: number; nextKind: string; active: boolean; notice: string; }

const invalidLink = '暂不支持该外部链接。可接收用户资料、消息、群邀请和代理链接。';
const reserved = ['login', 'oauth', 'socks', 'proxy', 'share', 'iv', 'invoice', 'addstickers', 'addemoji', 'addlist',
  'setlanguage', 'confirmphone', 'bg', 'boost', 'giftcode', 'nft', 'contact', 'joinchat', 'c', 's', 'm'];

function queryFields(query: string): Map<string, string> {
  const fields = new Map<string, string>();
  if (!query) return fields;
  for (const part of query.split('&')) {
    const split = part.indexOf('=');
    const key = decodeURIComponent(split < 0 ? part : part.slice(0, split));
    const value = decodeURIComponent(split < 0 ? '' : part.slice(split + 1).replace(/\+/g, ' '));
    if (!key || fields.has(key) || /[\u0000-\u0020\u007f-\u009f\\]/.test(key + value)) throw new Error(invalidLink);
    fields.set(key, value);
  }
  return fields;
}

// Deliberately accept only flows the client can preview. Do not silently discard bot/draft/payment parameters.
export function incomingLinkKind(input: string): string {
  try {
    if (input.length > 2048) throw new Error(invalidLink);
    const link = normalizeTelegramLink(input);
    if (/[\u007f-\u009f#]/.test(link)) throw new Error(invalidLink);
    if (isProxyLink(link)) { parseProxyLink(link); return 'proxy'; }
    if (isMessageDeepLink(link)) return 'message';
    const web = /^https?:\/\/(?:t\.me|telegram\.me|telegram\.dog)\/([^?]+)(?:\?(.*))?$/i.exec(link);
    const tg = /^tg:(?:\/\/)?([a-z]+)\?(.*)$/i.exec(link);
    const query = queryFields(web ? web[2] || '' : tg ? tg[2] : '');
    if (web) {
      const path = web[1];
      if (/^(?:contact\/|joinchat\/|\+)[A-Za-z0-9_-]+$/.test(path) && query.size === 0) return 'social';
      if (/^[A-Za-z0-9_]{1,64}$/.test(path) && !reserved.includes(path.toLowerCase()) &&
        (query.size === 0 || (query.size === 1 && query.get('profile') === ''))) return 'social';
    } else if (tg) {
      const command = tg[1].toLowerCase();
      if ((command === 'contact' || command === 'join') && query.size === 1 &&
        /^[A-Za-z0-9_-]+$/.test(query.get(command === 'contact' ? 'token' : 'invite') || '')) return 'social';
      if (command === 'resolve') {
        const domain = query.get('domain') || '', phone = query.get('phone') || '';
        const target = (/^[A-Za-z0-9_]{1,64}$/.test(domain) && !reserved.includes(domain.toLowerCase()) && !phone) ||
          (/^\+?\d{6,15}$/.test(phone) && !domain);
        if (target && (query.size === 1 || (query.size === 2 && query.get('profile') === ''))) return 'social';
      }
    }
  } catch (_) { /* Keep malformed input and proxy credentials out of errors. */ }
  throw new Error(invalidLink);
}

// One active preview, four external links and one claimed notification intent.
// Raw URIs never enter snapshots, persistence or logs.
export class IncomingLinks {
  private pending: IncomingLink[] = [];
  private current: IncomingLink | undefined;
  private sequence: number = 0;
  private notice: string = '';
  private listeners: Set<() => void> = new Set<() => void>();
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  snapshot(): IncomingLinkSnapshot {
    return { count: this.pending.length, nextKind: this.pending[0]?.kind || '', active: !!this.current, notice: this.notice };
  }
  receive(input: string): void {
    if (!input) return;
    let kind: string;
    try { kind = incomingLinkKind(input); }
    catch (_) { this.notice = invalidLink; this.changed(); return; }
    const uri = normalizeTelegramLink(input);
    if (this.current?.uri === uri || this.pending.some(link => link.uri === uri)) return;
    if (this.pending.filter(link => link.kind !== 'notification').length >= 4) { this.notice = '待处理链接已满，请先查看或忽略已有链接。'; this.changed(); return; }
    this.pending.push({ id: ++this.sequence, kind, uri }); this.notice = ''; this.changed();
  }
  receiveNotification(uri: string): void {
    if (!isNotificationClickUri(uri) || this.current?.uri === uri || this.pending.some(link => link.uri === uri)) return;
    this.pending = [{ id: ++this.sequence, kind: 'notification', uri }, ...this.pending.filter(link => link.kind !== 'notification')];
    this.notice = ''; this.changed();
  }
  discardNotifications(): void {
    this.pending = this.pending.filter(link => link.kind !== 'notification');
    if (this.current?.kind === 'notification') this.current = undefined;
    this.changed();
  }
  take(connected: boolean, authorized: boolean): IncomingLink | undefined {
    const next = this.pending[0];
    if (this.current || !next || !connected || (next.kind !== 'proxy' && !authorized)) return undefined;
    this.current = this.pending.shift(); this.notice = ''; this.changed();
    return this.current ? { ...this.current } : undefined;
  }
  finish(id: number): void {
    if (this.current?.id !== id) return;
    this.current = undefined; this.changed();
  }
  discardNext(): IncomingLink | undefined { const removed = this.pending.shift(); this.notice = ''; this.changed(); return removed ? { ...removed } : undefined; }
  dismissNotice(): void { this.notice = ''; this.changed(); }
  clear(): void { this.pending = []; this.current = undefined; this.notice = ''; this.changed(); }
  private changed(): void { this.listeners.forEach(listener => listener()); }
}
