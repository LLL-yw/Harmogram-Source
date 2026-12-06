import { fileIo as fs } from '@kit.CoreFileKit';
import { media } from '@kit.MediaKit';
import { audio } from '@kit.AudioKit';
import { EphemeralMedia, PrivatePhotoPort } from '../core/EphemeralPhotos';
import { notificationSoundReadPaths } from '../core/NotificationPcmWav';

// A private, one-pass FD lease. No URI, AVSession, metadata, background task, seeking or replay.
export class NativePrivatePlayer implements PrivatePhotoPort {
  private root: string;
  private surface: string;
  private ended: () => void;
  private file: fs.File | undefined;
  private player: media.AVPlayer | undefined;
  private closeUncertain: boolean = false;
  private hidden: boolean = true;
  private retired: boolean = false;
  private prepared: boolean = false;
  private started: boolean = false;
  private rejectPreparation: (() => void) | undefined;
  constructor(root: string, surface: string, ended: () => void) { this.root = root; this.surface = surface; this.ended = ended; }
  private identity(stat: fs.Stat): string { return `${stat.ino}:${stat.size}:${stat.mtimeNs === undefined ? stat.mtime : stat.mtimeNs}`; }
  private async acquire(path: string, expected: number): Promise<fs.File> {
    const paths = notificationSoundReadPaths(this.root, path);
    if (!paths || !Number.isSafeInteger(expected) || expected < 44 || expected > 134217728) throw new Error('受限播放文件路径无效');
    let identity = '';
    for (let index = 0; index < paths.length; ++index) {
      const stat = await fs.lstat(paths[index]);
      if (stat.isSymbolicLink() || (index < paths.length - 1 ? !stat.isDirectory() : !stat.isFile() || stat.size !== expected)) throw new Error('受限播放路径不是独立文件');
      if (index === paths.length - 1) identity = this.identity(stat);
    }
    if (this.retired) throw new Error('播放已结束');
    const file = await fs.open(path, fs.OpenMode.READ_ONLY | fs.OpenMode.NOFOLLOW); this.file = file;
    const opened = await fs.stat(file.fd), current = await fs.lstat(path);
    if (this.retired || !opened.isFile() || !current.isFile() || current.isSymbolicLink() || this.identity(opened) !== identity || this.identity(current) !== identity) throw new Error('受限文件在打开期间已变化');
    return file;
  }
  async prepare(path: string, descriptor: EphemeralMedia): Promise<void> {
    if (this.player || this.file || this.retired || descriptor.kind === 'photo' || descriptor.kind !== 'voice' && !this.surface) throw new Error('受限播放资源不可用');
    const file = await this.acquire(path, descriptor.bytes);
    const player = await media.createAVPlayer(); this.player = player;
    if (this.retired) throw new Error('播放已结束');
    let timeout: number = -1;
    try {
      await new Promise<void>((resolve, reject) => {
        this.rejectPreparation = () => reject(new Error('播放准备已撤销'));
        timeout = setTimeout(() => reject(new Error('受限播放准备超时')), 15000);
        player.on('stateChange', (state: string) => {
          if (this.player !== player || this.retired) return;
          if (state === 'initialized') {
            try {
              if (descriptor.kind !== 'voice') player.surfaceId = this.surface;
              player.audioRendererInfo = { usage: audio.StreamUsage.STREAM_USAGE_MUSIC, rendererFlags: 0 };
              player.prepare().catch(() => reject(new Error('受限播放准备失败')));
            } catch (_) { reject(new Error('受限播放配置失败')); }
          } else if (state === 'prepared') {
            try {
              if (!Number.isFinite(player.duration) || player.duration <= 0 || Math.abs(player.duration - descriptor.duration * 1000) > 2000 ||
                descriptor.kind !== 'voice' && (player.width !== descriptor.width || player.height !== descriptor.height)) throw new Error('受限媒体解码规格不匹配');
              player.loop = false; player.setVolume(0); this.prepared = true; resolve();
            } catch (_) { reject(new Error('受限播放规格未确认')); }
          } else if (state === 'completed' || state === 'error' || state === 'paused' && this.started) this.finish();
        });
        player.on('error', () => { if (this.player === player && !this.retired) { reject(new Error('受限播放失败')); this.finish(); } });
        // Every focus interruption ends this view. A later resume event never restarts it.
        player.on('audioInterrupt', () => { if (this.player === player && !this.retired) { reject(new Error('受限播放已中断')); this.finish(); } });
        player.fdSrc = { fd: file.fd, offset: 0, length: descriptor.bytes };
      });
    } finally { clearTimeout(timeout); this.rejectPreparation = undefined; }
    if (this.retired) throw new Error('播放已结束');
  }
  async show(): Promise<void> {
    const player = this.player;
    if (!player || !this.prepared || this.retired || this.started || player.state !== 'prepared') throw new Error('不能重复播放受限内容');
    this.started = true; this.hidden = false;
    let timeout: number = -1;
    try {
      player.setVolume(1);
      await Promise.race([player.play(), new Promise<void>((_, reject) => { timeout = setTimeout(() => reject(new Error('受限播放启动超时')), 5000); })]);
      if (this.retired || this.hidden || !this.isPlaying()) throw new Error('受限播放未确认');
    } catch (_) { this.hide(); throw new Error('受限播放启动失败'); }
    finally { clearTimeout(timeout); }
  }
  private isPlaying(): boolean { return this.player?.state === 'playing'; }
  private finish(): void { this.hide(); this.ended(); }
  hide(): void {
    this.hidden = true; this.retired = true; this.rejectPreparation?.();
    const player = this.player;
    if (player && ['prepared', 'playing', 'paused', 'completed'].includes(player.state)) {
      try { player.setVolume(0); } catch (_) {}
      if (player.state === 'playing') player.pause().catch(() => undefined);
    }
  }
  async release(): Promise<void> {
    this.hide();
    const player = this.player;
    if (player) { if (player.state !== 'released') await player.release(); if (player.state !== 'released') throw new Error('播放器释放未确认'); this.player = undefined; }
    if (this.closeUncertain) throw new Error('文件句柄关闭结果不明，需重新启动后检查');
    if (this.file) {
      try { await fs.close(this.file); this.file = undefined; }
      catch (_) { this.closeUncertain = true; throw new Error('文件句柄关闭未确认，禁止重复关闭'); }
    }
  }
}
