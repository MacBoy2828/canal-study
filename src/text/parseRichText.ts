import { colors } from '@/src/theme';

export type RichSpan = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  color?: string;
};

const NAMED_COLORS: Record<string, string> = {
  orange: colors.orange,
  red: colors.wrong,
  green: colors.correct,
  slate: colors.slate,
  ink: colors.ink,
  teal: '#1F6F6A',
  blue: '#2F5D9F',
  purple: '#6B4C9A',
  brown: '#8B5E3C',
};

const TOKEN =
  /(\*\*|__|\*|_|\{(?:#[0-9A-Fa-f]{3,8}|[a-zA-Z]+)\}|\{\/\})/g;

function resolveColor(token: string): string | null {
  // token is like "{orange}" or "{#E85A3A}"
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
 * Lightweight markup for the example / extra description field:
 * - **bold** or __bold__
 * - *italic* or _italic_
 * - {orange}colored{/} or {#E85A3A}colored{/}
 */
export function parseRichText(input: string): RichSpan[] {
  if (!input) return [];

  const spans: RichSpan[] = [];
  let bold = false;
  let italic = false;
  let color: string | undefined;
  let lastIndex = 0;

  const pushText = (value: string) => {
    if (!value) return;
    const prev = spans[spans.length - 1];
    if (
      prev &&
      prev.bold === bold &&
      prev.italic === italic &&
      prev.color === color
    ) {
      prev.text += value;
      return;
    }
    spans.push({ text: value, bold, italic, color });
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
    if (token === '{/}') {
      color = undefined;
      continue;
    }
    if (token.startsWith('{') && token.endsWith('}')) {
      const next = resolveColor(token);
      if (next) {
        color = next;
      } else {
        pushText(token);
      }
    }
  }

  pushText(input.slice(lastIndex));
  return spans.length > 0 ? spans : [{ text: input }];
}

/** Plain text for search / previews (markers removed). */
export function stripRichMarkup(input: string): string {
  return parseRichText(input)
    .map((span) => span.text)
    .join('');
}

export const RICH_COLOR_PRESETS = [
  { key: 'orange', label: 'Orange', value: colors.orange },
  { key: 'red', label: 'Red', value: colors.wrong },
  { key: 'green', label: 'Green', value: colors.correct },
  { key: 'blue', label: 'Blue', value: '#2F5D9F' },
  { key: 'purple', label: 'Purple', value: '#6B4C9A' },
] as const;

export function wrapRichMarkup(
  text: string,
  kind: 'bold' | 'italic' | `color:${string}`
): string {
  const trimmed = text.trim();
  const target = trimmed || 'text';
  if (kind === 'bold') return `**${target}**`;
  if (kind === 'italic') return `*${target}*`;
  const colorKey = kind.slice('color:'.length);
  return `{${colorKey}}${target}{/}`;
}
