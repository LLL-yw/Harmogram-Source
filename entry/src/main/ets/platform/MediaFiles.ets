import { DEMO_NOTIFICATION_SOUND_FILES } from '../core/DemoNotificationSounds';
import { demoCacheName } from '../core/DemoCacheName';
import { common } from '@kit.AbilityKit';
import { fileIo as fs, fileUri, picker } from '@kit.CoreFileKit';
import { DemoFileSource, DemoFileInfo, DemoCachedFile } from '../core/DemoFileSource';
import { DEMO_VOICE } from '../core/DemoVoice';
import { DEMO_ANIMATIONS } from '../core/DemoAnimations';
import { DEMO_MEDIA } from '../core/DemoMediaCatalog';
import { DEMO_EPHEMERAL_PHOTO, DEMO_EPHEMERAL_PLAYABLES } from '../core/DemoEphemeralPhoto';
import { DEMO_CHAT_PHOTOS } from '../core/DemoChatPhotos';
import { MediaSummary } from '../core/Models';
import { AppSession } from './AppSession';
import { accountPaths } from '../core/AccountProfiles';
import { safeAttachmentName } from '../core/AttachmentRetention';

export class DemoMediaSource implements DemoFileSource {
  private context: common.UIAbilityContext;
  private outgoingDirectory: string;
  private sequence: number = 0;
  constructor(context: common.UIAbilityContext, profileId: string = 'legacy', demo: boolean = false) {
    this.context = context; this.outgoingDirectory = accountPaths(context.filesDir, context.cacheDir, profileId, demo).outgoing;
  }
  async cached(): Promise<DemoCachedFile[]> {
    const result: DemoCachedFile[] = [];
    for (const fixture of DEMO_MEDIA.concat(DEMO_CHAT_PHOTOS, DEMO_VOICE, DEMO_ANIMATIONS, DEMO_NOTIFICATION_SOUND_FILES, [DEMO_EPHEMERAL_PHOTO], DEMO_EPHEMERAL_PLAYABLES)) {
      const path = `${this.context.filesDir}/media-demo/${demoCacheName(fixture.id, fixture.fileName)}`;
      try { const info = await fs.stat(path); if (info.isFile() && info.size === fixture.size) result.push({ id: fixture.id, path, bytes: info.size }); }
      catch (_) { /* Only known complete original fixtures are managed as demo cache. */ }
    }
    return result;
  }
  async remove(id: number): Promise<boolean> {
    const fixture = DEMO_MEDIA.concat(DEMO_CHAT_PHOTOS, DEMO_VOICE, DEMO_ANIMATIONS, DEMO_NOTIFICATION_SOUND_FILES, [DEMO_EPHEMERAL_PHOTO], DEMO_EPHEMERAL_PLAYABLES).find(value => value.id === id);
    if (!fixture || /[\\/]/.test(fixture.fileName)) throw new Error('演示缓存范围无效');
    const path = `${this.context.filesDir}/media-demo/${demoCacheName(fixture.id, fixture.fileName)}`;
    if (!fs.accessSync(path)) return false;
    const info = await fs.stat(path);
    if (!info.isFile() || info.size !== fixture.size) throw new Error('演示缓存文件不匹配，已保留');
    await fs.unlink(path); return true;
  }
  async describe(path: string): Promise<DemoFileInfo> {
    const prefix = `${this.outgoingDirectory}/`;
    if (!path.startsWith(prefix) || !safeAttachmentName(path.substring(prefix.length))) throw new Error('演示附件不在当前账号目录');
    const stat = await fs.lstat(path);
    if (!stat.isFile() || stat.isSymbolicLink() || !Number.isSafeInteger(stat.size) || stat.size <= 0) throw new Error('演示附件不是独立文件');
    return { size: stat.size, fileName: path.substring(path.lastIndexOf('/') + 1).replace(/^\d+-\d+-/, '') };
  }

  async download(id: number, progress: (downloaded: number, total: number) => void,
    canceled: () => boolean): Promise<string> {
    const fixture = DEMO_MEDIA.concat(DEMO_CHAT_PHOTOS, DEMO_VOICE, DEMO_ANIMATIONS, DEMO_NOTIFICATION_SOUND_FILES, [DEMO_EPHEMERAL_PHOTO], DEMO_EPHEMERAL_PLAYABLES).find((item) => item.id === id);
    if (!fixture) throw new Error('演示媒体不存在');
    const directory = `${this.context.filesDir}/media-demo`;
    if (!fs.accessSync(directory)) fs.mkdirSync(directory, true);
    const destination = `${directory}/${demoCacheName(fixture.id, fixture.fileName)}`;
    try {
      if (fs.statSync(destination).size === fixture.size) {
        if (canceled()) throw new Error('下载已取消');
        progress(fixture.size, fixture.size);
        return destination;
      }
    } catch (_) { /* A missing cache file is copied from the bundled fixture. */ }
    const temporary = `${directory}/${id}-${Date.now()}-${++this.sequence}.part`;
    let file: fs.File | undefined = undefined;
    try {
      const bytes = await this.context.resourceManager.getRawFileContent(fixture.rawfile);
      if (bytes.byteLength !== fixture.size) throw new Error('演示资源大小不匹配');
      if (canceled()) throw new Error('下载已取消');
      file = await fs.open(temporary, fs.OpenMode.CREATE | fs.OpenMode.WRITE_ONLY | fs.OpenMode.TRUNC);
      let written = 0;
      while (written < bytes.byteLength) {
        if (canceled()) throw new Error('下载已取消');
        const chunk = bytes.slice(written, Math.min(written + 8192, bytes.byteLength));
        const count = await fs.write(file.fd, chunk.buffer as ArrayBuffer, { offset: written });
        if (count <= 0 || count > chunk.byteLength) throw new Error('媒体写入失败');
        written += count;
        progress(written, bytes.byteLength);
        // Only demo disk copies are throttled so their real byte progress/cancel can be inspected.
        await new Promise<void>((resolve) => setTimeout(resolve, 150));
      }
      await fs.close(file);
      file = undefined;
      if (canceled()) throw new Error('下载已取消');
      await fs.rename(temporary, destination);
      return destination;
    } finally {
      if (file) await fs.close(file).catch(() => undefined);
      if (fs.accessSync(temporary)) await fs.unlink(temporary).catch(() => undefined);
    }
  }
}

export class MediaFiles {
  static uri(path: string): string { return fileUri.getUriFromPath(path); }
  static available(path: string): boolean {
    try { return path.startsWith('/') && fs.statSync(path).size > 0; } catch (_) { return false; }
  }

  static async save(context: common.UIAbilityContext, media: MediaSummary): Promise<boolean> {
    const service = AppSession.current;
    if (!service) throw new Error('连接已关闭，无法检查保存权限');
    await service.exports.requireSave(media.sourceChatId || 0, media.sourceMessageId || 0, media.file.id);
    if (AppSession.current !== service) throw new Error('连接已切换，请重新打开原消息');
    if (!MediaFiles.available(media.file.path)) throw new Error('本地文件不存在，请重新下载');
    const name = media.fileName.replace(/[\\/:*?"<>|]/g, '_').slice(-100) || `media-${media.file.id}`;
    const options = new picker.DocumentSaveOptions();
    options.newFileNames = [`${Date.now()}-${name}`];
    const uris = await new picker.DocumentViewPicker(context).save(options);
    if (!uris.length) return false;
    await service.exports.requireSave(media.sourceChatId || 0, media.sourceMessageId || 0, media.file.id);
    if (AppSession.current !== service) throw new Error('连接已切换，已停止导出');
    if (!MediaFiles.available(media.file.path)) throw new Error('本地文件已变化，请重新下载后保存');
    const target = await fs.open(uris[0], fs.OpenMode.WRITE_ONLY);
    try {
      await fs.copyFile(media.file.path, target.fd);
      if ((await fs.stat(target.fd)).size !== (await fs.stat(media.file.path)).size) {
        throw new Error('保存的文件大小不匹配，请重试');
      }
    } finally { await fs.close(target); }
    return true;
  }
}
