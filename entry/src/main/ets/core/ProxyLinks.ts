import { emptyProxyDraft, proxyObject } from './ProxyService';
import type { ProxyDraft } from './ProxyService';

export const DEMO_SOCKS_LINK = 'https://t.me/socks?server=proxy.example.com&port=1080';
export const DEMO_MTPROTO_LINK = 'tg://proxy?server=proxy.example.com&port=443&secret=0123456789abcdef0123456789abcdef';
function endpoint(input: string): RegExpMatchArray | null {
  return input.match(/^(?:tg:(?:\/\/)?|(?:https?:\/\/)?(?:t\.me|telegram\.me|telegram\.dog)\/)(socks|proxy)\/?\?([^#]*)$/i);
}
export function isProxyLink(input: string): boolean {
  return input.length <= 2048 && !/[\u0000-\u0020\u007f-\u009f\\]/.test(input.trim()) && !!endpoint(input.trim());
}
function hexSecret(value: string): string {
  if (/^[0-9a-fA-F]+$/.test(value) && value.length % 2 === 0) return value;
  // TDLib accepts base64/url-base64 link secrets. Decode once to the hexadecimal API form.
  const encoded = value.replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length > 268 || encoded.length % 4 === 1) throw new Error('代理密钥格式无效');
  const raw = encoded.replace(/=+$/, '');
  const padding = encoded.length - raw.length;
  if (padding && (encoded.length % 4 || padding !== (4 - raw.length % 4) % 4)) throw new Error('代理密钥格式无效');
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let accumulator = 0, bits = 0, hex = '';
  for (const char of raw) {
    accumulator = (accumulator << 6) | alphabet.indexOf(char); bits += 6;
    if (bits >= 8) { bits -= 8; const byte = (accumulator >> bits) & 255; hex += byte.toString(16).padStart(2, '0'); }
    accumulator &= (1 << bits) - 1;
  }
  if (accumulator) throw new Error('代理密钥格式无效');
  return hex;
}
export function parseProxyLink(input: string): ProxyDraft {
  const link = input.trim();
  if (link.length > 2048 || /[\u0000-\u0020\u007f-\u009f\\]/.test(link)) throw new Error('请输入有效的 Telegram 代理链接');
  const match = endpoint(link);
  if (!match) throw new Error('仅支持 Telegram SOCKS5 或 MTProto 代理链接');
  const kind = match[1].toLowerCase() === 'socks' ? 'socks5' : 'mtproto';
  const allowed = kind === 'socks5' ? ['server', 'port', 'user', 'pass'] : ['server', 'port', 'secret'];
  const params = new Map<string, string>();
  for (const item of match[2].split('&')) {
    const separator = item.indexOf('=');
    if (separator <= 0) throw new Error('代理链接参数不完整');
    let key = '', value = '';
    try { key = decodeURIComponent(item.slice(0, separator)); value = decodeURIComponent(item.slice(separator + 1).replace(/\+/g, ' ')); }
    catch (_) { throw new Error('代理链接编码无效'); }
    if (!allowed.includes(key) || params.has(key)) throw new Error('代理链接包含重复或不支持的参数');
    params.set(key, value);
  }
  const port = params.get('port') || '';
  if (!/^\d{1,5}$/.test(port)) throw new Error('代理链接端口无效');
  const draft = emptyProxyDraft(); draft.kind = kind; draft.server = params.get('server') || ''; draft.port = Number(port);
  draft.username = params.get('user') || ''; draft.password = params.get('pass') || '';
  if (kind === 'mtproto') draft.secret = hexSecret(params.get('secret') || '');
  // Do not silently trim encoded spaces in a host; they signal a malformed link.
  if (draft.server !== draft.server.trim()) throw new Error('代理服务器地址无效');
  proxyObject(draft);
  return draft;
}
