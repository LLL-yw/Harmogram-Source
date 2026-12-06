export interface UnsupportedContent { title: string; description: string; hint: string; hasCaption: boolean; restricted: boolean; }
export function unsupportedContent(value: unknown, restricted: boolean = false): UnsupportedContent {
  const content = typeof value === 'object' && value !== null && !Array.isArray(value) ? value as { [key: string]: unknown } : {};
  const type = typeof content['@type'] === 'string' ? String(content['@type']) : '';
  const caption = typeof content.caption === 'object' && content.caption !== null ? content.caption as { [key: string]: unknown } : {};
  const hasCaption = typeof caption.text === 'string' && caption.text.length > 0;
  if (type.startsWith('messageExpired')) return { title: '内容已过期', description: '原媒体已不可用。', hint: '请以聊天中的过期状态为准。', hasCaption: false, restricted: true };
  if (restricted) return { title: '受限内容', description: '此消息带有有效期或访问限制。', hint: '可在消息菜单核对当前允许的操作。', hasCaption, restricted: true };
  const labels: { [key: string]: string[] } = {
    messageSticker: ['贴纸', '此版本尚未接入贴纸渲染和贴纸集交互。'],
    messageVideoNote: ['圆形视频消息', '此版本尚未接入普通圆形视频的持续播放。'],
    messageLocation: ['位置消息', '此版本尚未接入地图和实时位置交互。'],
    messageVenue: ['地点卡片', '此版本尚未接入地点详情和地图。'],
    messageContact: ['联系人卡片', '此版本尚未接入消息内联系人卡片的完整操作。'],
    messageStory: ['限时动态', '此版本尚未接入限时动态浏览。'],
    messageGame: ['机器人游戏', '此版本尚未接入游戏与计分。'],
    messageInvoice: ['付款请求', '此版本尚未接入付款确认。'],
    messagePaidMedia: ['付费媒体', '此版本尚未接入付费媒体查看和购买。'],
    messageChecklist: ['交互清单', '此版本尚未接入清单内容和勾选操作。'],
    messageUnsupported: ['新消息类型', '当前客户端尚不能解释这类消息。']
  };
  if (['messagePhoto', 'messageVideo', 'messageVoiceNote', 'messageAudio', 'messageAnimation', 'messageDocument', 'messagePoll'].includes(type)) return {
    title: '媒体资料暂不可用', description: '消息资料不完整或格式不在当前支持范围，无法建立可靠的查看来源。', hint: '可重新进入聊天刷新；仍不可用时，请使用支持该内容的客户端核对。', hasCaption, restricted: false };
  const known = labels[type], label = Array.isArray(known) ? known : ['暂未支持的消息', '此版本尚未接入这类消息的完整展示和操作。'];
  return { title: label[0], description: label[1], hint: '可在支持此内容的客户端查看完整消息；原消息仍保留。', hasCaption, restricted: false };
}
