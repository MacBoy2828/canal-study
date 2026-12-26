import { lightColors, type Palette } from '@/src/theme/colors';

export type TextDirection = 'ltr' | 'rtl';

export type RichSpan = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  dir?: TextDirection;
};

export type RichLine = {
  direction: TextDirection;
  spans: RichSpan[];
};

/**
 * Named colors follow the light/dark theme: they are stored as "@name"
 * and turned into a color when shown (see resolveRichColor).
 */
const THEMED_COLORS: Record<string, keyof Palette> = {
  orange: 'warm',
  red: 'wrong',
  green: 'correct',
  slate: 'muted',
  ink: 'text',
};

/** A span color for the current palette ("@name" or a hex value). */
export function resolveRichColor(color: string, palette: Palette): string {
  if (color.startsWith('@')) {
    const key = THEMED_COLORS[color.slice(1)];
    return key ? (palette[key] as string) : palette.text;
  }
  return color;
}

const NAMED_COLORS: Record<string, string> = {
  ...Object.fromEntries(Object.keys(THEMED_COLORS).map((name) => [name, `@${name}`])),
  teal: '#1F6F6A',
  blue: '#2F5D9F',
  purple: '#6B4C9A',
  brown: '#8B5E3C',
};

const TOKEN =
  /(\*\*|__|\*|_|\{ltr\}|\{rtl\}|\{(?:#[0-9A-Fa-f]{3,8}|[a-zA-Z]+)\}|\{\/\})/g;

const RTL_SCRIPT =
  /[\u0590-\u05FF\u0600-\u06FF\u0700-\u074F\u0750-\u077F\u08A0-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
const LTR_SCRIPT = /[A-Za-z\u00C0-\u024F]/;

function resolveColor(token: string): string | null {
  const raw = token.slice(1, -1);
  if (raw.startsWith('#')) {
    if (/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/.test(raw)) {
      return raw;
    }
    return null;
  }
  return NAMED_COLORS[raw.toLocaleLowerCase()] ?? null;
}

/**
 * Inline markup:
 * - **bold** / *italic*
 * - {orange}color{/} or {#E85A3A}…{/}
 * - {ltr}…{/} and {rtl}…{/} force direction for a span
 */
export function parseRichText(input: string): RichSpan[] {
  if (!input) return [];

  const spans: RichSpan[] = [];
  let bold = false;
  let italic = false;
  let color: string | undefined;
  let dir: TextDirection | undefined;
  const closable: Array<'color' | 'dir'> = [];
  let lastIndex = 0;

  const pushText = (value: string) => {
    if (!value) return;
    const prev = spans[spans.length - 1];
    if (
      prev &&
      prev.bold === bold &&
      prev.italic === italic &&
      prev.color === color &&
      prev.dir === dir
    ) {
      prev.text += value;
      return;
    }
    spans.push({ text: value, bold, italic, color, dir });
  };

  let match: RegExpExecArray | null;
  TOKEN.lastIndex = 0;
  while ((match = TOKEN.exec(input)) !== null) {
    const token = match[0];
    const index = match.index;
    pushText(input.slice(lastIndex, index));
    lastIndex = index + token.length;

    if (token === '**' || token === '__') {
      bold = !bold;
      continue;
    }
    if (token === '*' || token === '_') {
      italic = !italic;
      continue;
    }
    if (token === '{ltr}') {
      dir = 'ltr';
      closable.push('dir');
      continue;
    }
    if (token === '{rtl}') {
      dir = 'rtl';
      closable.push('dir');
      continue;
    }
    if (token === '{/}') {
      const kind = closable.pop();
      if (kind === 'color') color = undefined;
      else if (kind === 'dir') dir = undefined;
      continue;
    }
    if (token.startsWith('{') && token.endsWith('}')) {
      const next = resolveColor(token);
      if (next) {
        color = next;
        closable.push('color');
      } else {
        pushText(token);
      }
    }
  }

  pushText(input.slice(lastIndex));
  return spans.length > 0 ? spans : [{ text: input }];
}

function detectLineDirection(
  plain: string,
  spans: RichSpan[],
  languageIsRtl?: boolean
): TextDirection {
  const forced = spans.map((s) => s.dir).find(Boolean);
  if (forced) return forced;

  const hasRtl = RTL_SCRIPT.test(plain);
  const hasLtr = LTR_SCRIPT.test(plain);
  if (hasRtl && !hasLtr) return 'rtl';
  if (hasLtr && !hasRtl) return 'ltr';
  if (hasRtl) return 'rtl';
  return languageIsRtl ? 'rtl' : 'ltr';
}

/**
 * Each newline is its own line with its own direction (auto from script,
 * or forced by {ltr}/{rtl} markers).
 */
export function parseRichLines(
  input: string,
  languageIsRtl = false
): RichLine[] {
  const rawLines = input.length === 0 ? [''] : input.split('\n');
  return rawLines.map((line) => {
    const spans = parseRichText(line);
    const plain = spans.map((s) => s.text).join('');
    return {
      direction: detectLineDirection(plain, spans, languageIsRtl),
      spans,
    };
  });
}

export function stripRichMarkup(input: string): string {
  return parseRichText(input)
    .map((span) => span.text)
    .join('');
}

export const RICH_COLOR_PRESETS = [
  { key: 'orange', label: 'Orange', value: lightColors.warm },
  { key: 'red', label: 'Red', value: lightColors.wrong },
  { key: 'green', label: 'Green', value: lightColors.correct },
  { key: 'blue', label: 'Blue', value: '#2F5D9F' },
  { key: 'purple', label: 'Purple', value: '#6B4C9A' },
] as const;

export type RichFormatKind =
  | 'bold'
  | 'italic'
  | 'ltr'
  | 'rtl'
  | `color:${string}`;

/** Wrap an exact selection (preserves spaces). */
export function wrapSelection(selected: string, kind: RichFormatKind): string {
  if (kind === 'bold') return `**${selected}**`;
  if (kind === 'italic') return `*${selected}*`;
  if (kind === 'ltr') return `{ltr}${selected}{/}`;
  if (kind === 'rtl') return `{rtl}${selected}{/}`;
  const colorKey = kind.slice('color:'.length);
  return `{${colorKey}}${selected}{/}`;
}

export function applyFormatToSelection(
  value: string,
  start: number,
  end: number,
  kind: RichFormatKind
): { next: string; cursor: number } {
  const from = Math.min(start, end);
  const to = Math.max(start, end);
  if (from === to) {
    return { next: value, cursor: from };
  }
  const selected = value.slice(from, to);
  const wrapped = wrapSelection(selected, kind);
  const next = value.slice(0, from) + wrapped + value.slice(to);
  return { next, cursor: from + wrapped.length };
}
