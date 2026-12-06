import { asObject, numberValue, textValue } from './Models';
import type { TdObject } from './Models';
import { textBoundary, styleText } from './TextStyles';
export interface TextPart { start: number; end: number; text: string; entities: TdObject[]; block: boolean; language: string; }
const isBlock = (entity: TdObject): boolean => ['textEntityTypePre', 'textEntityTypePreCode'].includes(asObject(entity.type)['@type']);
export function codeLanguage(language: string): string {
  if (typeof language !== 'string' || !/^[A-Za-z0-9_+#.-]{0,32}$/.test(language)) throw new Error('语言标注最多32个字母、数字或 _ + # . -，可留空');
  return language;
}
export function blockLanguage(entities: TdObject[], start: number, end: number): string {
  const entity = entities.find(value => isBlock(value) && value.offset === start && numberValue(value.length) === end - start);
  const language = textValue(asObject(entity?.type).language);
  return /^[A-Za-z0-9_+#.-]{0,32}$/.test(language) ? language : '';
}
export function blockCodeText(text: string, entities: TdObject[], start: number, end: number, language: string): TdObject[] {
  codeLanguage(language);
  // Reuse the common UTF-16/entity bounds and budget checks before any mutation.
  const cleared = styleText(text, entities, start, end, 'clear');
  if (start > 0 && text[start - 1] !== '\n' || end < text.length && text[end] !== '\n' && text[end - 1] !== '\n') throw new Error('代码块请选择完整的行，或应用到全部输入');
  for (const entity of entities) {
    const offset = numberValue(entity.offset), limit = offset + numberValue(entity.length), type = asObject(entity.type)['@type'];
    if (offset >= end || limit <= start) continue;
    if (isBlock(entity)) { if (offset < start || limit > end) throw new Error('请完整选择已有代码块后再修改'); }
    else if (!['textEntityTypeBold', 'textEntityTypeItalic', 'textEntityTypeUnderline', 'textEntityTypeStrikethrough', 'textEntityTypeCode'].includes(type)) throw new Error('代码块不能与链接、提及或其他实体重叠');
  }
  const exact = entities.find(entity => isBlock(entity) && entity.offset === start && numberValue(entity.length) === end - start);
  const toggledOff = exact !== undefined && blockLanguage([exact], start, end) === language;
  const result = cleared.filter(entity => !isBlock(entity) || numberValue(entity.offset) >= end || numberValue(entity.offset) + numberValue(entity.length) <= start);
  if (!toggledOff) result.push({ '@type': 'textEntity', offset: start, length: end - start, type: language ? { '@type': 'textEntityTypePreCode', language } : { '@type': 'textEntityTypePre' } });
  if (result.length > 256) throw new Error('组合格式过多，请减少所选范围');
  return result.sort((a, b) => numberValue(a.offset) - numberValue(b.offset) || numberValue(b.length) - numberValue(a.length));
}
export function textParts(text: string, entities: TdObject[] = []): TextPart[] {
  const plain = (): TextPart[] => text ? [{ start: 0, end: text.length, text, entities: entities.length <= 256 ? JSON.parse(JSON.stringify(entities)) as TdObject[] : [], block: false, language: '' }] : [];
  if (entities.length > 256) return plain();
  const blocks = entities.filter(entity => isBlock(entity) && Number.isSafeInteger(entity.offset) && Number.isSafeInteger(entity.length) && numberValue(entity.length) > 0 && textBoundary(text, numberValue(entity.offset, -1)) && textBoundary(text, numberValue(entity.offset) + numberValue(entity.length)))
    .slice().sort((a, b) => numberValue(a.offset) - numberValue(b.offset));
  if (!blocks.length || blocks.some((entity, index) => index > 0 && numberValue(entity.offset) < numberValue(blocks[index - 1].offset) + numberValue(blocks[index - 1].length))) return plain();
  const parts: TextPart[] = []; let offset = 0;
  const append = (start: number, end: number, block: boolean, language: string): void => {
    if (end <= start) return;
    const inside: TdObject[] = [];
    if (!block) for (const entity of entities) {
      const offset = numberValue(entity.offset), limit = offset + numberValue(entity.length);
      if (isBlock(entity) || !Number.isSafeInteger(entity.offset) || !Number.isSafeInteger(entity.length) || limit <= start || offset >= end) continue;
      const visual = ['textEntityTypeBold', 'textEntityTypeItalic', 'textEntityTypeUnderline', 'textEntityTypeStrikethrough'].includes(asObject(entity.type)['@type']);
      if (offset < start || limit > end) { if (!visual) continue; }
      const left = Math.max(start, offset), right = Math.min(end, limit);
      if (textBoundary(text, left) && textBoundary(text, right)) inside.push({ ...JSON.parse(JSON.stringify(entity)) as TdObject, offset: left - start, length: right - left });
    }
    parts.push({ start, end, text: text.slice(start, end), entities: inside, block, language });
  };
  for (const entity of blocks) { const start = numberValue(entity.offset), end = start + numberValue(entity.length); append(offset, start, false, ''); append(start, end, true, blockLanguage([entity], start, end)); offset = end; }
  append(offset, text.length, false, ''); return parts;
}
