import type { TdObject } from './Models';
import { decodeVoiceWaveform } from './VoiceWaveform';

export interface OutgoingAttachment {
  id: string; kind: string; path: string; fileName: string; size: number;
  width: number; height: number; duration: number; mimeType: string;
  waveform?: string;
  selfDestruct?: number; // -1: one view; 1..60: seconds; undefined: ordinary attachment.
}
export interface AttachmentStorage {
  release(file: OutgoingAttachment): Promise<void>;
  protect?(file: OutgoingAttachment): Promise<void>;
  verify?(file: OutgoingAttachment): Promise<string>;
}
export const MAX_ATTACHMENT_BYTES = 256 * 1024 * 1024;
export function validateAttachment(file: OutgoingAttachment): void {
  if (file.selfDestruct !== undefined && (!Number.isInteger(file.selfDestruct) || file.selfDestruct !== -1 && (file.selfDestruct < 1 || file.selfDestruct > 60) ||
    !['photo', 'video', 'voice'].includes(file.kind) || file.kind === 'video' && (file.size > 134217728 || file.duration > 600 || file.width * file.height > 16000000) ||
    file.kind === 'photo' && file.width * file.height > 16000000)) throw new Error('此附件不支持所选的一次性或定时发送方式');
  if (!file.id || !['photo', 'video', 'document', 'voice'].includes(file.kind) || !file.path.startsWith('/') ||
      /[\u0000-\u001f]/.test(file.path) || file.path.split('/').includes('..') || !file.fileName || /[\\/\u0000-\u001f]/.test(file.fileName)) throw new Error('附件信息无效');
  if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > MAX_ATTACHMENT_BYTES) throw new Error('当前版本支持 1 字节至 256 MiB 的附件');
  if (file.kind === 'photo') {
    if (file.mimeType !== 'image/jpeg' || file.size > 10 * 1024 * 1024 || !Number.isInteger(file.width) || !Number.isInteger(file.height) ||
      file.width <= 0 || file.height <= 0 || file.width + file.height > 10000 || Math.max(file.width / file.height, file.height / file.width) > 20) {
      throw new Error('图片尺寸或大小不适合照片发送，请按文件发送');
    }
  }
  if (file.kind === 'video' && (file.mimeType !== 'video/mp4; codecs=avc1' || !Number.isInteger(file.width) || !Number.isInteger(file.height) ||
      file.width <= 0 || file.height <= 0 || file.width > 16384 || file.height > 16384 || !Number.isInteger(file.duration) || file.duration <= 0 || file.duration > 2147483647)) {
    throw new Error('目前视频发送支持 H.264 MP4，请将其他编码按文件发送');
  }
  if (file.kind === 'voice' && (file.mimeType !== 'audio/mp4; codecs=mp4a.40.2' || !Number.isInteger(file.duration) || file.duration < 1 || file.duration > 600 ||
    file.size > 8 * 1024 * 1024 || file.waveform !== undefined && file.waveform !== '' && !decodeVoiceWaveform(file.waveform).length)) {
    throw new Error('语音附件格式或时长无效');
  }
}
export function attachmentContent(file: OutgoingAttachment, caption: string, entities: TdObject[]): TdObject {
  const local: TdObject = { '@type': 'inputFileLocal', path: file.path };
  const formatted: TdObject = { '@type': 'formattedText', text: caption, entities };
  const expiry: TdObject | null = file.selfDestruct === undefined ? null : file.selfDestruct === -1 ? { '@type': 'messageSelfDestructTypeImmediately' } : { '@type': 'messageSelfDestructTypeTimer', self_destruct_time: file.selfDestruct };
  if (file.kind === 'photo') return { '@type': 'inputMessagePhoto', photo: { '@type': 'inputPhoto', photo: local, thumbnail: null,
    video: null, added_sticker_file_ids: [], width: file.width, height: file.height }, caption: formatted,
    show_caption_above_media: false, self_destruct_type: expiry, has_spoiler: false };
  if (file.kind === 'video') return { '@type': 'inputMessageVideo', video: { '@type': 'inputVideo', video: local, thumbnail: null,
    cover: null, start_timestamp: 0, added_sticker_file_ids: [], duration: file.duration, width: file.width, height: file.height,
    supports_streaming: false }, caption: formatted, show_caption_above_media: false, self_destruct_type: expiry, has_spoiler: false };
  if (file.kind === 'voice') return { '@type': 'inputMessageVoiceNote', voice_note: { '@type': 'inputVoiceNote', voice_note: local,
    duration: file.duration, waveform: file.waveform || '' }, caption: formatted, self_destruct_type: expiry };
  return { '@type': 'inputMessageDocument', document: { '@type': 'inputDocument', document: local, thumbnail: null,
    disable_content_type_detection: true }, caption: formatted };
}
