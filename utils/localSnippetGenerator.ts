import { ContentType, SnippetLength, SnippetLevel } from '../types';

const LINE_COUNT_MAP: Record<SnippetLength, [number, number]> = {
  short: [5, 7],
  medium: [10, 14],
  long: [18, 22],
};

const randInt = (min: number, max: number): number =>
  Math.floor(Math.random() * (max - min + 1)) + min;

const pick = <T,>(arr: readonly T[]): T =>
  arr[Math.floor(Math.random() * arr.length)];

const DIGITS = '0123456789';

const SIMPLE_SYMBOLS = ['!', '.', ',', ':', ';', '-', '+', '='] as const;
const MEDIUM_SYMBOLS = ['!', '@', '#', '$', '%', '&', '*', '(', ')', '-', '_', '=', '+', ':', ';', '?', '/'] as const;
const HARD_SYMBOLS = ['!', '@', '#', '$', '%', '^', '&', '*', '(', ')', '_', '+', '{', '}', '[', ']', '|', ':', ';', '<', '>', '?', '~', '/'] as const;

const BRACKET_PAIRS = ['()', '[]', '{}', '<>'] as const;

const generateDigits = (len: number): string => {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += DIGITS[Math.floor(Math.random() * DIGITS.length)];
  }
  return out;
};

const generateNumberToken = (level: SnippetLevel): string => {
  const roll = Math.random();
  if (level === 'easy') {
    if (roll < 0.45) return generateDigits(randInt(2, 4));
    if (roll < 0.8) return String(randInt(1970, 2029));
    return `${randInt(1, 99)}.${generateDigits(2)}`;
  }
  if (level === 'medium') {
    if (roll < 0.35) return generateDigits(randInt(4, 6));
    if (roll < 0.65) return `${randInt(10, 999)}.${generateDigits(randInt(1, 3))}`;
    if (roll < 0.85) return `00${generateDigits(randInt(2, 4))}`;
    return `${generateDigits(3)} ${generateDigits(3)}`;
  }
  // hard
  if (roll < 0.3) return generateDigits(randInt(6, 10));
  if (roll < 0.6) return `${randInt(100, 9999)}.${generateDigits(randInt(2, 4))}`;
  return `${generateDigits(4)} ${generateDigits(4)}`;
};

const generateSymbolChunk = (level: SnippetLevel): string => {
  const pool = level === 'easy' ? SIMPLE_SYMBOLS : level === 'medium' ? MEDIUM_SYMBOLS : HARD_SYMBOLS;
  const roll = Math.random();

  if (roll < 0.3 && level !== 'easy') {
    const pair = pick(BRACKET_PAIRS);
    const inner = pick(pool);
    return `${pair[0]}${inner}${pair[1]}`;
  }

  const chunkLen = level === 'easy' ? randInt(1, 2) : level === 'medium' ? randInt(2, 4) : randInt(3, 5);
  let out = '';
  for (let i = 0; i < chunkLen; i++) {
    out += pick(pool);
  }
  return out;
};

const generateNumSymToken = (level: SnippetLevel): string => {
  const pool = level === 'easy' ? SIMPLE_SYMBOLS : level === 'medium' ? MEDIUM_SYMBOLS : HARD_SYMBOLS;
  const roll = Math.random();

  if (roll < 0.25) {
    const a = randInt(1, level === 'easy' ? 99 : 999);
    const b = randInt(1, level === 'easy' ? 50 : 500);
    const op = pick(['+', '-', '*', '/'] as const);
    return `${a}${op}${b}`;
  }
  if (roll < 0.5) {
    const sym = pick(['$', '#', '%', '@', '&'] as const);
    return sym === '%' ? `${randInt(1, 100)}%` : `${sym}${generateDigits(randInt(2, 5))}`;
  }
  if (roll < 0.75 && level !== 'easy') {
    const pair = pick(BRACKET_PAIRS);
    return `${pair[0]}${generateNumberToken(level)}${pair[1]}`;
  }
  return `${generateNumberToken(level)}${pick(pool)}${generateDigits(randInt(1, 3))}`;
};

/**
 * Returns true if the requested General Typing contentTypes can be generated
 * purely locally in JS with zero network latency and zero AI quota cost.
 */
export const canGenerateLocally = (contentTypes: ContentType[]): boolean => {
  const hasChar = contentTypes.includes('characters');
  const hasNum = contentTypes.includes('numbers');
  const hasSym = contentTypes.includes('symbols');
  return !hasChar && (hasNum || hasSym);
};

/**
 * Deterministic 0ms generator for numbers-only, symbols-only, and numbers+symbols
 * General Typing practice snippets. Never emits alphabet characters.
 */
export const generateLocalGeneralSnippet = (
  length: SnippetLength,
  level: SnippetLevel,
  contentTypes: ContentType[]
): string => {
  const hasNum = contentTypes.includes('numbers');
  const hasSym = contentTypes.includes('symbols');
  const [minLines, maxLines] = LINE_COUNT_MAP[length];
  const lineCount = randInt(minLines, maxLines);
  const tokensPerLine = level === 'easy' ? [6, 8] : level === 'medium' ? [7, 9] : [7, 10];

  const lines: string[] = [];
  for (let l = 0; l < lineCount; l++) {
    const count = randInt(tokensPerLine[0], tokensPerLine[1]);
    const tokens: string[] = [];
    for (let t = 0; t < count; t++) {
      if (hasNum && hasSym) {
        tokens.push(generateNumSymToken(level));
      } else if (hasNum) {
        tokens.push(generateNumberToken(level));
      } else {
        tokens.push(generateSymbolChunk(level));
      }
    }
    lines.push(tokens.join(' '));
  }

  return lines.join('\n');
};
