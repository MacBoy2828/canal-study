import { useSQLiteContext } from 'expo-sqlite';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { StyleSheet, useColorScheme } from 'react-native';

import { getThemeMode, setThemeMode as saveThemeMode } from '@/src/db/settings';

import { darkColors, lightColors, type Palette } from './colors';
import type { ThemeMode } from './mode';

type ThemeValue = {
  /** What the user chose in Settings. */
  mode: ThemeMode;
  /** What is shown now. */
  scheme: 'light' | 'dark';
  colors: Palette;
  setMode: (mode: ThemeMode) => Promise<void>;
};

const fallback: ThemeValue = {
  mode: 'system',
  scheme: 'light',
  colors: lightColors,
  setMode: async () => undefined,
};

const ThemeContext = createContext<ThemeValue>(fallback);

/** Follows the phone's light/dark setting unless Settings picks one. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode | null>(null);

  useEffect(() => {
    getThemeMode(db)
      .then(setModeState)
      .catch(() => setModeState('system'));
  }, [db]);

  const setMode = useCallback(
    async (next: ThemeMode) => {
      setModeState(await saveThemeMode(db, next));
    },
    [db]
  );

  const value = useMemo<ThemeValue>(() => {
    const chosen = mode ?? 'system';
    const scheme = chosen === 'system' ? (system === 'dark' ? 'dark' : 'light') : chosen;
    return { mode: chosen, scheme, colors: scheme === 'dark' ? darkColors : lightColors, setMode };
  }, [mode, system, setMode]);

  // Wait for the saved choice so the app does not flash the wrong theme.
  if (mode === null) return null;
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  return useContext(ThemeContext);
}

/**
 * Styles that depend on the palette. Call at module level, then call the
 * returned hook inside the component:
 *
 *   const useStyles = themedStyles((colors) => ({ box: { backgroundColor: colors.card } }));
 *   function Box() { const styles = useStyles(); … }
 *
 * Each palette's styles are built once.
 */
export function themedStyles<T extends StyleSheet.NamedStyles<T>>(
  build: (colors: Palette) => T & StyleSheet.NamedStyles<T>
): () => T {
  const cache = new Map<Palette, T>();
  return function useThemedStyles() {
    const { colors } = useTheme();
    let styles = cache.get(colors);
    if (!styles) {
      styles = StyleSheet.create(build(colors));
      cache.set(colors, styles);
    }
    return styles;
  };
}
