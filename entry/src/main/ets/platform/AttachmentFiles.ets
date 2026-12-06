import { common } from '@kit.AbilityKit';
import { fileIo as fs, picker } from '@kit.CoreFileKit';
import { photoAccessHelper } from '@kit.MediaLibraryKit';
import { image } from '@kit.ImageKit';
import { media } from '@kit.MediaKit';
import attachmentMeta from 'libattachmentmeta.so';
import { AttachmentStorage, OutgoingAttachment, MAX_ATTACHMENT_BYTES, validateAttachment } from '../core/OutgoingAttachment';
import { AttachmentRetention, RetainedFile, RetentionSummary, safeAttachmentName } from '../core/AttachmentRetention';
import { LocalSettings } from './LocalSettings';
import { accountPaths } from '../core/AccountProfiles';
import { notificationSoundReadPaths } from '../core/NotificationPcmWav';
export interface VoiceFileMetadata { bytes: number; durationMs: number; trackCount: number; mimeType: string; hasAudio: boolean; hasVideo: boolean; }

export class AttachmentFiles implements AttachmentStorage {
  private context: common.UIAbilityContext;
  private sequence: number = 0;
  private directory: string;
  private retention: AttachmentRetention;
  constructor(context: common.UIAbilityContext, settings: LocalSettings, profileId: string = 'legacy', demo: boolean = false) {
    this.context = context; this.directory = accountPaths(context.filesDir, context.cacheDir, profileId, demo).outgoing;
    this.retention = new AttachmentRetention({
      read: () => settings.readAttachments(), save: (names: string[]) => settings.saveAttachments(names),
      files: () => this.files(), remove: (name: string) => this.unlink(`${this.directory}/${name}`)
    });
  }
  private leaf(path: string): string {
    if (!path.startsWith(`${this.directory}/`)) throw new Error('附件路径无效');
    const name = path.substring(this.directory.length + 1);
    if (!safeAttachmentName(name)) throw new Error('附件路径无效');
    return name;
  }
  private files(): RetainedFile[] {
    if (!fs.accessSync(this.directory)) return [];
    const result: RetainedFile[] = [];
    fs.listFileSync(this.directory).forEach((name: string) => {
      const stat = fs.lstatSync(`${this.directory}/${name}`);
      if (stat.isFile() && !stat.isSymbolicLink()) result.push({ name, size: stat.size });
    });
    return result;
  }
  summary(): Promise<RetentionSummary> { return this.retention.summary(); }
  cleanup(): Promise<number> { return this.retention.cleanup(); }
  protect(file: OutgoingAttachment): Promise<void> { return this.retention.protect(this.leaf(file.path)); }
  async verify(file: OutgoingAttachment): Promise<string> {
    validateAttachment(file); this.leaf(file.path);
    const paths = notificationSoundReadPaths(this.directory, file.path);
    if (!paths) throw new Error('附件不在当前账号目录');
    let identity = '';
    for (let index = 0; index < paths.length; ++index) {
      const stat = await fs.lstat(paths[index]);
      if (stat.isSymbolicLink() || (index < paths.length - 1 ? !stat.isDirectory() : !stat.isFile() || stat.size !== file.size)) throw new Error('附件来源或大小已变化，请重新选择');
      if (index === paths.length - 1) identity = `${stat.ino}:${stat.size}:${stat.mtimeNs === undefined ? stat.mtime : stat.mtimeNs}`;
    }
    return identity;
  }
  private name(value: string): string { return value.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(-100) || 'attachment'; }
  private reserve(bytes: number): void {
    if (!fs.accessSync(this.directory)) fs.mkdirSync(this.directory, true);
    let used = 0;
    this.files().forEach((file: RetainedFile) => { used += file.size; });
    if (used + bytes > 512 * 1024 * 1024) throw new Error('附件目录已达到 512 MiB 限额，当前无法再添加');
  }
  async pick(kind: string): Promise<OutgoingAttachment | undefined> {
    let uri: string = '';
    if (kind === 'document') {
      const options = new picker.DocumentSelectOptions(); options.maxSelectNumber = 1;
      const result = await new picker.DocumentViewPicker(this.context).select(options);
      uri = result[0] || '';
    } else {
      const options = new photoAccessHelper.PhotoSelectOptions(); options.maxSelectNumber = 1;
      options.MIMEType = kind === 'photo' ? photoAccessHelper.PhotoViewMIMETypes.IMAGE_TYPE : photoAccessHelper.PhotoViewMIMETypes.VIDEO_TYPE;
      const result = await new photoAccessHelper.PhotoViewPicker().select(options);
      uri = result.photoUris[0] || '';
    }
    if (!uri) return undefined;
    return this.prepareSelection(kind, uri);
  }
  async pickAlbum(kind: string, limit: number): Promise<OutgoingAttachment[]> {
    if (!['photo', 'video'].includes(kind) || !Number.isInteger(limit) || limit < 1 || limit > 10) throw new Error('相册选择范围无效');
    const options = new photoAccessHelper.PhotoSelectOptions(); options.maxSelectNumber = limit;
    options.MIMEType = kind === 'photo' ? photoAccessHelper.PhotoViewMIMETypes.IMAGE_TYPE : photoAccessHelper.PhotoViewMIMETypes.VIDEO_TYPE;
    const result = await new photoAccessHelper.PhotoViewPicker().select(options), uris = result.photoUris;
    if (!Array.isArray(uris) || uris.length > limit || new Set(uris).size !== uris.length) throw new Error('相册选择结果不明确');
    const files: OutgoingAttachment[] = [];
    try { for (const uri of uris) files.push(await this.prepareSelection(kind, uri)); return files; }
    catch (_) { await Promise.allSettled(files.map(file => this.release(file))); throw new Error('相册准备未完成，未提交附件可在存储设置核对清理'); }
  }
  private async prepareSelection(kind: string, uri: string): Promise<OutgoingAttachment> {
    if (typeof uri !== 'string' || !uri || /[\u0000-\u001f]/.test(uri)) throw new Error('所选附件无效');
    const source = await fs.open(uri, fs.OpenMode.READ_ONLY);
    let destination = '';
    try {
      const size = (await fs.stat(source.fd)).size;
      if (size <= 0 || size > MAX_ATTACHMENT_BYTES) throw new Error('请选择 1 字节至 256 MiB 的文件');
      this.reserve(size + (kind === 'photo' ? 10 * 1024 * 1024 : 0));
      let name = `${kind}-${Date.now()}`;
      try { name = this.name(source.name); } catch (_) {}
      destination = `${this.directory}/${Date.now()}-${++this.sequence}-${name}`;
      await this.retention.register(this.leaf(destination));
      await fs.copyFile(source.fd, destination);
      if ((await fs.stat(destination)).size !== size) throw new Error('附件复制不完整');
    } catch (error) { if (destination) await this.retention.release(this.leaf(destination)); throw error as Error; }
    finally { await fs.close(source); }
    return this.prepare(kind, destination);
  }
  async demo(kind: string): Promise<OutgoingAttachment> {
    const rawfile = kind === 'photo' ? 'media-demo/photo.jpg' : kind === 'video' ? 'media-demo/video.mp4' : kind === 'voice' ? 'media-demo/music-103.m4a' : 'media-demo/document.txt';
    const name = kind === 'photo' ? 'demo-photo.jpg' : kind === 'video' ? 'demo-video.mp4' : kind === 'voice' ? 'demo-voice.m4a' : 'demo-document.txt';
    const bytes = await this.context.resourceManager.getRawFileContent(rawfile);
    this.reserve(bytes.byteLength + (kind === 'photo' ? 10 * 1024 * 1024 : 0));
    const destination = `${this.directory}/${Date.now()}-${++this.sequence}-${name}`;
    await this.retention.register(this.leaf(destination));
    const file = await fs.open(destination, fs.OpenMode.CREATE | fs.OpenMode.WRITE_ONLY | fs.OpenMode.TRUNC);
    try { const count = await fs.write(file.fd, bytes.buffer as ArrayBuffer); if (count !== bytes.byteLength) throw new Error('演示附件写入失败'); }
    catch (error) { await fs.close(file); await this.retention.release(this.leaf(destination)); throw error as Error; }
    await fs.close(file);
    return this.prepare(kind, destination);
  }
  async demoRecording(): Promise<OutgoingAttachment> {
    const path = `${this.context.cacheDir}/harmogram-voice-${Date.now()}-${++this.sequence}.m4a`;
    const bytes = await this.context.resourceManager.getRawFileContent('media-demo/music-103.m4a');
    let file: fs.File | undefined;
    try {
      file = await fs.open(path, fs.OpenMode.CREATE | fs.OpenMode.READ_WRITE | fs.OpenMode.TRUNC);
      if (await fs.write(file.fd, bytes.buffer as ArrayBuffer) !== bytes.byteLength) throw new Error('样例写入不完整');
      await fs.close(file); file = undefined;
      return await this.fromRecording(path, (metadata: VoiceFileMetadata) => {
        const audit = fs.openSync(`${this.context.cacheDir}/harmogram-voice-sample-metadata.json`, fs.OpenMode.CREATE | fs.OpenMode.WRITE_ONLY | fs.OpenMode.TRUNC);
        try { fs.writeSync(audit.fd, JSON.stringify(metadata)); } finally { fs.closeSync(audit); }
      });
    } finally { if (file) await fs.close(file); if (fs.accessSync(path)) await fs.unlink(path); }
  }
  async fromRecording(path: string, diagnostic?: (metadata: VoiceFileMetadata) => void): Promise<OutgoingAttachment> {
    const prefix = `${this.context.cacheDir}/harmogram-voice-`;
    if (!path.startsWith(prefix) || !/^\d+-\d+\.m4a$/.test(path.substring(prefix.length))) throw new Error('录音文件不可用');
    const stat = fs.lstatSync(path);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size <= 0 || stat.size > 8 * 1024 * 1024) throw new Error('录音文件大小无效');
    this.reserve(stat.size);
    const destination = `${this.directory}/${Date.now()}-${++this.sequence}-voice-note.m4a`;
    await this.retention.register(this.leaf(destination));
    try {
      await fs.copyFile(path, destination);
      if ((await fs.stat(destination)).size !== stat.size) throw new Error('录音复制不完整');
      return await this.prepare('voice', destination, diagnostic);
    } catch (error) { await this.retention.release(this.leaf(destination)); throw error as Error; }
  }
  private async prepare(kind: string, path: string, diagnostic?: (metadata: VoiceFileMetadata) => void): Promise<OutgoingAttachment> {
    let preparedPath = path;
    const item: OutgoingAttachment = { id: path, kind, path, fileName: path.substring(path.lastIndexOf('/') + 1).replace(/^\d+-\d+-/, ''),
      size: (await fs.stat(path)).size, width: 0, height: 0, duration: 0, mimeType: 'application/octet-stream' };
    try {
      if (kind === 'photo') {
        const source = image.createImageSource(path);
        const packer = image.createImagePacker();
        let output: fs.File | undefined = undefined;
        try {
          const info = await source.getImageInfo(); item.width = info.size.width; item.height = info.size.height;
          if (item.width <= 0 || item.height <= 0 || item.width + item.height > 10000 || Math.max(item.width / item.height, item.height / item.width) > 20) throw new Error('图片尺寸过大或比例不合适，请按文件发送');
          preparedPath = `${path}.jpg`;
          await this.retention.register(this.leaf(preparedPath));
          output = await fs.open(preparedPath, fs.OpenMode.CREATE | fs.OpenMode.WRITE_ONLY | fs.OpenMode.TRUNC);
          await packer.packToFile(source, output.fd, { format: 'image/jpeg', quality: 90 });
          item.path = preparedPath; item.size = (await fs.stat(output.fd)).size; item.mimeType = 'image/jpeg';
          item.fileName = `${item.fileName.replace(/\.[^.]+$/, '')}.jpg`;
        } finally { if (output) await fs.close(output); await packer.release(); await source.release(); }
        await this.retention.release(this.leaf(path));
      } else if (kind === 'video') await this.videoInfo(item);
      else if (kind === 'voice') await this.voiceInfo(item, diagnostic);
      validateAttachment(item);
      return item;
    } catch (error) { await this.retention.release(this.leaf(path)); if (preparedPath !== path) await this.retention.release(this.leaf(preparedPath)); throw error as Error; }
  }
  private async videoInfo(item: OutgoingAttachment): Promise<void> {
    const file = await fs.open(item.path, fs.OpenMode.READ_ONLY);
    let extractor: media.AVMetadataExtractor | undefined = undefined;
    try {
      extractor = await media.createAVMetadataExtractor();
      extractor.fdSrc = { fd: file.fd, offset: 0, length: item.size };
      const metadata = await extractor.fetchMetadata();
      item.width = Number(metadata.videoWidth); item.height = Number(metadata.videoHeight); item.duration = Math.ceil(Number(metadata.duration) / 1000);
      if (metadata.mimeType !== 'video/mp4') throw new Error('视频发送需要 MP4，请将其他格式按文件发送');
      await extractor.release(); extractor = undefined;
      if (!await attachmentMeta.probeH264(file.fd, item.size)) throw new Error('目前仅支持单轨 H.264 视频，请按文件发送');
      item.mimeType = 'video/mp4; codecs=avc1';
    } finally { if (extractor) await extractor.release().catch(() => {}); await fs.close(file); }
  }
  private async voiceInfo(item: OutgoingAttachment, diagnostic?: (metadata: VoiceFileMetadata) => void): Promise<void> {
    const file = await fs.open(item.path, fs.OpenMode.READ_ONLY);
    let extractor: media.AVMetadataExtractor | undefined;
    try {
      extractor = await media.createAVMetadataExtractor(); extractor.fdSrc = { fd: file.fd, offset: 0, length: item.size };
      const metadata = await extractor.fetchMetadata(), duration = Number(metadata.duration);
      diagnostic?.({ bytes: item.size, durationMs: Number.isFinite(duration) ? duration : -1, trackCount: Number.isFinite(Number(metadata.trackCount)) ? Number(metadata.trackCount) : -1,
        mimeType: ['audio/mp4', 'video/mp4'].includes(metadata.mimeType || '') ? metadata.mimeType as string : 'other', hasAudio: metadata.hasAudio === 'yes', hasVideo: metadata.hasVideo === 'yes' });
      if (!['audio/mp4', 'video/mp4'].includes(metadata.mimeType || '') || metadata.hasAudio !== 'yes' || metadata.hasVideo === 'yes' ||
        !Number.isFinite(duration) || duration < 1000 || duration > 600000 || Number(metadata.trackCount) !== 1) throw new Error('录音格式或时长不可用');
      item.duration = Math.ceil(duration / 1000); item.mimeType = 'audio/mp4; codecs=mp4a.40.2';
    } finally { await extractor?.release().catch(() => undefined); await fs.close(file); }
  }
  private async unlink(path: string): Promise<void> {
    this.leaf(path);
    if (fs.accessSync(path)) await fs.unlink(path);
  }
  async release(file: OutgoingAttachment): Promise<void> { await this.retention.release(this.leaf(file.path)); }
}
