/**
 * Still Water: calm off-white (or deep green-black at night), white cards,
 * near-black text and one deep teal accent. Amber is the warm touch kept
 * from the earlier Canal look (streak flame, empty states).
 *
 * Both palettes have the same names; screens read the active one through
 * `useTheme()` / `themedStyles()`.
 */
export type Palette = {
  /** Screen background. */
  bg: string;
  /** The background, fully transparent (start of fades into it). */
  bgFade: string;
  bgSoft: string;
  /** Tracks, dividers and other quiet lines. */
  line: string;
  /** Cards and sheets. */
  card: string;
  /** Slightly sunken areas inside a card. */
  cardSunk: string;
  /** Text field background. */
  field: string;
  border: string;
  text: string;
  textSoft: string;
  muted: string;
  faint: string;
  accent: string;
  /** Accent as a text color on light/dark surfaces (meets contrast). */
  accentText: string;
  accentSoft: string;
  accentGlow: string;
  /** Text and icons on a filled accent, correct, wrong or text-colored background. */
  onAccent: string;
  correct: string;
  correctSoft: string;
  wrong: string;
  wrongSoft: string;
  warm: string;
  warmText: string;
  warmSoft: string;
  /** Soft warm background of empty states. */
  warmWash: string;
  freeze: string;
  overlay: string;
  glass: string;
  glassDark: string;
  band: string;
  shadow: string;
  /** Study calendar: 4 levels of activity, from none to a lot. */
  heat: readonly [string, string, string, string];
};

export const lightColors: Palette = {
  bg: '#F4F6F5',
  bgFade: 'rgba(244, 246, 245, 0)',
  bgSoft: '#FAFBFA',
  line: '#D9E1DF',
  card: '#FFFFFF',
  cardSunk: '#EEF3F2',
  field: '#FFFFFF',
  border: 'rgba(15, 26, 25, 0.09)',
  text: '#0F1A19',
  textSoft: '#24312F',
  muted: '#5A6A68',
  faint: '#8E9C9A',
  accent: '#0F6B66',
  accentText: '#0C5D58',
  accentSoft: '#A9D6D1',
  accentGlow: 'rgba(15, 107, 102, 0.10)',
  onAccent: '#FFFFFF',
  correct: '#2B7A55',
  correctSoft: 'rgba(43, 122, 85, 0.12)',
  wrong: '#BE4237',
  wrongSoft: 'rgba(190, 66, 55, 0.11)',
  warm: '#D97F2B',
  warmText: '#A65A14',
  warmSoft: 'rgba(217, 127, 43, 0.14)',
  warmWash: '#FBF4EC',
  freeze: 'rgba(70, 140, 200, 0.35)',
  overlay: 'rgba(10, 20, 19, 0.45)',
  glass: 'rgba(255, 255, 255, 0.82)',
  glassDark: 'rgba(15, 26, 25, 0.06)',
  band: '#13302D',
  shadow: '#0F1A19',
  heat: ['#E3EAE8', 'rgba(15, 107, 102, 0.30)', 'rgba(15, 107, 102, 0.55)', 'rgba(15, 107, 102, 0.85)'],
};

export const darkColors: Palette = {
  bg: '#0B1312',
  bgFade: 'rgba(11, 19, 18, 0)',
  bgSoft: '#0F1918',
  line: '#26332F',
  card: '#141F1D',
  cardSunk: '#1A2725',
  field: '#101A19',
  border: 'rgba(225, 238, 235, 0.10)',
  text: '#E5EEEC',
  textSoft: '#CCD8D5',
  muted: '#94A6A2',
  faint: '#6A7B78',
  accent: '#4DB0A6',
  accentText: '#7BCBC2',
  accentSoft: '#2A5A55',
  accentGlow: 'rgba(77, 176, 166, 0.16)',
  onAccent: '#0B1312',
  correct: '#5BBE8C',
  correctSoft: 'rgba(91, 190, 140, 0.16)',
  wrong: '#E8776B',
  wrongSoft: 'rgba(232, 119, 107, 0.16)',
  warm: '#E9A04F',
  warmText: '#F0B470',
  warmSoft: 'rgba(233, 160, 79, 0.16)',
  warmWash: '#1C1A14',
  freeze: 'rgba(110, 170, 230, 0.40)',
  overlay: 'rgba(0, 0, 0, 0.6)',
  glass: 'rgba(20, 31, 29, 0.86)',
  glassDark: 'rgba(225, 238, 235, 0.06)',
  band: '#0E2522',
  shadow: '#000000',
  heat: ['#1C2826', 'rgba(77, 176, 166, 0.35)', 'rgba(77, 176, 166, 0.6)', 'rgba(77, 176, 166, 0.9)'],
};

export type ColorName = keyof Palette;
