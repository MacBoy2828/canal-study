/**
 * Compare a typed answer with the expected one, letter by letter.
 *
 * Matching ignores upper/lower case and spaces around the answer; runs of
 * spaces inside count as one. For Persian/Arabic text, Arabic yeh/kaf and
 * Persian yeh/kaf count as the same letter, and the zero-width non-joiner
 * (half-space) is ignored, so the same word typed on a different keyboard
 * still matches.
 */

export type DiffKind =
  /** Typed letter is right. */
  | 'match'
  /** Typed letter is wrong (a different letter was expected here). */
  | 'wrong'
  /** A letter of the answer the user left out. */
  | 'missing'
  /** A typed letter that does not belong. */
  | 'extra';

export type DiffSegment = { kind: DiffKind; text: string };

export type AnswerComparison = {
  exact: boolean;
  /** The typed answer, annotated; adjacent letters of one kind are merged. */
  segments: DiffSegment[];
};

const ZWNJ = '\u200C';

/** Folds a single character to the form used for comparison. */
function foldChar(ch: string): string {
  switch (ch) {
    case '\u064A': // Arabic yeh
    case '\u0649': // Alef maksura
      return '\u06CC'; // Persian yeh
    case '\u0643': // Arabic kaf
      return '\u06A9'; // Persian keheh
    default:
      return ch.toLocaleLowerCase();
  }
}

type Token = { display: string; key: string };

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  for (const ch of Array.from(text.normalize('NFC').trim())) {
    if (ch === ZWNJ) continue;
    if (/\s/.test(ch)) {
      if (tokens.length > 0 && tokens[tokens.length - 1].key === ' ') continue;
      tokens.push({ display: ' ', key: ' ' });
      continue;
    }
    tokens.push({ display: ch, key: foldChar(ch) });
  }
  return tokens;
}

/** The comparable form of an answer (used for exact matching). */
export function normalizeAnswer(text: string): string {
  return tokenize(text)
    .map((t) => t.key)
    .join('');
}

export function isExactAnswer(typed: string, expected: string): boolean {
  return normalizeAnswer(typed) === normalizeAnswer(expected);
}

function push(segments: DiffSegment[], kind: DiffKind, text: string) {
  const last = segments[segments.length - 1];
  if (last && last.kind === kind) last.text += text;
  else segments.push({ kind, text });
}

/**
 * Edit-distance alignment between typed and expected letters. Substituted
 * letters are shown as `wrong`, left-out letters of the answer as `missing`
 * (in the answer's spelling), and surplus typed letters as `extra`.
 */
export function compareAnswer(typed: string, expected: string): AnswerComparison {
  const a = tokenize(typed);
  const b = tokenize(expected);
  const n = a.length;
  const m = b.length;

  // dist[i][j]: edits to turn the rest of typed, a[i..], into b[j..].
  const dist: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n; i >= 0; i -= 1) dist[i][m] = n - i;
  for (let j = m; j >= 0; j -= 1) dist[n][j] = m - j;
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      const same = a[i].key === b[j].key;
      dist[i][j] = Math.min(
        dist[i + 1][j + 1] + (same ? 0 : 1),
        dist[i + 1][j] + 1,
        dist[i][j + 1] + 1
      );
    }
  }

  // Walk from the start, preferring match or substitution, so left-out and
  // extra letters land as late as possible ("huiss" → huis + extra s).
  const segments: DiffSegment[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m) {
      const same = a[i].key === b[j].key;
      if (dist[i][j] === dist[i + 1][j + 1] + (same ? 0 : 1)) {
        push(segments, same ? 'match' : 'wrong', a[i].display);
        i += 1;
        j += 1;
        continue;
      }
    }
    if (i < n && dist[i][j] === dist[i + 1][j] + 1) {
      push(segments, 'extra', a[i].display);
      i += 1;
    } else {
      push(segments, 'missing', b[j].display);
      j += 1;
    }
  }
  return { exact: dist[0][0] === 0, segments };
}
