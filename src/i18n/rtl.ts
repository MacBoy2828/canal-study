import type { TextStyle } from 'react-native';

import { fonts } from '@/src/theme/typography';

/** Unicode ranges for Arabic, Persian, Hebrew, and related scripts. */
const RTL_SCRIPT =
  /[\u0590-\u05FF\u0600-\u06FF\u0700-\u074F\u0750-\u077F\u08A0-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;

const RTL_LANGUAGE_NAMES = [
  'persian',
  'farsi',
  'فارسی',
  'پارسی',
  'arabic',
  'عربي',
  'عربی',
  'hebrew',
  'עברית',
  'urdu',
  'اردو',
  'pashto',
  'پښتو',
  'dari',
  'دری',
  'kurdish',
  'kurdî',
  'کوردی',
  'sorani',
  'aramaic',
  'yiddish',
  'dhivehi',
  'sindhi',
];

export function textHasRtlScript(text: string): boolean {
  return RTL_SCRIPT.test(text);
}

export function isRtlLanguage(language: string | null | undefined): boolean {
  if (!language) return false;
  const normalized = language.trim().toLocaleLowerCase();
  if (!normalized) return false;
  if (RTL_LANGUAGE_NAMES.some((name) => normalized.includes(name))) {
    return true;
  }
  return textHasRtlScript(language);
}

/**
 * Prefer the declared language; fall back to script detection in the text.
 * Forces RTL for Persian (etc.) even when a line starts with an English word.
 */
export function isRtlContent(
  text: string,
  language?: string | null
): boolean {
  if (isRtlLanguage(language)) return true;
  return textHasRtlScript(text);
}

export type TextAlignMode = 'start' | 'center';

export function directionalTextStyle(
  text: string,
  language?: string | null,
  align: TextAlignMode = 'start'
): TextStyle {
  const rtl = isRtlContent(text, language);
  if (!rtl) {
    return align === 'center' ? { textAlign: 'center' } : { textAlign: 'left' };
  }
  // Inter has no Persian letters: right-to-left fields use Vazirmatn.
  return {
    fontFamily: fonts.rtl,
    writingDirection: 'rtl',
    textAlign: align === 'center' ? 'center' : 'right',
  };
}
