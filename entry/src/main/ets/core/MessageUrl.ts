export interface WebMessageUrl { url: string; host: string; hostname: string; standardPort: boolean; label: string; }
const forbidden = /[\s\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\\]/;
export function normalizeWebMessageUrl(input: string, allowBare: boolean = true): WebMessageUrl {
  const invalid = '此链接地址暂不支持';
  if (!input || input.length > 2048 || forbidden.test(input) || /%(?![0-9a-f]{2})/i.test(input)) throw new Error(invalid);
  let value = input;
  if (allowBare && (/^(?:t\.me|telegram\.me|telegram\.dog)\//i.test(value) || /^www\./i.test(value) || /^[a-z0-9][a-z0-9.-]*\.[a-z]{2,63}(?::\d+)?(?:[/?#]|$)/i.test(value))) value = `https://${value}`;
  const match = /^(https?):\/\/([^/?#]+)(.*)$/i.exec(value);
  if (!match || /[@%\[\]]/.test(match[2])) throw new Error(invalid);
  const authority = /^([a-z0-9.-]+)(?::(\d{1,5}))?$/i.exec(match[2]);
  if (!authority) throw new Error(invalid);
  const hostname = authority[1].toLowerCase(), port = authority[2] ? Number(authority[2]) : 0;
  if (hostname.length > 253 || hostname.split('.').some(part => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part)) || authority[2] && (port < 1 || port > 65535)) throw new Error(invalid);
  if (/^[\d.]+$/.test(hostname) && (hostname.split('.').length !== 4 || hostname.split('.').some(part => Number(part) > 255 || part.length > 1 && part.startsWith('0')))) throw new Error(invalid);
  const scheme = match[1].toLowerCase(), standardPort = !port || scheme === 'https' && port === 443 || scheme === 'http' && port === 80;
  const tail = match[3].startsWith('/') ? match[3] : `/${match[3]}`;
  return { url: `${scheme}://${hostname}${standardPort ? '' : `:${port}`}${tail}`, host: hostname + (standardPort ? '' : `:${port}`), hostname, standardPort, label: value };
}
