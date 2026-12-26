import { initDatabase } from '@/src/db/schema';
import { getThemeMode, setThemeMode } from '@/src/db/settings';
import { darkColors, lightColors } from '@/src/theme/colors';
import { sanitizeThemeMode } from '@/src/theme/mode';
import { rtlFontFor } from '@/src/theme/typography';
import { createMemoryDb } from './helpers/memoryDb';

describe('appearance', () => {
  test('defaults to System and saves Light / Dark', async () => {
    const db = createMemoryDb();
    await initDatabase(db);
    expect(await getThemeMode(db)).toBe('system');
    await setThemeMode(db, 'dark');
    expect(await getThemeMode(db)).toBe('dark');
    expect(sanitizeThemeMode('sepia')).toBe('system');
  });

  test('light and dark palettes have the same colors defined', () => {
    expect(Object.keys(darkColors).sort()).toEqual(Object.keys(lightColors).sort());
  });

  test('Persian text gets Vazirmatn in the matching weight', () => {
    expect(rtlFontFor('Literata_600SemiBold')).toBe('Vazirmatn_600SemiBold');
    expect(rtlFontFor('Inter_400Regular')).toBe('Vazirmatn_400Regular');
    expect(rtlFontFor(undefined)).toBe('Vazirmatn_400Regular');
  });
});
