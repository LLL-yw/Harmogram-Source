import { nonzeroInt64 } from './Int64';
export interface UserIdentity { verified: boolean; scam: boolean; fake: boolean; thirdParty: boolean; premium: boolean; support: boolean; unavailable: boolean; }
export interface UserPresence { kind: string; until: number; at: number; hiddenByMyPrivacy: boolean; }
function object(value: unknown): { [key: string]: unknown } { return value && typeof value === 'object' && !Array.isArray(value) ? value as { [key: string]: unknown } : {}; }
function timestamp(value: unknown): number { return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 2147483647 ? value : 0; }
export function displayUserText(value: unknown, limit: number = 128): string {
  return typeof value === 'string' ? Array.from(value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').trim()).slice(0, limit).join('') : '';
}
export function avatarInitial(name: string): string { return Array.from(name.trim())[0] || '人'; }
export function decodeUserIdentity(value: unknown): UserIdentity {
  const user = object(value), verification = object(user.verification_status), valid = user['@type'] === 'user' && verification['@type'] === 'verificationStatus';
  const type = object(user.type)['@type'], known = ['userTypeRegular', 'userTypeBot'].includes(String(type));
  return { verified: valid && known && verification.is_verified === true, scam: valid && verification.is_scam === true, fake: valid && verification.is_fake === true,
    thirdParty: valid && known && !!nonzeroInt64(verification.bot_verification_icon_custom_emoji_id), premium: user['@type'] === 'user' && known && user.is_premium === true,
    support: user['@type'] === 'user' && known && user.is_support === true, unavailable: user['@type'] === 'user' && !known && type !== 'userTypeDeleted' };
}
export function decodeUserPresence(value: unknown): UserPresence {
  const status = object(value), type = status['@type'];
  const kind = type === 'userStatusOnline' ? 'online' : type === 'userStatusOffline' ? 'offline' : type === 'userStatusRecently' ? 'recently' :
    type === 'userStatusLastWeek' ? 'week' : type === 'userStatusLastMonth' ? 'month' : type === 'userStatusEmpty' ? 'hidden' : 'unknown';
  return { kind, until: kind === 'online' ? timestamp(status.expires) : 0, at: kind === 'offline' ? timestamp(status.was_online) : 0,
    hiddenByMyPrivacy: ['recently', 'week', 'month'].includes(kind) && status.by_my_privacy_settings === true };
}
export function userPresenceLabel(presence: UserPresence, nowSeconds: number): string {
  if (presence.kind === 'online') return presence.until > nowSeconds ? '在线' : '在线状态待更新';
  if (presence.kind === 'offline') return presence.at > 0 && presence.at <= nowSeconds ? '最近上线' : '上线时间待更新';
  return presence.kind === 'recently' ? '最近在线' : presence.kind === 'week' ? '一周内在线' : presence.kind === 'month' ? '一月内在线' : presence.kind === 'hidden' ? '上线时间不可见' : '上线状态暂不可用';
}
export function birthdateLabel(value: unknown): string {
  const birth = object(value), day = birth.day, month = birth.month, year = birth.year;
  if (birth['@type'] !== 'birthdate' || typeof day !== 'number' || typeof month !== 'number' || typeof year !== 'number' ||
    !Number.isInteger(day) || !Number.isInteger(month) || !Number.isInteger(year) || month < 1 || month > 12 || year < 0 || year > 9999) return '';
  const leap = year === 0 || year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0), days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day < 1 || day > days[month - 1]) return '';
  return year ? `${year} 年 ${month} 月 ${day} 日` : `${month} 月 ${day} 日`;
}
export function thirdPartyVerification(userValue: unknown, infoValue: unknown): { botUserId: number; description: string } | undefined {
  const user = object(userValue), verification = object(user.verification_status), info = object(infoValue), bot = object(info.bot_verification);
  const icon = nonzeroInt64(verification.bot_verification_icon_custom_emoji_id), actual = nonzeroInt64(bot.icon_custom_emoji_id), botId = bot.bot_user_id;
  if (!decodeUserIdentity(userValue).thirdParty || info['@type'] !== 'userFullInfo' || bot['@type'] !== 'botVerification' || icon !== actual || typeof botId !== 'number' || !Number.isSafeInteger(botId) || botId <= 0) return undefined;
  return { botUserId: botId, description: displayUserText(object(bot.custom_description).text, 512) };
}
