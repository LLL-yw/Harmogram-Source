import { AbilityConstant, UIAbility, Want } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';
import { AppSession } from '../platform/AppSession';
import { isLocalTestOpenUri } from '../core/OwnedLocalNotificationTest';

export default class EntryAbility extends UIAbility {
  onCreate(want: Want, _launchParam: AbilityConstant.LaunchParam): void { this.receiveLink(want); }
  onNewWant(want: Want, _launchParam: AbilityConstant.LaunchParam): void { this.receiveLink(want); }
  private receiveLink(want: Want): void {
    if (want.uri && !isLocalTestOpenUri(want.uri) && !AppSession.receiveNotification(want.uri)) AppSession.incoming.receive(want.uri);
  }
  onWindowStageCreate(stage: window.WindowStage): void {
    this.loadWindow(stage).catch((error: Error) => console.error(`[EntryAbility] Page load failed: ${error.message}`));
  }
  private async loadWindow(stage: window.WindowStage): Promise<void> {
    const mainWindow = stage.getMainWindowSync();
    AppSession.attachWindow(mainWindow);
    await AppSession.initializeLock(this.context);
    await AppSession.initializeProfiles(this.context);
    try { await mainWindow.setWindowLayoutFullScreen(true); } catch (_) {}
    await AppSession.defaultOrientation();
    await AppSession.windowTone(false);
    await stage.loadContent('pages/Index');
  }
  onForeground(): void { AppSession.visible = true; AppSession.messages?.visibility(AppSession.visible).catch(() => undefined); AppSession.current?.setVisible(AppSession.visible); }
  onBackground(): void {
    AppSession.recordingCancel?.();
    AppSession.visible = false; AppSession.mediaPause?.(); AppSession.current?.setVisible(false);
    AppSession.messages?.visibility(false).catch(() => undefined);
    if (!AppSession.music?.snapshot().backgroundReady) AppSession.music?.pause();
  }
  onWindowStageDestroy(): void { AppSession.lock?.lock(); AppSession.recordingCancel?.(); AppSession.attachWindow(undefined); }
  onDestroy(): void { AppSession.lock?.lock(); AppSession.incoming.clear(); AppSession.stop().catch(() => undefined); AppSession.attachWindow(undefined); }
}
