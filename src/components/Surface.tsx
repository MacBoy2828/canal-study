import { ReactNode } from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { motion, radius, shadows, spacing, themedStyles } from '@/src/theme';

type Props = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  delay?: number;
  elevated?: boolean;
};

export function Surface({
  children,
  style,
  delay = 0,
  elevated = false,
}: Props) {
  const styles = useStyles();
  return (
    <Animated.View
      entering={FadeInDown.duration(motion.normal).delay(delay)}
      style={[styles.surface, elevated && styles.elevated, style]}
    >
      {children}
    </Animated.View>
  );
}

const useStyles = themedStyles((colors) => ({
  surface: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.soft,
  },
  elevated: {
    ...shadows.lift,
  },
}));
