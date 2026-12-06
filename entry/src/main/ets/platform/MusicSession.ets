import { common, wantAgent, WantAgent } from '@kit.AbilityKit';
import { media } from '@kit.MediaKit';
import { audio } from '@kit.AudioKit';
import { avSession } from '@kit.AVSessionKit';
import { backgroundTaskManager } from '@kit.BackgroundTasksKit';
import { fileIo as fs } from '@kit.CoreFileKit';
import { deviceInfo } from '@kit.BasicServicesKit';
import { MusicBackend, MusicControls, MusicEvent, MusicSnapshot, MusicTrack, musicModeFromSystem, systemMusicMode } from '../core/MusicPlayer';
import { SystemMusicMetadata, SystemMusicData, SystemMusicDisplay, systemMusicData, emptySystemMusic } from '../core/SystemMusicMetadata';
import { PlaybackRateAck, playbackRates } from '../core/PlaybackRates';

export class MusicSession implements MusicBackend {
  private context: common.UIAbilityContext;
  private player: media.AVPlayer | undefined = undefined;
  private file: fs.File | undefined = undefined;
  private session: avSession.AVSession | undefined = undefined;
  private agent: WantAgent | undefined = undefined;
  private handlers: MusicControls | undefined = undefined;
  private notify: ((event: MusicEvent) => void) | undefined = undefined;
  private connected: boolean = false;
  private background: boolean = false;
  private backgroundSerial: Promise<void> = Promise.resolve();
  private publishSerial: Promise<void> = Promise.resolve();
  private lastPublish: number = 0;
  private lastState: string = '';
  private lastMode: string = '';
  private lastSpeed: number = 0;
  private speedAck: PlaybackRateAck | undefined;
  private speedUncertain: boolean = false;
  private listening: boolean = false;
  private metadataEngine: SystemMusicMetadata | undefined;
  private metadataController: avSession.AVSessionController | undefined;
  private metadataTrack: MusicTrack | undefined;
  private metadataDuration: number = 0;
  private metadataKey: string = '';
  private metadataWork: Promise<void> | undefined;
  private metadataFallback: SystemMusicDisplay = emptySystemMusic();
  private metadataUnsubscribe: (() => void) | undefined;
  private privateTrack: (track: MusicTrack) => boolean;
  private subscribeMetadata: (listener: () => void) => (() => void);
  private canceled: () => void = () => {
    if (!this.background) return;
    this.background = false; this.handlers?.pause(); this.emit();
  };
  constructor(context: common.UIAbilityContext, privateTrack: (track: MusicTrack) => boolean, subscribeMetadata: (listener: () => void) => (() => void)) {
    this.context = context; this.privateTrack = privateTrack; this.subscribeMetadata = subscribeMetadata;
  }
  controls(value: MusicControls): void { this.handlers = value; }
  sessionReady(): boolean { return this.connected; }
  backgroundReady(): boolean { return this.background; }
  speeds(): number[] {
    const extended = typeof deviceInfo.apiAvailable === 'function' ? deviceInfo.apiAvailable(12) : deviceInfo.sdkApiVersion >= 12;
    return this.speedUncertain ? [] : playbackRates(extended);
  }
  speedKnown(): boolean { return !this.speedUncertain; }
  async setSpeed(speed: number): Promise<number> {
    const player = this.player, ack = this.speedAck;
    if (!player || !ack || !this.speeds().includes(speed) || !['prepared', 'playing', 'paused', 'completed'].includes(player.state)) throw new Error('倍速暂不可用');
    try { return await ack.request(speed, (value: number) => player.setSpeed(value as media.PlaybackSpeed)); }
    catch (_) {
      if (this.player === player) {
        this.speedUncertain = true;
        if (player.state === 'playing') await player.pause().catch(() => undefined);
        const session = this.session;
        if (session) await this.detachSystemSession(session);
        this.emit();
      }
      throw new Error('倍速未确认');
    }
  }
  systemMetadata(): SystemMusicDisplay { return this.metadataEngine?.snapshot() || this.metadataFallback; }
  private refreshMetadata(): Promise<void> {
    const engine = this.metadataEngine, track = this.metadataTrack;
    if (!engine || !track || !this.session) return Promise.resolve();
    const data = systemMusicData(track, this.privateTrack(track), this.metadataDuration), key = JSON.stringify(data);
    if (key === this.metadataKey && (this.metadataWork || engine.snapshot().confirmed)) return this.metadataWork || Promise.resolve();
    this.metadataKey = key;
    const work = engine.set(data).then(() => { if (this.metadataEngine === engine) { this.metadataFallback = engine.snapshot(); this.emit(); } })
      .finally(() => { if (this.metadataWork === work) this.metadataWork = undefined; });
    this.metadataWork = work; return work;
  }
  private refreshExternalMetadata(): void {
    const session = this.session;
    this.refreshMetadata().catch(() => { if (session) this.detachSystemSession(session).catch(() => undefined); });
  }
  private async detachSystemSession(session: avSession.AVSession): Promise<void> {
    if (this.session !== session) return;
    this.connected = false; this.session = undefined;
    this.metadataEngine?.stop(); this.metadataEngine = undefined; this.metadataKey = ''; this.metadataWork = undefined;
    this.metadataFallback = emptySystemMusic(); this.metadataFallback.error = '系统播控标题暂未确认';
    const controller = this.metadataController; this.metadataController = undefined;
    await this.setBackground(false);
    await controller?.destroy().catch(() => undefined);
    await session.deactivate().catch(() => undefined); await session.destroy().catch(() => undefined); this.emit();
  }
  private emit(): void {
    const player = this.player;
    if (!player) return;
    const state = player.state === 'playing' ? 'playing' : player.state === 'completed' ? 'completed' :
      player.state === 'error' ? 'error' : player.state === 'prepared' || player.state === 'paused' ? 'paused' : 'loading';
    this.notify?.({ state, position: Math.max(0, player.currentTime), duration: Math.max(0, player.duration) });
  }
  async load(track: MusicTrack, notify: (event: MusicEvent) => void): Promise<void> {
    await this.releasePlayer();
    this.notify = notify;
    const player = await media.createAVPlayer();
    this.player = player;
    const speedAck = new PlaybackRateAck(); this.speedAck = speedAck; this.speedUncertain = false;
    let timeout: number = -1;
    try {
      await new Promise<void>((resolve, reject) => {
        timeout = setTimeout(() => reject(new Error('音频准备超时')), 15000);
        player.on('stateChange', (state: string) => {
          if (this.player !== player) return;
          if (state === 'initialized') {
            try {
              player.audioRendererInfo = { usage: audio.StreamUsage.STREAM_USAGE_MUSIC, rendererFlags: 0 };
              player.prepare().catch(() => reject(new Error('音频准备失败')));
            } catch (_) { reject(new Error('音频配置失败')); }
          } else if (state === 'prepared') {
            try { player.audioInterruptMode = audio.InterruptMode.INDEPENDENT_MODE; resolve(); }
            catch (_) { reject(new Error('音频焦点配置失败')); }
          }
          if (state === 'completed' || state === 'error') this.setBackground(false).then(() => this.emit());
          this.emit();
        });
        player.on('timeUpdate', () => { if (this.player === player) this.emit(); });
        player.on('durationUpdate', () => { if (this.player === player) this.emit(); });
        player.on('seekDone', () => { if (this.player === player) { this.lastPublish = 0; this.emit(); } });
        player.on('speedDone', (value: number) => { if (this.player === player) speedAck.confirm(value); });
        player.on('error', () => { if (this.player === player) { reject(new Error('音频播放失败')); this.setBackground(false).then(() => this.emit()); } });
        player.on('audioInterrupt', (event: audio.InterruptEvent) => {
          if (this.player === player && (event.hintType === audio.InterruptHint.INTERRUPT_HINT_PAUSE ||
            event.hintType === audio.InterruptHint.INTERRUPT_HINT_STOP)) this.handlers?.pause();
        });
        this.file = fs.openSync(track.path, fs.OpenMode.READ_ONLY);
        player.fdSrc = { fd: this.file.fd, offset: 0, length: fs.statSync(this.file.fd).size };
      });
      clearTimeout(timeout);
      await this.connectSession(track, player.duration);
      this.emit();
    } catch (_) { clearTimeout(timeout); await this.releasePlayer(); throw new Error('音频准备失败'); }
  }
  private async connectSession(track: MusicTrack, duration: number): Promise<void> {
    this.connected = false;
    this.metadataTrack = track; this.metadataDuration = duration;
    if (!this.metadataUnsubscribe) this.metadataUnsubscribe = this.subscribeMetadata(() => this.refreshExternalMetadata());
    try {
      if (!this.agent) this.agent = await wantAgent.getWantAgent({
        wants: [{ bundleName: 'com.example.harmogram', abilityName: 'EntryAbility' }],
        operationType: wantAgent.OperationType.START_ABILITY, requestCode: 120,
        wantAgentFlags: [wantAgent.WantAgentFlags.UPDATE_PRESENT_FLAG]
      });
      if (!this.session) {
        this.session = await avSession.createAVSession(this.context, 'HarmogramMusic', 'audio');
        const ownedSession = this.session;
        this.metadataEngine = new SystemMusicMetadata({
          write: async (data: SystemMusicData): Promise<void> => {
            if (this.session !== ownedSession) throw new Error('系统会话已变化');
            await ownedSession.setAVMetadata({ assetId: data.assetId, title: data.title, artist: data.artist, duration: data.duration });
          },
          read: async (): Promise<SystemMusicData> => {
            if (this.session !== ownedSession) throw new Error('系统会话已变化');
            if (!this.metadataController) {
              const controller = await ownedSession.getController();
              if (this.session !== ownedSession) { await controller.destroy().catch(() => undefined); throw new Error('系统会话已变化'); }
              this.metadataController = controller;
            }
            const controller = this.metadataController;
            if (!controller) throw new Error('系统控制器不可用');
            const data = await controller.getAVMetadata();
            return { assetId: data.assetId || '', title: data.title || '', artist: data.artist || '', duration: data.duration || 0 };
          }
        });
        this.session.on('play', () => this.handlers?.play()); this.session.on('pause', () => this.handlers?.pause());
        this.session.on('stop', () => this.handlers?.stop()); this.session.on('seek', (position: number) => this.handlers?.seek(position));
        this.session.on('playNext', () => this.handlers?.next()); this.session.on('playPrevious', () => this.handlers?.previous());
        this.session.on('setSpeed', (speed: number) => this.handlers?.setSpeed(speed));
        // Legacy command asks the app to cycle; API 18 target command specifies an exact mode.
        this.session.on('setLoopMode', () => this.handlers?.cycleMode());
        if (deviceInfo.sdkApiVersion >= 18) this.session.on('setTargetLoopMode', (mode: avSession.LoopMode) => {
          const value = musicModeFromSystem(mode); if (value) this.handlers?.setMode(value);
        });
        if (deviceInfo.sdkApiVersion >= 26) await this.session.setSupportedLoopModes([
          avSession.LoopMode.LOOP_MODE_SEQUENCE, avSession.LoopMode.LOOP_MODE_SINGLE, avSession.LoopMode.LOOP_MODE_LIST, avSession.LoopMode.LOOP_MODE_SHUFFLE
        ]).catch(() => undefined);
        if (deviceInfo.sdkApiVersion >= 26) await this.session.setSupportedPlaySpeeds(this.speeds()).catch(() => undefined);
        await this.session.setLaunchAbility(this.agent);
      }
      await this.refreshMetadata();
      if (!this.session || !this.metadataEngine?.snapshot().confirmed) throw new Error('系统标题暂未确认');
      await this.session.activate(); this.connected = true; this.lastPublish = 0; this.lastState = ''; this.lastMode = ''; this.lastSpeed = 0;
      if (deviceInfo.sdkApiVersion >= 15 && !this.listening) {
        backgroundTaskManager.on('continuousTaskCancel', this.canceled); this.listening = true;
      }
    } catch (_) { const session = this.session; if (session) await this.detachSystemSession(session); this.connected = false; }
  }
  async play(): Promise<void> {
    const player = this.player;
    if (!player || !['prepared', 'paused', 'completed'].includes(player.state)) return;
    await player.play(); await this.setBackground(true); this.emit();
  }
  async pause(): Promise<void> {
    if (this.player?.state === 'playing') await this.player.pause();
    await this.setBackground(false); this.emit();
  }
  async seek(position: number): Promise<void> {
    if (this.player && ['prepared', 'playing', 'paused', 'completed'].includes(this.player.state)) {
      this.player.seek(position, media.SeekMode.SEEK_CLOSEST); this.lastPublish = 0;
    }
  }
  private setBackground(enable: boolean): Promise<void> {
    const operation = this.backgroundSerial.catch(() => undefined).then(async () => {
      if (enable && !this.background && this.connected && this.agent && this.player?.state === 'playing') {
        try {
          await backgroundTaskManager.startBackgroundRunning(this.context, backgroundTaskManager.BackgroundMode.AUDIO_PLAYBACK, this.agent);
          this.background = true;
        } catch (_) { this.background = false; }
      } else if (!enable && this.background) {
        this.background = false;
        await backgroundTaskManager.stopBackgroundRunning(this.context).catch(() => undefined);
      }
    });
    this.backgroundSerial = operation; return operation;
  }
  publish(snapshot: MusicSnapshot): void {
    this.refreshExternalMetadata();
    const session = this.session;
    if (!session || !this.connected) return;
    if (snapshot.speedConfirmed === false) return;
    if (this.lastState === snapshot.state && this.lastMode === snapshot.mode && this.lastSpeed === snapshot.speed && Date.now() - this.lastPublish < 1000) return;
    this.lastPublish = Date.now(); this.lastState = snapshot.state; this.lastMode = snapshot.mode; this.lastSpeed = snapshot.speed || 1;
    const state = snapshot.state === 'playing' ? avSession.PlaybackState.PLAYBACK_STATE_PLAY :
      snapshot.state === 'completed' ? avSession.PlaybackState.PLAYBACK_STATE_COMPLETED :
      snapshot.state === 'idle' || snapshot.state === 'error' ? avSession.PlaybackState.PLAYBACK_STATE_STOP : avSession.PlaybackState.PLAYBACK_STATE_PAUSE;
    this.publishSerial = this.publishSerial.catch(() => undefined).then(async () => {
      if (this.session !== session || !this.connected) return;
      try {
        await session.setAVPlaybackState({ state, speed: snapshot.speed || 1, loopMode: systemMusicMode(snapshot.mode) as avSession.LoopMode,
          position: { elapsedTime: snapshot.position, updateTime: Date.now() }, duration: snapshot.duration });
      } catch (_) { this.connected = false; this.setBackground(false); }
    });
  }
  private async releasePlayer(): Promise<void> {
    this.speedAck?.cancel(); this.speedAck = undefined;
    await this.setBackground(false);
    const player = this.player; this.player = undefined; this.notify = undefined;
    try { await player?.release(); }
    finally { const file = this.file; this.file = undefined; if (file) fs.closeSync(file); }
  }
  async release(): Promise<void> {
    try { await this.releasePlayer(); }
    finally {
      this.connected = false;
      const session = this.session;
      await this.publishSerial.catch(() => undefined);
      try { if (session) await this.detachSystemSession(session); }
      finally {
        this.metadataUnsubscribe?.(); this.metadataUnsubscribe = undefined; this.metadataTrack = undefined; this.metadataFallback = emptySystemMusic();
        if (this.listening) { backgroundTaskManager.off('continuousTaskCancel', this.canceled); this.listening = false; }
      }
    }
  }
}
