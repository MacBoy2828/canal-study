import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing, themedStyles, useTheme } from '@/src/theme';

type Props = {
  children: ReactNode;
};

/** Calm, plain background with a faint teal haze at the top (Still Water). */
export function ScreenBackground({ children }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={[colors.accentGlow, colors.bg]}
        locations={[0, 0.45]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View
        style={[
          styles.content,
          {
            paddingTop: insets.top + spacing.sm,
            // Content reaches the bottom edge and scrolls behind the
            // floating tab bar; scroll views add the bar's space themselves.
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    overflow: 'hidden',
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.md,
  },
}));
