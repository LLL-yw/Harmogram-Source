export interface GroupIdentity { verified: boolean; scam: boolean; fake: boolean; }
function object(value: unknown): { [key: string]: unknown } { return value && typeof value === 'object' && !Array.isArray(value) ? value as { [key: string]: unknown } : {}; }
export function decodeGroupIdentity(value: unknown, expectedId: number, kind: string): GroupIdentity {
  const group = object(value), status = object(group.verification_status);
  const valid = ['supergroup', 'channel'].includes(kind) && Number.isSafeInteger(expectedId) && expectedId > 0 && group.id === expectedId &&
    group['@type'] === 'supergroup' && group.is_channel === (kind === 'channel') && status['@type'] === 'verificationStatus';
  const scam = valid && status.is_scam === true, fake = valid && status.is_fake === true;
  return { verified: valid && status.is_verified === true && !scam && !fake, scam, fake };
}
