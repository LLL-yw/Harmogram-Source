import { fileIo as fs } from '@kit.CoreFileKit';
import { NotificationSoundByteReader, notificationSoundReadPaths } from '../core/NotificationPcmWav';

export class NativeNotificationSoundByteReader implements NotificationSoundByteReader {
  private root: string;
  constructor(root: string) { this.root = root; }
  read(path: string, expectedBytes: number): Promise<Uint8Array> {
    return this.readBounded(path, expectedBytes).catch(() => { throw new Error('当前声音缓存文件暂无法完整读取'); });
  }
  private identity(stat: fs.Stat): string { return `${stat.ino}:${stat.size}:${stat.mtimeNs === undefined ? stat.mtime : stat.mtimeNs}`; }
  private async readBounded(path: string, expectedBytes: number): Promise<Uint8Array> {
    const paths = notificationSoundReadPaths(this.root, path);
    if (!paths || !Number.isSafeInteger(expectedBytes) || expectedBytes < 44 || expectedBytes > 16777216) throw new Error();
    let leaf: string = '';
    for (let i = 0; i < paths.length; ++i) {
      const stat = await fs.lstat(paths[i]);
      if (stat.isSymbolicLink()) throw new Error();
      if (i < paths.length - 1) { if (!stat.isDirectory()) throw new Error(); }
      else { if (!stat.isFile() || stat.size !== expectedBytes) throw new Error(); leaf = this.identity(stat); }
    }
    const file = await fs.open(path, fs.OpenMode.READ_ONLY | fs.OpenMode.NOFOLLOW);
    try {
      const before = await fs.stat(file.fd);
      if (!before.isFile() || before.size !== expectedBytes || this.identity(before) !== leaf) throw new Error();
      const buffer = new ArrayBuffer(expectedBytes), count = await fs.read(file.fd, buffer, { length: expectedBytes });
      if (count !== expectedBytes) throw new Error();
      const after = await fs.stat(file.fd), current = await fs.lstat(path);
      if (!after.isFile() || current.isSymbolicLink() || !current.isFile() || this.identity(after) !== leaf || this.identity(current) !== leaf) throw new Error();
      return new Uint8Array(buffer);
    } finally { await fs.close(file); }
  }
}
