import { asObject, decodeFile } from './Models';
import type { MediaFile } from './Models';
export function chatPhotoFile(value: unknown): MediaFile | undefined {
  const photo = asObject(value), small = asObject(photo.small);
  if (photo['@type'] !== 'chatPhotoInfo' || small['@type'] !== 'file' || !Number.isSafeInteger(small.id) || Number(small.id) <= 0 || Number(small.id) > 2147483647) return undefined;
  return decodeFile(small);
}
export function canFetchChatPhoto(file: MediaFile | undefined): boolean {
  if (!file) return false;
  const bytes = Math.max(file.size, file.expectedSize);
  return Number.isInteger(file.id) && file.id > 0 && file.id <= 2147483647 && bytes > 0 && bytes <= 1024 * 1024 && file.canDownload && !file.completed && !file.downloading && !file.error;
}
