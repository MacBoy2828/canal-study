import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import {
  Literata_400Regular,
  Literata_500Medium,
  Literata_600SemiBold,
  Literata_700Bold,
} from '@expo-google-fonts/literata';
import {
  Vazirmatn_400Regular,
  Vazirmatn_500Medium,
  Vazirmatn_600SemiBold,
  Vazirmatn_700Bold,
} from '@expo-google-fonts/vazirmatn';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { View } from 'react-native';
import 'react-native-reanimated';

import { DATABASE_NAME, initDatabase } from '@/src/db/schema';
import { DecksProvider } from '@/src/hooks/useDecks';
import { StudyFocusProvider } from '@/src/hooks/useStudyFocus';
import { ReminderBootstrap } from '@/src/reminders/ReminderBootstrap';
import { lightColors, ThemeProvider, useTheme } from '@/src/theme';
import { UpdateProvider } from '@/src/updates/UpdateProvider';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  initialRouteName: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Vazirmatn_400Regular,
    Vazirmatn_500Medium,
    Vazirmatn_600SemiBold,
    Vazirmatn_700Bold,
    Literata_400Regular,
    Literata_500Medium,
    Literata_600SemiBold,
    Literata_700Bold,
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: lightColors.bg }}>
      <KeyboardProvider>
        <SQLiteProvider databaseName={DATABASE_NAME} onInit={initDatabase}>
          <ThemeProvider>
            <DecksProvider>
              <StudyFocusProvider>
                <ReminderBootstrap />
                <UpdateProvider>
                  <ThemedStack />
                </UpdateProvider>
              </StudyFocusProvider>
            </DecksProvider>
          </ThemeProvider>
        </SQLiteProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

/** The screens, on the light or dark background, with a matching status bar. */
function ThemedStack() {
  const { colors, scheme } = useTheme();
  useEffect(() => {
    // The window behind the app (seen during transitions and the keyboard).
    SystemUI.setBackgroundColorAsync(colors.bg).catch(() => undefined);
  }, [colors.bg]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" />
      </Stack>
    </View>
  );
}
