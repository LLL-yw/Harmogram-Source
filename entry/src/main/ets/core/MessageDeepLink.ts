import { normalizeTelegramLink } from './SocialModels';

export interface MessageLinkRequest { url: string; signature: string; owner: string; post: string; thread: string; special: boolean; topicCompatible: boolean; timedCompatible: boolean; mediaTimestamp: number; }
const reserved = ['login', 'oauth', 'proxy', 'socks', 'share', 'iv', 'invoice', 'contact', 'joinchat', 's', 'c', 'm', 'addstickers', 'addemoji', 'addlist', 'boost', 'giftcode', 'setlanguage', 'confirmphone', 'bg', 'nft'];
const invalid = '此消息链接暂不支持';
function positive(value: string, max: number): string {
  if (!/^[1-9]\d{0,15}$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > max) throw new Error(invalid);
  return value;
}
export function messageMediaTimestamp(value: string): number {
  if (typeof value !== 'string') throw new Error(invalid);
  let seconds: number;
  if (/^\d{1,10}$/.test(value)) seconds = Number(value);
  else {
    const clock = /^(\d{1,8}):(\d{1,2})$/.exec(value);
    const units = /^(?:(\d{1,8})h)?(?:(\d{1,2})m)?(?:(\d{1,2})s)?$/i.exec(value);
    if (clock && Number(clock[2]) < 60) seconds = Number(clock[1]) * 60 + Number(clock[2]);
    else if (units && (units[1] !== undefined || units[2] !== undefined || units[3] !== undefined)) seconds = Number(units[1] || 0) * 3600 + Number(units[2] || 0) * 60 + Number(units[3] || 0);
    else throw new Error(invalid);
  }
  // Fixed TDLib LinkManager rejects media timestamps larger than 10,000,000.
  if (!Number.isSafeInteger(seconds) || seconds < 0 || seconds > 10000000) throw new Error(invalid);
  return seconds;
}
export function parseMessageDeepLink(input: string): MessageLinkRequest {
  try {
    let url = normalizeTelegramLink(input);
    if (/[\s\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f#\\]/.test(url)) throw new Error(invalid);
    const web = /^https?:\/\/(?:t\.me|telegram\.me|telegram\.dog)\/([^?]+)(?:\?(.*))?$/i.exec(url);
    const tg = /^tg:(?:\/\/)?(resolve|privatepost)\?(.*)$/i.exec(url);
    if (!web && !tg) throw new Error(invalid);
    const fields = new Map<string, string>();
    const query = web ? web[2] || '' : tg![2];
    for (const pair of query ? query.split('&') : []) {
      const separator = pair.indexOf('='), key = decodeURIComponent(separator < 0 ? pair : pair.slice(0, separator));
      const value = decodeURIComponent(separator < 0 ? '' : pair.slice(separator + 1));
      if (!key || fields.has(key) || /[\s\u0000-\u001f\u007f-\u009f\\]/.test(key + value)) throw new Error(invalid);
      fields.set(key, value);
    }
    let owner = '', post = '', thread = '';
    if (web) {
      const path = web[1].split('/');
      if (path[0] === 'c') { if (path.length !== 3 && path.length !== 4) throw new Error(invalid); owner = `c:${positive(path[1], Number.MAX_SAFE_INTEGER)}`; }
      else { if (path.length !== 2 && path.length !== 3 || !/^[A-Za-z0-9_]{1,64}$/.test(path[0]) || reserved.includes(path[0].toLowerCase())) throw new Error(invalid); owner = `u:${path[0].toLowerCase()}`; }
      post = positive(path[path.length - 1], 2147483647);
      if (path.length === (path[0] === 'c' ? 4 : 3)) thread = positive(path[path.length - 2], 2147483647);
    } else {
      if (tg![1].toLowerCase() === 'resolve') {
        const username = fields.get('domain') || '';
        if (!/^[A-Za-z0-9_]{1,64}$/.test(username) || reserved.includes(username.toLowerCase())) throw new Error(invalid);
        owner = `u:${username.toLowerCase()}`; fields.delete('domain');
      } else { owner = `c:${positive(fields.get('channel') || '', Number.MAX_SAFE_INTEGER)}`; fields.delete('channel'); }
      post = positive(fields.get('post') || '', 2147483647); fields.delete('post');
    }
    for (const [key, value] of fields) {
      if (['thread', 'comment', 'task'].includes(key)) positive(value, 2147483647);
      else if (key === 't') fields.set('t', `${messageMediaTimestamp(value)}`);
      else if (key === 'single') { if (value !== '' && value !== '1') throw new Error(invalid); }
      else if (key === 'option') { if (!/^[A-Za-z0-9_-]{1,64}$/.test(value)) throw new Error(invalid); }
      else throw new Error(invalid);
    }
    if (thread && fields.has('thread')) throw new Error(invalid);
    thread = thread || fields.get('thread') || '';
    if (fields.has('t')) {
      // Canonical seconds also bridge colon syntax to this pinned TDLib parser,
      // which natively understands unit suffixes but does not parse colons.
      const canonical = query.split('&').map(pair => decodeURIComponent(pair.split('=')[0]) === 't' ? `t=${fields.get('t')}` : pair).join('&');
      url = `${url.substring(0, url.indexOf('?') + 1)}${canonical}`;
    }
    return { url, owner, post, thread, special: !!thread || Array.from(fields.keys()).some(key => key !== 'single'), topicCompatible: Array.from(fields.keys()).every(key => key === 'thread' || key === 'single'), timedCompatible: !thread && fields.has('t') && Array.from(fields.keys()).every(key => key === 't' || key === 'single'), mediaTimestamp: Number(fields.get('t') || 0), signature: JSON.stringify([owner, post, thread, fields.get('comment') || '', fields.get('t') || '', fields.has('single'), fields.get('task') || '', fields.get('option') || '']) };
  } catch (_) { throw new Error(invalid); }
}
export function isMessageDeepLink(input: string): boolean { try { parseMessageDeepLink(input); return true; } catch (_) { return false; } }
