/** Inter for screens, Literata for the words on cards, Vazirmatn for Persian/Arabic. */
export const fonts = {
  display: 'Inter_700Bold',
  displayBold: 'Inter_700Bold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  /** Calm reading face for flashcard words and list entries */
  card: 'Literata_400Regular',
  cardMedium: 'Literata_500Medium',
  cardSemi: 'Literata_600SemiBold',
  cardBold: 'Literata_700Bold',
  rtl: 'Vazirmatn_400Regular',
  rtlMedium: 'Vazirmatn_500Medium',
  rtlSemi: 'Vazirmatn_600SemiBold',
  rtlBold: 'Vazirmatn_700Bold',
} as const;

const RTL_BY_WEIGHT: Record<string, string> = {
  '400': fonts.rtl,
  '500': fonts.rtlMedium,
  '600': fonts.rtlSemi,
  '700': fonts.rtlBold,
};

/**
 * Inter and Literata have no Persian letters; this picks the Vazirmatn of
 * the same weight for right-to-left text.
 */
export function rtlFontFor(family: string | undefined): string {
  const weight = family?.match(/_(\d00)/)?.[1] ?? '400';
  return RTL_BY_WEIGHT[weight] ?? fonts.rtl;
}
