import { TelegramService } from '../core/TelegramService';
import { window } from '@kit.ArkUI';
import { SessionHost } from '../core/SessionHost';
import { IncomingLinks } from '../core/IncomingLinks';
import { MusicPlayer } from '../core/MusicPlayer';
import { MusicSession } from './MusicSession';
import { common } from '@kit.AbilityKit';
import { ContentWindowPolicy } from '../core/ContentWindowPolicy';
import { PrivacyWindow } from './PrivacyWindow';
import { ContentProtection } from '../core/ContentProtection';
import { musicNeedsPrivacy } from '../core/SystemMusicMetadata';
import { AttachmentFiles } from './AttachmentFiles';
import { MessageNotificationDelivery } from '../core/MessageNotificationDelivery';
import { NativeMessageNotificationAdapter } from './MessageNotificationAdapter';
import { NotificationClickIntent, isNotificationClickUri } from '../core/NotificationClickIntent';
import { systemDateTime } from '@kit.BasicServicesKit';
import { util } from '@kit.ArkTS';
import { PreparedNotificationSounds, PreparedSoundsSnapshot } from '../core/PreparedNotificationSounds';
import { MessageNotificationRecovery, MessageRecoverySnapshot } from '../core/MessageNotificationRecovery';
import { AppLock } from '../core/AppLock';
import { AppLockStorage, SystemLockAuthentication } from './SystemAppLock';
import { AccountProfiles } from '../core/AccountProfiles';
import { AccountProfileStore } from './AccountProfileStore';

export class AppSession {
  static profiles: AccountProfiles | undefined;
  static async initializeProfiles(context: common.UIAbilityContext): Promise<void> {
    if (AppSession.profiles) return;
    AppSession.profiles = new AccountProfiles(new AccountProfileStore(context));
    await AppSession.profiles.load().catch(() => undefined);
  }
  static lock: AppLock | undefined;
  private static lockSetup: Promise<void> | undefined;
  private static foreground: boolean = true;
  private static lastLockVisible: boolean | undefined;
  static initializeLock(context: common.UIAbilityContext): Promise<void> {
    if (AppSession.lockSetup) return AppSession.lockSetup;
    const actor = new AppLock(new AppLockStorage(context), new SystemLockAuthentication());
    AppSession.lock = actor;
    actor.subscribe(() => {
      const state = actor.snapshot();
      AppSession.privacy.require('app-lock', !state.ready || state.enabled);
      AppSession.syncLockVisibility();
    });
    AppSession.privacy.subscribe(() => AppSession.syncLockVisibility());
    AppSession.privacy.require('app-lock');
    actor.visibility(AppSession.foreground);
    AppSession.lockSetup = actor.load().catch(() => undefined);
    return AppSession.lockSetup;
  }
  private static syncLockVisibility(): void {
    const visible = AppSession.visible;
    if (visible === AppSession.lastLockVisible) return;
    AppSession.lastLockVisible = visible;
    AppSession.current?.setVisible(visible);
    AppSession.messages?.visibility(visible).catch(() => undefined);
    if (!visible && AppSession.lock?.snapshot().enabled) {
      AppSession.recordingCancel?.(); AppSession.mediaPause?.();
      void AppSession.stopPlayback().catch(() => undefined);
    }
  }
  private static messageRecovery: MessageNotificationRecovery<MessageNotificationDelivery> = new MessageNotificationRecovery<MessageNotificationDelivery>();
  static messageRecoverySnapshot(): MessageRecoverySnapshot { return AppSession.messageRecovery.snapshot(); }
  static subscribeMessageRecovery(listener: () => void): () => void { return AppSession.messageRecovery.subscribe(listener); }
  static clearRetiredMessageNotifications(): Promise<void> { return AppSession.messageRecovery.clearRetired(); }
  private static retiredSounds: Set<PreparedNotificationSounds> = new Set<PreparedNotificationSounds>();
  static preparedSoundSnapshot(): PreparedSoundsSnapshot {
    const current = AppSession.current?.preparedNotificationSounds;
    const result: PreparedSoundsSnapshot = current?.snapshot() || { supported: false, busy: false, prepared: 0, retained: 0, leases: 0, cleanupRequired: false, error: '' };
    AppSession.retiredSounds.forEach(item => {
      if (item === current) return;
      const previous = item.snapshot(); result.retained += previous.retained; result.leases += previous.leases;
      result.busy = result.busy || previous.busy; result.cleanupRequired = result.cleanupRequired || previous.cleanupRequired;
    });
    if (result.cleanupRequired) result.error = '有独立声音资源尚未确认清除';
    return result;
  }
  private static async retireSounds(service: TelegramService | undefined): Promise<void> {
    service?.savedNotificationSounds.suspend();
    const sounds = service?.preparedNotificationSounds;
    if (sounds) { await sounds.stop(); if (!sounds.clean()) AppSession.retiredSounds.add(sounds); }
    AppSession.retiredSounds.forEach(item => { if (item.clean()) AppSession.retiredSounds.delete(item); });
  }
  static async clearPreparedNotificationSounds(): Promise<void> {
    const pools = new Set<PreparedNotificationSounds>(AppSession.retiredSounds);
    const current = AppSession.current?.preparedNotificationSounds; if (current) pools.add(current);
    let failed = false;
    for (const item of pools) { try { await item.clear(); } catch (_) { failed = true; } }
    AppSession.retiredSounds.forEach(item => { if (item.clean()) AppSession.retiredSounds.delete(item); });
    if (failed) throw new Error('部分独立声音资源未能清除，请稍后明确重试');
  }
  static messages: MessageNotificationDelivery | undefined;
  static clicks: NotificationClickIntent | undefined;
  static receiveNotification(uri: string): boolean {
    if (!isNotificationClickUri(uri)) return false;
    if (AppSession.clicks?.claim(uri)) AppSession.incoming.receiveNotification(uri);
    return true;
  }
  private static messageService: TelegramService | undefined;
  static messageNotifications(context: common.UIAbilityContext): MessageNotificationDelivery {
    const service = AppSession.current;
    if (!service || !AppSession.visible || service.auth.state !== 'authorizationStateReady') throw new Error('请先解锁并连接账号或进入离线演示');
    if (AppSession.messages && AppSession.messageService === service) return AppSession.messages;
    const previous = AppSession.messages; AppSession.messages = undefined; AppSession.messageService = undefined;
    if (previous) void AppSession.messageRecovery.retire(previous);
    const oldClicks = AppSession.clicks; AppSession.clicks = undefined; oldClicks?.stop();
    if (!AppSession.messageRecovery.canTrack()) throw new Error('请先明确清理旧连接遗留提醒');
    const clicks: NotificationClickIntent = new NotificationClickIntent(service.notificationGroups, service.notificationDeliverySource,
      () => systemDateTime.getUptime(systemDateTime.TimeType.STARTUP), () => util.generateRandomUUID(false).toLowerCase(),
      () => AppSession.current === service && AppSession.clicks === clicks && service.auth.state === 'authorizationStateReady');
    AppSession.clicks = clicks;
    const actor: MessageNotificationDelivery = new MessageNotificationDelivery(service.notificationGroups, service.notificationDeliverySource,
      new NativeMessageNotificationAdapter(context, service.synthetic, clicks), () => service.notificationGroupSettings.enable(),
      () => AppSession.current === service && AppSession.messages === actor && service.auth.state === 'authorizationStateReady', AppSession.visible);
    AppSession.messageRecovery.track(actor);
    AppSession.messageService = service; AppSession.messages = actor; return actor;
  }
  static attachments: AttachmentFiles | undefined;
  static privacy: ContentWindowPolicy = new ContentWindowPolicy();
  static content: ContentProtection | undefined;
  static attachWindow(target: window.Window | undefined): void {
    if (target === AppSession.mainWindow) return;
    AppSession.mainWindow = target;
    AppSession.privacy.attach(target ? new PrivacyWindow(target) : undefined);
  }
  static incoming: IncomingLinks = new IncomingLinks();
  static music: MusicPlayer | undefined = undefined;
  private static musicPanels: Set<() => void> = new Set<() => void>();
  private static musicPanelListeners: Set<() => void> = new Set<() => void>();
  static get musicExpanded(): boolean { return AppSession.musicPanels.size > 0; }
  static subscribeMusicPanel(listener: () => void): () => void {
    AppSession.musicPanelListeners.add(listener); return () => { AppSession.musicPanelListeners.delete(listener); };
  }
  static expandMusicPanel(): () => void {
    const token = (): void => {};
    AppSession.musicPanels.add(token); AppSession.musicPanelListeners.forEach(listener => listener());
    return () => { if (AppSession.musicPanels.delete(token)) AppSession.musicPanelListeners.forEach(listener => listener()); };
  }
  static musicPlayer(context: common.UIAbilityContext): MusicPlayer {
    if (!AppSession.music) {
      const player = new MusicPlayer(new MusicSession(context,
      track => musicNeedsPrivacy(track, AppSession.privacy.has('manual') || AppSession.privacy.has('app-lock'), AppSession.current?.store.getChat(track.sourceChatId || 0)),
      listener => {
        const unprivacy = AppSession.privacy.subscribe(listener), unstore = AppSession.current?.store.subscribeProtection(listener);
        return () => { unprivacy(); unstore?.(); };
      }));
      AppSession.music = player;
      player.subscribe(() => {
        const service = AppSession.current, snapshot = player.snapshot(), track = snapshot.track;
        if (!service || track?.kind !== 'voice') return;
        service.voiceReceipts.heard(snapshot, () => {
          const current = AppSession.music?.snapshot();
          return AppSession.current === service && AppSession.music === player && current?.state === 'playing' && current.track?.id === track.id && current.track.sourceChatId === track.sourceChatId && current.track.sourceMessageId === track.sourceMessageId;
        }).catch(() => {});
      });
    }
    return AppSession.music;
  }
  private static host: SessionHost<TelegramService> = new SessionHost<TelegramService>();
  static get current(): TelegramService | undefined { return AppSession.host.current; }
  static async connect(service: TelegramService): Promise<void> {
    if (!AppSession.visible) throw new Error('请先解锁应用');
    if (AppSession.current?.ephemeralPhotos?.hasResource()) throw new Error('请先关闭并清理上次受限图片查看');
    const clicks = AppSession.clicks; AppSession.clicks = undefined; clicks?.stop(); AppSession.incoming.discardNotifications();
    const messages = AppSession.messages; AppSession.messages = undefined; AppSession.messageService = undefined;
    if (messages) await AppSession.messageRecovery.retire(messages);
    if (AppSession.current !== service) await AppSession.retireSounds(AppSession.current);
    await AppSession.host.connect(service);
    service.setVisible(AppSession.visible);
    AppSession.content?.stop(); AppSession.content = new ContentProtection(service.store, AppSession.privacy);
  }
  static get visible(): boolean {
    const state = AppSession.lock?.snapshot();
    return AppSession.foreground && !!state?.ready && !state.locked && (!state.enabled || AppSession.privacy.snapshot().canRevealProtected);
  }
  static set visible(value: boolean) { AppSession.foreground = value; AppSession.lock?.visibility(value); AppSession.syncLockVisibility(); }
  static mediaPause: (() => void) | undefined = undefined;
  static recordingCancel: (() => void) | undefined = undefined;
  static mainWindow: window.Window | undefined = undefined;
  static darkWindow: boolean = false;
  private static toneListeners: Set<(dark: boolean) => void> = new Set<(dark: boolean) => void>();
  private static toneWork: Promise<void> = Promise.resolve();
  static subscribeTone(listener: (dark: boolean) => void): () => void {
    AppSession.toneListeners.add(listener); return () => { AppSession.toneListeners.delete(listener); };
  }

  static windowTone(dark: boolean): Promise<void> {
    AppSession.darkWindow = dark;
    AppSession.toneListeners.forEach(listener => listener(dark));
    AppSession.toneWork = AppSession.toneWork.then(async () => {
    if (dark !== AppSession.darkWindow) return;
    try {
      await AppSession.mainWindow?.setWindowSystemBarProperties({
        statusBarColor: '#00000000', navigationBarColor: '#00000000',
        statusBarContentColor: dark ? '#F3F7FF' : '#23334B',
        navigationBarContentColor: dark ? '#F3F7FF' : '#23334B'
      });
    } catch (_) { /* Keep content usable if the window has already been destroyed. */ }
    });
    return AppSession.toneWork;
  }

  static async defaultOrientation(): Promise<void> {
    try { await AppSession.mainWindow?.setPreferredOrientation(window.Orientation.AUTO_ROTATION_RESTRICTED); }
    catch (_) { /* Desktop windows may not provide rotation APIs. */ }
  }

  static async stopPlayback(): Promise<void> {
    AppSession.recordingCancel?.();
    AppSession.mediaPause?.();
    const music = AppSession.music; AppSession.music = undefined;
    await music?.close();
  }
  static async stop(): Promise<void> {
    const ephemeral = AppSession.current?.ephemeralPhotos;
    if (ephemeral?.hasResource()) await ephemeral.close();
    const clicks = AppSession.clicks; AppSession.clicks = undefined; clicks?.stop(); AppSession.incoming.discardNotifications();
    const messages = AppSession.messages; AppSession.messages = undefined; AppSession.messageService = undefined;
    if (messages) await AppSession.messageRecovery.retire(messages);
    await AppSession.retireSounds(AppSession.current);
    try { await AppSession.stopPlayback(); } finally {
      try { await AppSession.host.stop(); } finally { AppSession.content?.stop(); AppSession.content = undefined; }
    }
  }
}
