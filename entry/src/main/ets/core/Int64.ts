// TDLib JSON int64 values are decimal strings. Never round through Number.
export function nonzeroInt64(value: unknown): string {
  const id = typeof value === 'string' ? value : typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : '';
  if (!/^-?[1-9]\d{0,18}$/.test(id)) return '';
  const absolute = id.startsWith('-') ? id.slice(1) : id, limit = id.startsWith('-') ? '9223372036854775808' : '9223372036854775807';
  return absolute.length < limit.length || absolute.length === limit.length && absolute <= limit ? id : '';
}
export function int64(value: unknown): string { return value === 0 || value === '0' ? '0' : nonzeroInt64(value); }
