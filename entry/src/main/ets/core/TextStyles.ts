import { asObject, numberValue } from './Models';
import type { TdObject } from './Models';

export type TextStyle = 'bold' | 'italic' | 'underline' | 'strike' | 'code' | 'clear';
export interface TextRun { start: number; end: number; text: string; bold: boolean; italic: boolean; underline: boolean; strike: boolean; mono: boolean; }
const styleTypes: { [key: string]: string } = { bold: 'textEntityTypeBold', italic: 'textEntityTypeItalic', underline: 'textEntityTypeUnderline', strike: 'textEntityTypeStrikethrough' };
const plain = (text: string): TextRun => ({ start: 0, end: text.length, text, bold: false, italic: false, underline: false, strike: false, mono: false });
export function textBoundary(text: string, offset: number): boolean {
  return Number.isSafeInteger(offset) && offset >= 0 && offset <= text.length && !(offset > 0 && offset < text.length &&
    text.charCodeAt(offset - 1) >= 0xD800 && text.charCodeAt(offset - 1) <= 0xDBFF && text.charCodeAt(offset) >= 0xDC00 && text.charCodeAt(offset) <= 0xDFFF);
}
function valid(text: string, entity: TdObject): boolean {
  return Number.isSafeInteger(entity.offset) && Number.isSafeInteger(entity.length) && numberValue(entity.length) > 0 &&
    textBoundary(text, numberValue(entity.offset, -1)) && textBoundary(text, numberValue(entity.offset) + numberValue(entity.length));
}
function typeOf(entity: TdObject): string { return asObject(entity.type)['@type']; }

// Entity ranges are UTF-16, exactly like TDLib. Segments always reconstruct the original text.
export function textRuns(text: string, entities: TdObject[] = [], extra: number[] = []): TextRun[] {
  if (!text) return [];
  if (entities.length > 256) return [plain(text)];
  const safe = entities.filter(entity => valid(text, entity));
  const boundaries = new Set<number>([0, text.length, ...extra.filter(value => textBoundary(text, value))]);
  safe.forEach(entity => { boundaries.add(numberValue(entity.offset)); boundaries.add(numberValue(entity.offset) + numberValue(entity.length)); });
  const events = new Map<number, number[]>();
  safe.forEach(entity => {
    const type = typeOf(entity), style = [styleTypes.bold, styleTypes.italic, styleTypes.underline, styleTypes.strike].indexOf(type);
    const flag = style >= 0 ? style + 1 : ['textEntityTypeCode', 'textEntityTypePre', 'textEntityTypePreCode'].includes(type) ? 5 : 0;
    if (!flag) return;
    const start = numberValue(entity.offset), end = start + numberValue(entity.length);
    events.set(start, (events.get(start) || []).concat([flag])); events.set(end, (events.get(end) || []).concat([-flag]));
  });
  const points = Array.from(boundaries).sort((a, b) => a - b), runs: TextRun[] = [], counts = [0, 0, 0, 0, 0];
  for (let index = 0; index < points.length - 1; index++) {
    const start = points[index], end = points[index + 1];
    (events.get(start) || []).forEach(flag => { counts[Math.abs(flag) - 1] += flag > 0 ? 1 : -1; });
    runs.push({ start, end, text: text.slice(start, end), bold: counts[0] > 0, italic: counts[1] > 0, underline: counts[2] > 0, strike: counts[3] > 0, mono: counts[4] > 0 });
  }
  return runs;
}

export function styleText(text: string, entities: TdObject[], start: number, end: number, style: TextStyle): TdObject[] {
  if (!text.trim() || !textBoundary(text, start) || !textBoundary(text, end) || end <= start) throw new Error('请选择完整的文字或表情范围');
  if (!['bold', 'italic', 'underline', 'strike', 'code', 'clear'].includes(style)) throw new Error('此文字样式暂不支持');
  if (entities.length > 256 || entities.some(entity => !valid(text, entity) || !typeOf(entity))) throw new Error('现有文字格式过多或位置无效，请先处理原格式');
  const overlaps = (entity: TdObject): boolean => numberValue(entity.offset) < end && numberValue(entity.offset) + numberValue(entity.length) > start;
  if (style === 'code' && entities.some(entity => overlaps(entity) && !Object.values(styleTypes).includes(typeOf(entity)) && typeOf(entity) !== 'textEntityTypeCode' && !(['textEntityTypeBlockQuote', 'textEntityTypeExpandableBlockQuote'].includes(typeOf(entity)) && numberValue(entity.offset) <= start && numberValue(entity.offset) + numberValue(entity.length) >= end))) {
    throw new Error('等宽代码不能与链接、提及或其他实体重叠，请选择其他文字');
  }
  if (style !== 'clear' && style !== 'code' && entities.some(entity => ['textEntityTypeCode', 'textEntityTypePre', 'textEntityTypePreCode'].includes(typeOf(entity)) && overlaps(entity))) {
    throw new Error('代码文字不能叠加此类格式，请选择其他文字');
  }
  const runs = textRuns(text, entities, [start, end]);
  const selected = runs.filter(run => run.start >= start && run.end <= end);
  const hasCode = (run: TextRun): boolean => entities.some(entity => typeOf(entity) === 'textEntityTypeCode' && numberValue(entity.offset) <= run.start && numberValue(entity.offset) + numberValue(entity.length) >= run.end);
  const remove = style === 'code' ? selected.every(hasCode) : style !== 'clear' && selected.every(run => run[style] === true);
  const result: TdObject[] = entities.filter(entity => !Object.values(styleTypes).includes(typeOf(entity)) && typeOf(entity) !== 'textEntityTypeCode')
    .filter(entity => !(style === 'clear' && ['textEntityTypePre', 'textEntityTypePreCode', 'textEntityTypeBlockQuote', 'textEntityTypeExpandableBlockQuote'].includes(typeOf(entity)) && numberValue(entity.offset) >= start && numberValue(entity.offset) + numberValue(entity.length) <= end))
    .map(entity => JSON.parse(JSON.stringify(entity)) as TdObject);
  let code: TdObject | undefined;
  for (const run of runs) {
    const inside = run.start >= start && run.end <= end;
    for (const name of ['bold', 'italic', 'underline', 'strike'] as const) {
      const enabled = inside && (style === 'clear' || style === 'code') ? false : inside && style === name ? !remove : run[name];
      if (enabled) result.push({ '@type': 'textEntity', offset: run.start, length: run.end - run.start, type: { '@type': styleTypes[name] } });
    }
    const codeEnabled = inside && style === 'clear' ? false : inside && style === 'code' ? !remove : hasCode(run);
    if (codeEnabled) {
      if (code && numberValue(code.offset) + numberValue(code.length) === run.start) code.length = run.end - numberValue(code.offset);
      else { code = { '@type': 'textEntity', offset: run.start, length: run.end - run.start, type: { '@type': 'textEntityTypeCode' } }; result.push(code); }
    } else code = undefined;
  }
  if (result.length > 256) throw new Error('组合格式过多，请减少所选范围或清除部分样式');
  return result.sort((a, b) => numberValue(a.offset) - numberValue(b.offset) || numberValue(b.length) - numberValue(a.length) || typeOf(a).localeCompare(typeOf(b)));
}
