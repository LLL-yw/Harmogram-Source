import type { ChatSummary } from './Models';
import type { AvatarIdentity } from './AvatarIdentity';
import { decodeGroupIdentity } from './GroupIdentity';

export function groupAvatarIdentity(chat: ChatSummary | undefined, base: unknown): AvatarIdentity {
  const identity = decodeGroupIdentity(base, chat?.peerId || 0, chat?.kind || '');
  if (identity.scam || identity.fake) return { kind: 'warning', symbol: '!', label: identity.scam && identity.fake ?
    'Telegram 标记：诈骗、假冒' : identity.scam ? 'Telegram 标记：诈骗' : 'Telegram 标记：假冒' };
  if (identity.verified) return { kind: 'verified', symbol: '✓', label: chat?.kind === 'channel' ? 'Telegram 已认证频道' : 'Telegram 已认证群' };
  return { kind: '', symbol: '', label: '' };
}
