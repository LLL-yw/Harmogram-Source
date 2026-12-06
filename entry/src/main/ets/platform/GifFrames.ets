import { image } from '@kit.ImageKit';
import { fileIo as fs } from '@kit.CoreFileKit';
import { GifMetadata, GifDecodePlan, GifDecodedInfo, requireGifHeader } from '../core/GifDecodePolicy';
import { GifBatch } from '../core/GifDecodeLease';

export class NativeGifBatch implements GifBatch {
  frames: GifDecodedInfo[];
  maps: image.PixelMap[];
  private disposed: boolean = false;
  constructor(maps: image.PixelMap[], frames: GifDecodedInfo[]) { this.maps = maps; this.frames = frames; }
  async release(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true; const maps = this.maps; this.maps = []; this.frames = [];
    for (const map of maps) { try { await map.release(); } catch (_) {} }
  }
}
export class GifDecoder {
  private path: string;
  private file: fs.File | undefined;
  private source: image.ImageSource | undefined;
  constructor(path: string) { this.path = path; }
  async inspect(): Promise<GifMetadata> {
    if (!this.path.startsWith('/') || this.path.includes('\0') || this.source) throw new Error('GIF来源无效');
    const stat = await fs.stat(this.path);
    if (!stat.isFile() || !Number.isSafeInteger(stat.size) || stat.size <= 0 || stat.size > 8 * 1024 * 1024) throw new Error('GIF文件超出预览范围');
    this.file = fs.openSync(this.path, fs.OpenMode.READ_ONLY);
    this.source = image.createImageSource(this.file.fd);
    const info = await this.source.getImageInfo(), frames = await this.source.getFrameCount();
    requireGifHeader({ mime: info.mimeType, bytes: stat.size, width: info.size.width, height: info.size.height, frames });
    const delays = await this.source.getDelayTimeList();
    return { mime: info.mimeType, bytes: stat.size, width: info.size.width, height: info.size.height, frames, delays };
  }
  async decode(plan: GifDecodePlan): Promise<NativeGifBatch> {
    if (!this.source) throw new Error('GIF来源已关闭');
    const maps = await this.source.createPixelMapList({ desiredPixelFormat: image.PixelMapFormat.RGBA_8888, desiredSize: { width: plan.width, height: plan.height }, editable: false });
    try {
      const frames: GifDecodedInfo[] = [];
      for (const map of maps) { const info = await map.getImageInfo(); frames.push({ width: info.size.width, height: info.size.height, bytes: map.getPixelBytesNumber() }); }
      return new NativeGifBatch(maps, frames);
    } catch (error) { for (const map of maps) { try { await map.release(); } catch (_) {} } throw new Error('GIF帧解码失败'); }
  }
  async close(): Promise<void> {
    const source = this.source, file = this.file; this.source = undefined; this.file = undefined;
    try { if (source) await source.release(); } finally { if (file) fs.closeSync(file); }
  }
}
