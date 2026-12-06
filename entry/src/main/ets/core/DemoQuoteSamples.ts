import type { TdObject } from './Models';
export const DEMO_QUOTE_FIRST: string = 'Quote A1\nQuote A2\nQuote A3\nQuote A4\nQuote A5\nQuote A6';
export const DEMO_QUOTE_MIDDLE: string = '\n\n两段合成引用可以分别展开。\n\n';
export const DEMO_QUOTE_SECOND: string = 'Quote B1\nQuote B2\nQuote B3\nQuote B4\nQuote B5\nQuote B6';
export function demoQuoteContent(): TdObject {
  return { '@type': 'messageText', text: { '@type': 'formattedText', text: DEMO_QUOTE_FIRST + DEMO_QUOTE_MIDDLE + DEMO_QUOTE_SECOND,
    entities: [
      { '@type': 'textEntity', offset: 0, length: DEMO_QUOTE_FIRST.length, type: { '@type': 'textEntityTypeExpandableBlockQuote' } },
      { '@type': 'textEntity', offset: DEMO_QUOTE_FIRST.length + DEMO_QUOTE_MIDDLE.length, length: DEMO_QUOTE_SECOND.length, type: { '@type': 'textEntityTypeExpandableBlockQuote' } }
    ] } };
}
