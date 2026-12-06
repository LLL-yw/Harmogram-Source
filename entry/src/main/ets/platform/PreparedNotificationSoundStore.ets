import { common, contextConstant } from '@kit.AbilityKit';
import { deviceInfo, BusinessError } from '@kit.BasicServicesKit';
import { fileIo as fs } from '@kit.CoreFileKit';
import { util } from '@kit.ArkTS';
import { PreparedSoundStorage, PreparedSoundAsset } from '../core/PreparedNotificationSounds';
import { validateNotificationPcmWav } from '../core/NotificationPcmWav';

interface NativePreparedSound {
  directory: string;
  directoryInode?: bigint;
  file?: fs.File;
  fileInode?: bigint;
  bytes: number;
  ready: boolean;
  uncertainClose: boolean;
  fileRemoved: boolean;
}

// No shared TDLib paths, no playback, and no file work until explicit create.
// New, atomically-created random directories avoid overwriting an old asset;
// the pinned SDK has no OpenMode.EXCL constant.
export class NativePreparedNotificationSoundStore implements PreparedSoundStorage {
  private context: common.UIAbilityContext;
  private root: string = '';
  private owned: Map<string, NativePreparedSound> = new Map<string, NativePreparedSound>();
  private used: Set<string> = new Set<string>();
  constructor(context: common.UIAbilityContext) { this.context = context; }
  supported(): boolean { return deviceInfo.sdkApiVersion >= 18; }
  private async rootDirectory(): Promise<string> {
    if (!this.supported()) throw new Error();
    if (!this.root) {
      const context = this.context.createAreaModeContext(contextConstant.AreaMode.EL1);
      const base = context.filesDir, stat = await fs.lstat(base);
      if (!base.startsWith('/') || base.endsWith('/') || stat.isSymbolicLink() || !stat.isDirectory()) throw new Error();
      const root = `${base}/harmogram-notification-sounds-v1`;
      try { await fs.mkdir(root); } catch (error) { if ((error as BusinessError).code !== 13900015) throw new Error(); }
      this.root = root;
    }
    const stat = await fs.lstat(this.root);
    if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error();
    return this.root;
  }
  async create(bytes: Uint8Array): Promise<PreparedSoundAsset> {
    const wav = validateNotificationPcmWav(bytes, 16777216, 600000);
    if (!wav || this.owned.size >= 16 || this.used.size >= 1000) throw new Error('声音准备暂不可用');
    const root = await this.rootDirectory();
    if ((await fs.listFile(root, { recursion: false, listNum: 17 })).length >= 16) throw new Error('独立声音目录已满，暂不继续创建');
    const handle = util.generateRandomUUID(false).toLowerCase();
    if (this.used.has(handle)) throw new Error();
    this.used.add(handle);
    const directory = await fs.mkdtemp(`${root}/tone-XXXXXX`);
    const item: NativePreparedSound = { directory, bytes: wav.canonicalBytes.byteLength, ready: false, uncertainClose: false, fileRemoved: false };
    this.owned.set(handle, item);
    try {
      if (!directory.startsWith(`${root}/tone-`) || directory.slice(root.length + 1).includes('/')) throw new Error();
      const dirStat = await fs.lstat(directory);
      if (!dirStat.isDirectory() || dirStat.isSymbolicLink() || (await fs.listFile(directory, { recursion: false, listNum: 1 })).length) throw new Error();
      item.directoryInode = dirStat.ino;
      const file = await fs.open(`${directory}/sound.wav`, fs.OpenMode.CREATE | fs.OpenMode.WRITE_ONLY | fs.OpenMode.NOFOLLOW);
      item.file = file;
      const stat = await fs.stat(file.fd);
      if (!stat.isFile() || stat.size !== 0) throw new Error();
      item.fileInode = stat.ino;
      const buffer = wav.canonicalBytes.buffer as ArrayBuffer;
      if (await fs.write(file.fd, buffer, { length: buffer.byteLength }) !== buffer.byteLength) throw new Error();
      await fs.fsync(file.fd);
      const written = await fs.stat(file.fd);
      if (!written.isFile() || written.ino !== item.fileInode || written.size !== item.bytes) throw new Error();
      await this.close(item);
      const current = await fs.lstat(`${directory}/sound.wav`), currentDir = await fs.lstat(directory);
      if (current.isSymbolicLink() || !current.isFile() || current.ino !== item.fileInode || current.size !== item.bytes ||
        currentDir.isSymbolicLink() || !currentDir.isDirectory() || currentDir.ino !== item.directoryInode) throw new Error();
      item.ready = true;
    } catch (_) { item.ready = false; }
    return { handle, ready: item.ready, cleanupFailed: item.uncertainClose };
  }
  private async close(item: NativePreparedSound): Promise<void> {
    if (item.uncertainClose) throw new Error();
    if (!item.file) return;
    try { await fs.close(item.file); item.file = undefined; }
    catch (_) { item.uncertainClose = true; throw new Error(); }
  }
  async remove(handle: string): Promise<void> {
    const item = this.owned.get(handle);
    if (!item) throw new Error('资源拥有权无法确认');
    const root = await this.rootDirectory();
    if (!item.directory.startsWith(`${root}/tone-`) || item.directory.slice(root.length + 1).includes('/') || item.directoryInode === undefined) throw new Error();
    let directory: fs.Stat;
    try { directory = await fs.lstat(item.directory); }
    catch (error) {
      if ((error as BusinessError).code === 13900002 && item.fileRemoved && !item.file && !item.uncertainClose) { this.owned.delete(handle); return; }
      throw new Error('独立声音目录暂无法核对');
    }
    if (directory.isSymbolicLink() || !directory.isDirectory() || directory.ino !== item.directoryInode) throw new Error();
    // An uncertain close is never retried using a potentially recycled raw FD.
    // Keep the record for diagnosis; process exit is needed for this case.
    await this.close(item);
    if (!item.fileRemoved) {
      const names = await fs.listFile(item.directory, { recursion: false, listNum: 2 });
      if (names.length === 1 && names[0] === 'sound.wav') {
        const stat = await fs.lstat(`${item.directory}/sound.wav`);
        if (stat.isSymbolicLink() || !stat.isFile() || item.fileInode === undefined || stat.ino !== item.fileInode) throw new Error();
        await fs.unlink(`${item.directory}/sound.wav`);
      } else if (names.length) throw new Error();
      item.fileRemoved = true;
    }
    const current = await fs.lstat(item.directory);
    if (current.isSymbolicLink() || !current.isDirectory() || current.ino !== item.directoryInode ||
      (await fs.listFile(item.directory, { recursion: false, listNum: 1 })).length) throw new Error();
    // rmdir is recursive in this SDK: only this exact owned, checked empty
    // directory is passed. The root and unclaimed crash remnants are never removed.
    await fs.rmdir(item.directory); this.owned.delete(handle);
  }
}
