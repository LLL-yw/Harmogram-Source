import { normalizeWebMessageUrl } from './MessageUrl';
import { displayUserText } from './UserIdentity';
export interface MessageWebPreview { url: string; host: string; siteName: string; title: string; description: string; author: string; kind: string; aboveText: boolean; }
function object(value: unknown): { [key: string]: unknown } { return value && typeof value === 'object' && !Array.isArray(value) ? value as { [key: string]: unknown } : {}; }
// Only server-supplied text metadata. Never fetch a URL, embed HTML/players,
// trust display_url, or let skip_confirmation bypass the existing link review.
export function decodeMessageWebPreview(value: unknown): MessageWebPreview | undefined {
  const preview = object(value);
  if (preview['@type'] !== 'linkPreview' || typeof preview.url !== 'string') return undefined;
  try {
    const target = normalizeWebMessageUrl(preview.url, false), description = object(preview.description), type = object(preview.type)['@type'];
    return { url: target.url, host: target.host, siteName: displayUserText(preview.site_name, 80), title: displayUserText(preview.title, 192),
      description: description['@type'] === 'formattedText' ? displayUserText(description.text, 512) : '', author: displayUserText(preview.author, 80),
      kind: typeof type === 'string' && /^linkPreviewType[A-Za-z]{1,80}$/.test(type) ? type : '', aboveText: preview.show_above_text === true };
  } catch (_) { return undefined; }
}
