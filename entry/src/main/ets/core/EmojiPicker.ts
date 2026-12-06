import { asObject } from './Models';
import { TdClient } from './TdClient';

export interface EmojiChoice { emoji: string; label: string; }
export const emojiGroups = ['表情', '手势', '自然', '日常'];
const catalog: string[][] = [
  ['😀 笑脸 happy', '😂 笑哭 laugh', '🥹 感动 moved', '🥰 喜爱 love', '😎 酷 cool', '🤔 思考 think', '😴 睡觉 sleep', '😢 难过 sad', '🥳 庆祝 party', '😮 惊讶 wow', '🙃 倒脸 upside', '🤩 星星眼 star'],
  ['👍 赞 like', '👋 挥手 hello', '👏 鼓掌 clap', '🙏 谢谢 thanks', '🤝 握手 handshake', '💪 加油 strong', '✌️ 胜利 victory', '🫶 比心 heart', '👌 好的 okay', '🤞 祝愿 luck', '👀 看看 eyes', '🙌 欢呼 cheer'],
  ['🌞 太阳 sun', '🌙 月亮 moon', '⭐ 星星 star', '🌈 彩虹 rainbow', '🌸 花 flower', '🍀 好运 clover', '🌊 海浪 wave', '🐱 猫 cat', '🐶 狗 dog', '🐼 熊猫 panda', '🦋 蝴蝶 butterfly', '❄️ 雪 snow'],
  ['❤️ 红心 love', '🎉 礼花 party', '🎁 礼物 gift', '🎂 生日蛋糕 birthday', '☕ 咖啡 coffee', '🍵 茶 tea', '🎵 音乐 music', '📷 相机 camera', '📚 书 books', '🚀 火箭 rocket', '💡 想法 idea', '⚽ 足球 football']
];

export function localEmojis(query: string = '', group: number = 0): EmojiChoice[] {
  const needle = query.trim().toLowerCase();
  const entries = needle ? catalog.flat() : catalog[group] || [];
  return entries.filter(entry => !needle || entry.toLowerCase().includes(needle)).map(entry => {
    const [emoji, label] = entry.split(' ');
    return { emoji, label };
  });
}

// Match a single Unicode emoji sequence, including flags, keycaps, skin tones and joined families.
export function isPickerEmoji(value: unknown): value is string {
  if (typeof value !== 'string' || !value || value.length > 64) return false;
  return /^(?:\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}[\uFE0E\uFE0F]?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}[\uFE0E\uFE0F]?\p{Emoji_Modifier}?)*(?:[\u{E0020}-\u{E007E}]+\u{E007F})?)$/u.test(value) && !/\s/.test(value);
}

export async function searchEmojiKeywords(client: TdClient, query: string): Promise<EmojiChoice[]> {
  const text = query.trim();
  if (!text || Array.from(text).length > 64 || /[\u0000-\u001f\u007f]/.test(text)) throw new Error('请输入 1 至 64 字的关键词');
  const result = await client.request('searchEmojis', { text, input_language_codes: ['zh', 'en'] });
  if (result['@type'] !== 'emojiKeywords' || !Array.isArray(result.emoji_keywords)) throw new Error('表情词库暂不可用');
  const choices = localEmojis(text), seen = new Set(choices.map(choice => choice.emoji));
  for (const raw of result.emoji_keywords.slice(0, 2048)) {
    const item = asObject(raw);
    if (choices.length >= 64) break;
    if (item['@type'] !== 'emojiKeyword' || !isPickerEmoji(item.emoji) || seen.has(item.emoji)) continue;
    choices.push({ emoji: item.emoji, label: text });
    seen.add(item.emoji);
  }
  return choices;
}
