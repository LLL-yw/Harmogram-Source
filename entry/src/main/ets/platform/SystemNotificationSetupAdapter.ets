import { common, wantAgent, WantAgent } from '@kit.AbilityKit';
import { notificationManager } from '@kit.NotificationKit';
import { deviceInfo, BusinessError } from '@kit.BasicServicesKit';
import { util } from '@kit.ArkTS';
import { SystemNotificationSetupAdapter, systemNotificationTestContent, systemNotificationSoundTestContent, notificationTestSoundResource, supportsLocalNotificationSoundTest } from '../core/SystemNotificationSetup';
import { genericMessageNotificationAlreadyAbsent, messageNotificationAgentAlreadyInvalid } from '../core/GenericMessageNotification';
import { OwnedLocalNotificationTest, LocalNotificationTestKind, isOwnedLocalNotificationTest } from '../core/OwnedLocalNotificationTest';

export class NativeSystemNotificationSetup implements SystemNotificationSetupAdapter {
  private static owners: Set<OwnedLocalNotificationTest<WantAgent>> = new Set<OwnedLocalNotificationTest<WantAgent>>();
  private context: common.UIAbilityContext;
  private owner: OwnedLocalNotificationTest<WantAgent>;
  constructor(context: common.UIAbilityContext) {
    this.context = context;
    this.owner = new OwnedLocalNotificationTest<WantAgent>({
      create: async (requestCode: number, uri: string): Promise<WantAgent> => wantAgent.getWantAgent({
        wants: [{ bundleName: this.context.abilityInfo.bundleName, abilityName: this.context.abilityInfo.name, uri }],
        actionType: wantAgent.OperationType.START_ABILITY, requestCode,
        actionFlags: [wantAgent.WantAgentFlags.CONSTANT_FLAG, wantAgent.WantAgentFlags.CANCEL_PRESENT_FLAG]
      }),
      publish: async (kind: LocalNotificationTestKind, label: string, agent: WantAgent): Promise<void> => {
        const content = kind === 'sound' ? systemNotificationSoundTestContent() : systemNotificationTestContent();
        const request: notificationManager.NotificationRequest = { id: content.id, label,
          notificationSlotType: notificationManager.SlotType.OTHER_TYPES,
          content: { notificationContentType: notificationManager.ContentType.NOTIFICATION_CONTENT_BASIC_TEXT,
            normal: { title: content.title, text: content.text } }, wantAgent: agent, tapDismissed: true, isAlertOnce: true };
        if (kind === 'sound') request.sound = notificationTestSoundResource();
        await notificationManager.publish(request);
      },
      cancelCard: async (kind: LocalNotificationTestKind, label: string): Promise<void> => { await this.cancelCard(kind, label); },
      cancelAgent: async (agent: WantAgent): Promise<void> => {
        try { await wantAgent.cancel(agent); }
        catch (error) { if (!messageNotificationAgentAlreadyInvalid((error as BusinessError).code)) throw new Error('本地测试点击资源清理暂无法确认'); }
      }
    }, () => util.generateRandomUUID(false).toLowerCase());
  }
  enabled(): Promise<boolean> { return notificationManager.isNotificationEnabled(); }
  requestPermission(): Promise<void> { return notificationManager.requestEnableNotification(this.context); }
  async openSettings(): Promise<void> { if (deviceInfo.sdkApiVersion < 13) throw new Error('系统通知设置入口暂不可用'); await notificationManager.openNotificationSettings(this.context); }
  publishTest(current: () => boolean): Promise<void> { return this.publish('normal', current); }
  supportsSoundTest(): boolean { return supportsLocalNotificationSoundTest(deviceInfo.sdkApiVersion); }
  publishSoundTest(current: () => boolean): Promise<void> {
    if (!this.supportsSoundTest()) return Promise.reject(new Error('当前系统暂不支持逐条声音测试'));
    return this.publish('sound', current);
  }
  private async publish(kind: LocalNotificationTestKind, current: () => boolean): Promise<void> {
    if (!NativeSystemNotificationSetup.owners.has(this.owner) && NativeSystemNotificationSetup.owners.size >= 16) throw new Error('请先明确清理本地测试提醒');
    NativeSystemNotificationSetup.owners.add(this.owner);
    try { await this.owner.publish(kind, current); }
    finally { if (this.owner.clean()) NativeSystemNotificationSetup.owners.delete(this.owner); }
  }
  private async cancelCard(kind: LocalNotificationTestKind, label: string): Promise<void> {
    const content = kind === 'sound' ? systemNotificationSoundTestContent() : systemNotificationTestContent();
    if (!isOwnedLocalNotificationTest(kind, content.id, label)) throw new Error('本地测试清理范围无效');
    try { await notificationManager.cancel(content.id, label); }
    catch (error) { if (!genericMessageNotificationAlreadyAbsent((error as BusinessError).code)) throw new Error('本地测试卡片清理暂无法确认'); }
  }
  private async clear(kind: LocalNotificationTestKind, current?: () => boolean): Promise<void> {
    const guard = (): void => { if (current && current() !== true) throw new Error('本地测试页面已关闭'); };
    guard();
    let failed: boolean = false;
    const owners: OwnedLocalNotificationTest<WantAgent>[] = Array.from(NativeSystemNotificationSetup.owners);
    if (!owners.includes(this.owner)) owners.push(this.owner);
    for (const owner of owners) {
      guard();
      try { await owner.clear(kind); } catch (_) { failed = true; }
      if (owner.clean()) NativeSystemNotificationSetup.owners.delete(owner);
    }
    if (!failed) try {
      guard();
      const active = await notificationManager.getActiveNotifications();
      guard();
      if (active.length > 1000) throw new Error();
      for (const item of active) {
        guard();
        if (isOwnedLocalNotificationTest(kind, item.id, item.label) && item.label) await this.cancelCard(kind, item.label);
      }
    } catch (_) { failed = true; }
    if (failed) throw new Error('本地测试资源清理暂无法确认，请明确重试');
  }
  cancelTest(current?: () => boolean): Promise<void> { return this.clear('normal', current); }
  cancelSoundTest(current?: () => boolean): Promise<void> { return this.clear('sound', current); }
  async close(): Promise<void> {
    // Only this page's exact resources. Failed owners remain bounded and
    // reachable for an explicit clear on a later page; no automatic retry.
    try { await this.owner.stop(); }
    finally { if (this.owner.clean()) NativeSystemNotificationSetup.owners.delete(this.owner); }
  }
}
