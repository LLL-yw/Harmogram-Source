import { fileIo as fs } from '@kit.CoreFileKit';
import { image } from '@kit.ImageKit';
import { EphemeralPhoto, PrivatePhotoPort } from '../core/EphemeralPhotos';
import { notificationSoundReadPaths } from '../core/NotificationPcmWav';

// No URI, album export, temp copy, ImageSource or file descriptor is exposed to the page.
export class NativePrivatePhoto implements PrivatePhotoPort {
  private root: string;
  private pixels: image.PixelMap | undefined;
  private source: image.ImageSource | undefined;
  private bytes: Uint8Array | undefined;
  private file: fs.File | undefined;
  private closeUncertain: boolean = false;
  private hidden: boolean = true;
  constructor(root: string) { this.root = root; }
  frame(): image.PixelMap | undefined { return this.hidden ? undefined : this.pixels; }
  private identity(stat: fs.Stat): string { return `${stat.ino}:${stat.size}:${stat.mtimeNs === undefined ? stat.mtime : stat.mtimeNs}`; }
  private async read(path: string, expected: number): Promise<Uint8Array> {
    const paths = notificationSoundReadPaths(this.root, path);
    if (!paths || expected < 44 || expected > 10485760 || !Number.isSafeInteger(expected)) throw new Error('受限图片路径无效');
    let identity = '';
    for (let index = 0; index < paths.length; ++index) {
      const stat = await fs.lstat(paths[index]);
      if (stat.isSymbolicLink() || (index < paths.length - 1 ? !stat.isDirectory() : !stat.isFile() || stat.size !== expected)) throw new Error('受限图片路径不是独立文件');
      if (index === paths.length - 1) identity = this.identity(stat);
    }
    const file = await fs.open(path, fs.OpenMode.READ_ONLY | fs.OpenMode.NOFOLLOW); this.file = file;
    try {
      const before = await fs.stat(file.fd);
      if (!before.isFile() || this.identity(before) !== identity) throw new Error('受限图片文件已变化');
      const buffer = new ArrayBuffer(expected); this.bytes = new Uint8Array(buffer);
      if (await fs.read(file.fd, buffer, { length: expected }) !== expected) throw new Error('受限图片读取不完整');
      const after = await fs.stat(file.fd), current = await fs.lstat(path);
      if (!after.isFile() || !current.isFile() || current.isSymbolicLink() || this.identity(after) !== identity || this.identity(current) !== identity) throw new Error('受限图片读取期间已变化');
      return this.bytes;
    } finally {
      try { await fs.close(file); this.file = undefined; }
      catch (_) { this.closeUncertain = true; throw new Error('原生文件关闭未确认，不能重用句柄'); }
    }
  }
  async prepare(path: string, photo: EphemeralPhoto): Promise<void> {
    if (this.pixels || this.source || this.file || this.bytes || this.closeUncertain) throw new Error('上次图片资源尚未释放');
    const bytes = await this.read(path, photo.bytes);
    this.source = image.createImageSource(bytes.buffer);
    const info = await this.source.getImageInfo();
    if (info.size.width !== photo.width || info.size.height !== photo.height || info.size.width * info.size.height > 16000000) throw new Error('图片尺寸与消息不一致');
    this.pixels = await this.source.createPixelMap({ editable: false });
    await this.source.release(); this.source = undefined;
    bytes.fill(0); this.bytes = undefined; this.hidden = true;
  }
  show(): void { if (!this.pixels || this.source || this.file || this.closeUncertain) throw new Error('图片资源未就绪'); this.hidden = false; }
  hide(): void { this.hidden = true; }
  async release(): Promise<void> {
    this.hide();
    if (this.pixels) { await this.pixels.release(); this.pixels = undefined; }
    if (this.source) { await this.source.release(); this.source = undefined; }
    this.bytes?.fill(0); this.bytes = undefined;
    if (this.file || this.closeUncertain) throw new Error('文件关闭结果不明，需重新启动后检查，不能再次关闭可能已重用的句柄');
  }
}
