// TDLib JSON bytes are base64; voice waveforms contain packed 5-bit samples.
// Cross-byte sample order follows Telegram Android's SeekBarWaveform representation.
export function decodeVoiceWaveform(input: unknown): number[] {
  if (typeof input !== 'string' || !input || input.length > 256 || !/^[A-Za-z0-9+/]*={0,2}$/.test(input)) return [];
  const text = input.replace(/=+$/, ''), padding = input.length - text.length;
  if (text.length % 4 === 1 || padding && (input.length % 4 !== 0 || padding !== (4 - text.length % 4) % 4)) return [];
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', bytes: number[] = [];
  let buffer = 0, bits = 0;
  for (let index = 0; index < text.length; ++index) {
    buffer = (buffer << 6) | alphabet.indexOf(text[index]); bits += 6;
    if (bits >= 8) { bits -= 8; bytes.push((buffer >>> bits) & 255); buffer &= (1 << bits) - 1; }
  }
  if (buffer !== 0) return [];
  const samples: number[] = [];
  for (let bit = 0; bit + 5 <= bytes.length * 8; bit += 5) {
    const index = Math.floor(bit / 8), shift = bit % 8, available = 8 - shift;
    const first = (bytes[index] >>> shift) & ((1 << Math.min(5, available)) - 1);
    samples.push(available >= 5 ? first : (first << (5 - available)) | (bytes[index + 1] & ((1 << (5 - available)) - 1)));
  }
  return samples;
}
export function voiceWaveformBars(samples: readonly number[], count: number = 40): number[] {
  if (!Number.isInteger(count) || count < 1 || count > 60 || samples.length > 400 || samples.some(value => !Number.isInteger(value) || value < 0 || value > 31)) return [];
  if (samples.length <= count) return samples.slice();
  return Array.from({ length: count }, (_, index) => Math.max(...samples.slice(Math.floor(index * samples.length / count), Math.floor((index + 1) * samples.length / count))));
}

// Match the cross-byte fragment order used by Telegram's 5-bit waveform reader.
// Whole groups of eight samples avoid ambiguous trailing sample padding.
export function encodeVoiceWaveform(samples: readonly number[]): string {
  if (!samples.length || samples.length > 304 || samples.length % 8 || samples.some(value => !Number.isInteger(value) || value < 0 || value > 31)) return '';
  const bytes = Array<number>(samples.length * 5 / 8).fill(0);
  samples.forEach((value, index) => {
    const bit = index * 5, offset = Math.floor(bit / 8), shift = bit % 8, available = 8 - shift;
    if (available >= 5) bytes[offset] |= value << shift;
    else { const tail = 5 - available; bytes[offset] |= (value >>> tail) << shift; bytes[offset + 1] |= value & ((1 << tail) - 1); }
  });
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; let encoded = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const value = (bytes[index] << 16) | ((bytes[index + 1] || 0) << 8) | (bytes[index + 2] || 0);
    encoded += alphabet[(value >>> 18) & 63] + alphabet[(value >>> 12) & 63] + (index + 1 < bytes.length ? alphabet[(value >>> 6) & 63] : '=') + (index + 2 < bytes.length ? alphabet[value & 63] : '=');
  }
  return encoded;
}
