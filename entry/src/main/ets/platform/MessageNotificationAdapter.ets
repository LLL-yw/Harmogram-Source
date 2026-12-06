import { common, wantAgent, Want, WantAgent } from '@kit.AbilityKit';
import { notificationManager } from '@kit.NotificationKit';
import { deviceInfo, BusinessError } from '@kit.BasicServicesKit';
import { util } from '@kit.ArkTS';
import { GenericMessageNotificationAdapter, MessageNotificationReference, genericMessageNotificationContent, genericMessageNotificationLabel, isOwnedGenericMessageNotification, supportsSilentMessageNotification, genericMessageNotificationAlreadyAbsent, messageNotificationAgentAlreadyInvalid } from '../core/GenericMessageNotification';
import { NotificationClickIntent } from '../core/NotificationClickIntent';
import { OwnedNotificationAgent } from '../core/OwnedNotificationAgent';

export class NativeMessageNotificationAdapter implements GenericMessageNotificationAdapter {
  private static requestCode: number = 2000000000;
  private context: common.UIAbilityContext;
  private synthetic: boolean;
  private label: string;
  private clicks: NotificationClickIntent;
  private agent: OwnedNotificationAgent<WantAgent>;
  constructor(context: common.UIAbilityContext, synthetic: boolean, clicks: NotificationClickIntent) {
    this.context = context; this.synthetic = synthetic; this.label = genericMessageNotificationLabel(util.generateRandomUUID(false).toLowerCase());
    this.clicks = clicks;
    this.agent = new OwnedNotificationAgent<WantAgent>({
      create: async (uri: string | undefined, requestCode: number): Promise<WantAgent> => {
        const target: Want = { bundleName: this.context.abilityInfo.bundleName, abilityName: this.context.abilityInfo.name };
        if (uri) target.uri = uri;
        return wantAgent.getWantAgent({ wants: [target], actionType: wantAgent.OperationType.START_ABILITY, requestCode,
          actionFlags: [wantAgent.WantAgentFlags.CONSTANT_FLAG, wantAgent.WantAgentFlags.CANCEL_PRESENT_FLAG] });
      },
      cancel: async (agent: WantAgent): Promise<void> => {
        try { await wantAgent.cancel(agent); }
        catch (error) { if (!messageNotificationAgentAlreadyInvalid((error as BusinessError).code)) throw new Error('提醒点击资源清理暂无法确认'); }
      }
    });
  }
  enabled(): Promise<boolean> { return notificationManager.isNotificationEnabled(); }
  supportsSilent(): boolean { return supportsSilentMessageNotification(deviceInfo.sdkApiVersion); }
  async initialize(current: () => boolean): Promise<void> {
    const active = await notificationManager.getActiveNotifications();
    if (!current() || active.length > 1000) throw new Error('提醒初始化已失效');
    for (const item of active) {
      if (!current()) throw new Error('提醒初始化已失效');
      if (isOwnedGenericMessageNotification(item.id, item.label) && item.label) await this.cancelLabel(item.label);
    }
  }
  async publish(silent: boolean, current: () => boolean, reference: MessageNotificationReference): Promise<void> {
    if (silent && !this.supportsSilent()) throw new Error('当前系统不支持逐条静默控制');
    const content = genericMessageNotificationContent(this.synthetic);
    const uri = this.clicks.issue(reference.groupId, reference.notificationId, reference.sourceToken);
    const agent = await this.agent.prepare(uri, ++NativeMessageNotificationAdapter.requestCode, current);
    if (!current()) throw new Error('提醒来源已失效');
    const request: notificationManager.NotificationRequest = { id: content.id, label: this.label,
      notificationSlotType: notificationManager.SlotType.SOCIAL_COMMUNICATION,
      content: { notificationContentType: notificationManager.ContentType.NOTIFICATION_CONTENT_BASIC_TEXT, normal: { title: content.title, text: content.text } },
      wantAgent: agent, tapDismissed: true, isAlertOnce: true };
    // Pinned notificationFlags.d.ts defines TYPE_CLOSE=2; writable since API23.
    if (silent) request.notificationFlags = { soundEnabled: 2, vibrationEnabled: 2 };
    await notificationManager.publish(request);
  }
  private async cancelLabel(label: string): Promise<void> {
    const id = genericMessageNotificationContent().id;
    if (!isOwnedGenericMessageNotification(id, label)) throw new Error('提醒清理来源无法确认');
    try { await notificationManager.cancel(id, label); }
    catch (error) { if (!genericMessageNotificationAlreadyAbsent((error as BusinessError).code)) throw new Error('提醒清理暂无法确认'); }
  }
  async cancel(): Promise<void> {
    this.clicks.clearPublished();
    let failed: boolean = false;
    try { await this.cancelLabel(this.label); } catch (_) { failed = true; }
    try { await this.agent.clear(); } catch (_) { failed = true; }
    if (failed) throw new Error('提醒或点击资源清理暂无法确认');
  }
}
