import type { TelegramService } from './TelegramService';

export async function prepareAccountSwitch(service: TelegramService | undefined, close: () => Promise<void>, current: () => boolean): Promise<void> {
  if (!current()) throw new Error('账号切换已取消');
  if (service) {
    if (service.ephemeralPhotos.hasResource()) throw new Error('请先关闭并清理受限图片查看');
    const composer = service.composer.snapshot();
    if (service.sender.anyInFlight() || composer.sending || service.composer.hasLocalAttachments() || composer.editingId) throw new Error('请先完成发送、编辑或处理各会话的附件');
    if (service.topicComposer.hasDrafts() || service.comments.hasDrafts()) throw new Error('有未发送的话题或评论草稿，请处理后再切换');
    if (service.albums?.hasDrafts()) throw new Error('有未发送的相册草稿，请处理后再切换');
    await service.drafts.flushAll();
    if (!current() || service.drafts.hasUnsaved()) throw new Error('草稿尚未同步，请处理冲突或同步错误后切换');
  }
  await close();
}
