// Device-local 24-hour presentation; never used to decide scheduling or permissions.
export function scheduledDateText(timestamp: number, offsetMinutes?: number): string {
  if (typeof timestamp !== 'number' || !Number.isInteger(timestamp) || timestamp <= 0 || timestamp > 2147483647) return '时间暂无法确认';
  const offset = offsetMinutes === undefined ? new Date(timestamp * 1000).getTimezoneOffset() : offsetMinutes;
  if (typeof offset !== 'number' || !Number.isInteger(offset) || Math.abs(offset) > 840) return '时间暂无法确认';
  const local = new Date((timestamp - offset * 60) * 1000), pad = (value: number): string => String(value).padStart(2, '0');
  return `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())} ${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}`;
}
export function scheduledRepeatText(period: number): string {
  if (period === 0) return '';
  if (period === 60) return '每分钟（测试周期）'; if (period === 300) return '每5分钟（测试周期）';
  if (period === 86400) return '每天'; if (period === 604800) return '每周'; if (period === 1209600) return '每两周';
  if (period === 2592000) return '每30天'; if (period === 7862400) return '每91天'; if (period === 15724800) return '每182天';
  if (period === 31536000) return '每365天'; return '';
}
