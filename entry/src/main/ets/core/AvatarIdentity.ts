import type { UserSummary } from './SocialModels';

export interface AvatarIdentity { kind: string; symbol: string; label: string; }
// These flags have already been decoded from typed TDLib metadata. Display names,
// usernames, Premium and third-party verification never grant this blue check.
export function avatarIdentity(user: UserSummary | undefined): AvatarIdentity {
  if (!user || !Number.isSafeInteger(user.id) || user.id <= 0) return { kind: '', symbol: '', label: '' };
  if (user.scam === true || user.fake === true) {
    return { kind: 'warning', symbol: '!', label: user.scam === true && user.fake === true ? 'Telegram 标记：诈骗、假冒' :
      user.scam === true ? 'Telegram 标记：诈骗' : 'Telegram 标记：假冒' };
  }
  if (user.verified === true && user.unavailable !== true && user.deleted !== true) {
    return { kind: 'verified', symbol: '✓', label: 'Telegram 已认证' };
  }
  return { kind: '', symbol: '', label: '' };
}
