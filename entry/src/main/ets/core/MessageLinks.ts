import { asObject, numberValue, textValue } from './Models';
import type { MessageSummary } from './Models';
import { textBoundary } from './TextStyles';
import { incomingLinkKind } from './IncomingLinks';
import { isProxyLink } from './ProxyLinks';
import { normalizeWebMessageUrl } from './MessageUrl';

export interface MessageLink { url: string; label: string; host: string; kind: string; }
const invalid = '此链接地址暂不支持';
const forbidden = /[\s\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\\]/;
const telegramHosts = ['t.me', 'telegram.me', 'telegram.dog'];

export function normalizeMessageLink(input: string, label: string = ''): MessageLink {
  if (!input || input.length > 2048 || forbidden.test(input) || /%(?![0-9a-f]{2})/i.test(input)) throw new Error(invalid);
  const value = input;
  if (/^tg:/i.test(value)) {
    let kind = 'unsupported'; try { incomingLinkKind(value); kind = 'telegram'; } catch (_) {}
    return { url: value, label: label || value, host: 'Telegram', kind };
  }
  const web = normalizeWebMessageUrl(value), url = web.url;
  let kind = 'web';
  if (telegramHosts.includes(web.hostname)) { kind = 'unsupported'; if (web.standardPort) { try { incomingLinkKind(url); kind = 'telegram'; } catch (_) {} } }
  return { url, label: label || web.label, host: web.host, kind };
}

export function messageLinkLabel(link: MessageLink): string {
  if (isProxyLink(link.url)) return 'Telegram 代理链接';
  return link.kind === 'unsupported' ? '暂未支持的 Telegram 链接' : link.label;
}
export function messageLinkDisplay(link: MessageLink): string {
  if (isProxyLink(link.url)) return 'Telegram 代理链接（认证信息已隐藏）';
  return link.kind === 'unsupported' ? link.url.split('?')[0] + (link.url.includes('?') ? '（参数已隐藏）' : '') : link.url;
}

export function messageLinks(message: MessageSummary): MessageLink[] {
  const text = (message.media ? message.media.caption : message.text) || '';
  if (text.length > 65536) return [];
  const results: MessageLink[] = [], covered: number[][] = [];
  const add = (target: string, label: string): void => {
    if (results.length >= 16) return;
    try {
      const link = normalizeMessageLink(target, label.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f]/g, '').slice(0, 100));
      if (!results.some(value => value.url === link.url)) results.push(link);
    } catch (_) { /* Invalid targets never become a platform URL or a log entry. */ }
  };
  if (message.webPreview) add(message.webPreview.url, message.webPreview.title || message.webPreview.host);
  for (const entity of (message.textEntities || []).slice(0, 256)) {
    const type = asObject(entity.type), name = type['@type'], start = numberValue(entity.offset, -1), end = start + numberValue(entity.length);
    if (!['textEntityTypeUrl', 'textEntityTypeTextUrl'].includes(name) || !textBoundary(text, start) || !textBoundary(text, end) || end <= start) continue;
    covered.push([start, end]); const label = text.slice(start, end);
    add(name === 'textEntityTypeTextUrl' ? textValue(type.url) : label, label);
  }
  const matcher = /(?:https?:\/\/|tg:\/\/|(?:t\.me|telegram\.me|telegram\.dog)\/|www\.)[^\s<>"']+/gi;
  let match: RegExpExecArray | null; let inspected = 0;
  while ((match = matcher.exec(text)) && inspected++ < 64 && results.length < 16) {
    if (covered.some(range => match!.index < range[1] && match!.index + match![0].length > range[0])) continue;
    let value = match[0].replace(/[.,;!?，。；！？]+$/g, '');
    while (value.endsWith(')') && value.split(')').length > value.split('(').length) value = value.slice(0, -1);
    add(value, value);
  }
  return results;
}
