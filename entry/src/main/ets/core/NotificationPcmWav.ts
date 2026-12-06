export interface NotificationSoundByteReader { read(path: string, expectedBytes: number): Promise<Uint8Array>; }
export interface NotificationAudioSummary { format: string; durationMs: number; channels: number; sampleRate: number; bytes: number; removedBytes: number; }
export interface NotificationPcmWav { summary: NotificationAudioSummary; canonicalBytes: Uint8Array; }
const rates = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];
const MAX_BYTES = 16777216;
function tag(bytes: Uint8Array, offset: number): string { return String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]); }
function putTag(bytes: Uint8Array, offset: number, value: string): void { for (let i = 0; i < 4; ++i) bytes[offset + i] = value.charCodeAt(i); }

// Narrow PCM16 subset, not a general audio decoder or an OS playback grant.
// The canonical buffer contains fmt/data only and never aliases the input.
export function validateNotificationPcmWav(input: Uint8Array, maxBytes: number, maxDurationMs: number): NotificationPcmWav | undefined {
  try {
    if (!(input instanceof Uint8Array) || !Number.isSafeInteger(maxBytes) || maxBytes < 44 || maxBytes > MAX_BYTES ||
      !Number.isSafeInteger(maxDurationMs) || maxDurationMs <= 0 || maxDurationMs > 600000 || input.byteLength < 44 || input.byteLength > maxBytes) return undefined;
    const bytes = new Uint8Array(input), view = new DataView(bytes.buffer as ArrayBuffer);
    if (tag(bytes, 0) !== 'RIFF' || tag(bytes, 8) !== 'WAVE' || view.getUint32(4, true) !== bytes.length - 8) return undefined;
    let offset = 12, chunks = 0, channels = 0, sampleRate = 0, blockAlign = 0, dataOffset = 0, dataSize = 0;
    while (offset < bytes.length) {
      if (++chunks > 128 || offset + 8 > bytes.length) return undefined;
      const kind = tag(bytes, offset), size = view.getUint32(offset + 4, true), start = offset + 8, end = start + size, next = end + size % 2;
      if (end > bytes.length || next > bytes.length) return undefined;
      if (kind === 'fmt ') {
        if (channels || dataOffset || size !== 16 && size !== 18 || view.getUint16(start, true) !== 1) return undefined;
        if (size === 18 && view.getUint16(start + 16, true) !== 0) return undefined;
        channels = view.getUint16(start + 2, true); sampleRate = view.getUint32(start + 4, true); blockAlign = view.getUint16(start + 12, true);
        if (channels !== 1 && channels !== 2 || !rates.includes(sampleRate) || view.getUint16(start + 14, true) !== 16 || blockAlign !== channels * 2 || view.getUint32(start + 8, true) !== sampleRate * blockAlign) return undefined;
      } else if (kind === 'data') {
        if (!channels || dataOffset || !size || size % blockAlign) return undefined;
        dataOffset = start; dataSize = size;
      }
      offset = next;
    }
    if (offset !== bytes.length || !dataOffset || !channels) return undefined;
    const frames = dataSize / blockAlign;
    if (frames * 1000 > maxDurationMs * sampleRate) return undefined;
    const output = new Uint8Array(44 + dataSize), header = new DataView(output.buffer as ArrayBuffer);
    putTag(output, 0, 'RIFF'); header.setUint32(4, output.length - 8, true); putTag(output, 8, 'WAVE'); putTag(output, 12, 'fmt ');
    header.setUint32(16, 16, true); header.setUint16(20, 1, true); header.setUint16(22, channels, true); header.setUint32(24, sampleRate, true);
    header.setUint32(28, sampleRate * blockAlign, true); header.setUint16(32, blockAlign, true); header.setUint16(34, 16, true);
    putTag(output, 36, 'data'); header.setUint32(40, dataSize, true); output.set(bytes.subarray(dataOffset, dataOffset + dataSize), 44);
    return { summary: { format: 'PCM16 WAV', durationMs: Math.ceil(frames * 1000 / sampleRate), channels, sampleRate, bytes: output.length, removedBytes: bytes.length - output.length }, canonicalBytes: output };
  } catch (_) { return undefined; }
}

// Lexical policy only. The platform additionally rejects symbolic links and
// compares the leaf identity with the opened regular-file descriptor.
export function notificationSoundReadPaths(root: string, path: string): string[] | undefined {
  const safe = (value: string): boolean => typeof value === 'string' && value.startsWith('/') && !value.endsWith('/') && value.length <= 4096 &&
    !/[\u0000-\u001f\u007f\\%]/.test(value) && !value.includes('//') && value.split('/').slice(1).every(part => !!part && part !== '.' && part !== '..');
  const base = typeof root === 'string' && root.endsWith('/') ? root.slice(0, -1) : root;
  if (!safe(base) || !safe(path) || !path.startsWith(base + '/')) return undefined;
  const parts = path.slice(base.length + 1).split('/'); if (parts.length > 16) return undefined;
  const result = [base]; let current = base;
  for (const part of parts) { current += '/' + part; result.push(current); }
  return result;
}
