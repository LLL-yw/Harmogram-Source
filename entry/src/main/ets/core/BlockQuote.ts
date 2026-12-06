import { asObject, numberValue } from './Models';
import type { TdObject } from './Models';
import { styleText, textBoundary } from './TextStyles';
import { textParts } from './BlockCode';
export interface MessageTextPart { start: number; end: number; text: string; entities: TdObject[]; kind: 'plain' | 'code' | 'quote'; language: string; expandable?: boolean; }
const type = (entity: TdObject): string => asObject(entity.type)['@type'];
const visual = (entity: TdObject): boolean => ['textEntityTypeBold', 'textEntityTypeItalic', 'textEntityTypeUnderline', 'textEntityTypeStrikethrough'].includes(type(entity));
const quote = (entity: TdObject): boolean => type(entity) === 'textEntityTypeBlockQuote';
const quoteLike = (entity: TdObject): boolean => quote(entity) || type(entity) === 'textEntityTypeExpandableBlockQuote';
const clone = (entity: TdObject): TdObject => JSON.parse(JSON.stringify(entity)) as TdObject;
export function quoteText(text: string, entities: TdObject[], start: number, end: number, expandable: boolean = false): TdObject[] {
  styleText(text, entities, start, end, 'clear'); // Shared UTF-16, range, and entity validation; no mutation.
  const target: TdObject = expandable ? { '@type': 'textEntityTypeExpandableBlockQuote' } : { '@type': 'textEntityTypeBlockQuote' };
  const existing = entities.filter(quoteLike).slice().sort((a, b) => numberValue(a.offset) - numberValue(b.offset));
  if (existing.some((entity, index) => index > 0 && numberValue(entity.offset) < numberValue(existing[index - 1].offset) + numberValue(existing[index - 1].length))) throw new Error('已有引用相互重叠，请先处理原格式');
  if (start > 0 && text[start - 1] !== '\n' || end < text.length && text[end] !== '\n' && text[end - 1] !== '\n') throw new Error('引用请选择完整的行，或应用到全部输入');
  const result: TdObject[] = [];
  let exact = false;
  for (const entity of entities) {
    const left = numberValue(entity.offset), right = left + numberValue(entity.length);
    if (left >= end || right <= start) { result.push(clone(entity)); continue; }
    if (quoteLike(entity)) {
      if (left < start || right > end) throw new Error('请完整选择已有引用后再修改');
      if (left === start && right === end && type(entity) === target['@type']) exact = true;
      continue;
    }
    if (visual(entity)) {
      const points = [left, ...[start, end].filter(point => point > left && point < right), right];
      for (let i = 0; i < points.length - 1; i++) result.push({ ...clone(entity), offset: points[i], length: points[i + 1] - points[i] });
    } else {
      const supported = ['textEntityTypeCode', 'textEntityTypeTextUrl', 'textEntityTypeUrl', 'textEntityTypeMention', 'textEntityTypeMentionName', 'textEntityTypeEmailAddress', 'textEntityTypePhoneNumber', 'textEntityTypeBotCommand', 'textEntityTypeHashtag', 'textEntityTypeCashtag'].includes(type(entity));
      if (!supported || left < start || right > end) throw new Error('此范围与代码块、剧透或其他不兼容格式重叠，请调整选择');
      result.push(clone(entity));
    }
  }
  if (!exact) result.push({ '@type': 'textEntity', offset: start, length: end - start, type: target });
  if (result.length > 256) throw new Error('组合格式过多，请减少所选范围');
  return result.sort((a, b) => numberValue(a.offset) - numberValue(b.offset) || numberValue(b.length) - numberValue(a.length) || type(a).localeCompare(type(b)));
}
export function messageTextParts(text: string, entities: TdObject[] = []): MessageTextPart[] {
  const fallback = (): MessageTextPart[] => textParts(text, entities).map(part => ({ start: part.start, end: part.end, text: part.text, entities: part.entities, kind: part.block ? 'code' : 'plain', language: part.language }));
  const quotes = entities.filter(quoteLike).slice().sort((a, b) => numberValue(a.offset) - numberValue(b.offset));
  if (!quotes.length || entities.length > 256 || quotes.some((entity, index) => !Number.isSafeInteger(entity.offset) || !Number.isSafeInteger(entity.length) || numberValue(entity.length) <= 0 || !textBoundary(text, numberValue(entity.offset, -1)) || !textBoundary(text, numberValue(entity.offset) + numberValue(entity.length)) || index > 0 && numberValue(entity.offset) < numberValue(quotes[index - 1].offset) + numberValue(quotes[index - 1].length))) return fallback();
  // A continuous entity crossing a quote boundary cannot be safely repartitioned.
  if (entities.some(entity => !quoteLike(entity) && !visual(entity) && quotes.some(q => {
    const left = numberValue(entity.offset), right = left + numberValue(entity.length), start = numberValue(q.offset), end = start + numberValue(q.length);
    return left < end && right > start && (left < start || right > end);
  }))) return fallback();
  const parts: MessageTextPart[] = [];
  const append = (start: number, end: number, quoted: boolean, expandable: boolean = false): void => {
    if (end <= start) return;
    const inside: TdObject[] = [];
    for (const entity of entities) {
      const left = numberValue(entity.offset), right = left + numberValue(entity.length);
      if (quoteLike(entity) || !Number.isSafeInteger(entity.offset) || !Number.isSafeInteger(entity.length) || right <= start || left >= end) continue;
      if ((left < start || right > end) && !visual(entity)) continue;
      const clippedStart = Math.max(start, left), clippedEnd = Math.min(end, right);
      if (textBoundary(text, clippedStart) && textBoundary(text, clippedEnd)) inside.push({ ...clone(entity), offset: clippedStart - start, length: clippedEnd - clippedStart });
    }
    const body = text.slice(start, end);
    if (quoted) parts.push({ start, end, text: body, entities: inside, kind: 'quote', language: '', expandable });
    else for (const part of textParts(body, inside)) parts.push({ start: start + part.start, end: start + part.end, text: part.text, entities: part.entities, kind: part.block ? 'code' : 'plain', language: part.language });
  };
  let offset = 0;
  for (const entity of quotes) { const start = numberValue(entity.offset), end = start + numberValue(entity.length); append(offset, start, false); append(start, end, true, type(entity) === 'textEntityTypeExpandableBlockQuote'); offset = end; }
  append(offset, text.length, false); return parts;
}
