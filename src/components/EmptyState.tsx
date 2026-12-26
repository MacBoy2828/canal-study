import { Image } from 'expo-image';
import { View } from 'react-native';
import Animated, { FadeIn, FadeInUp } from 'react-native-reanimated';

import { useTabBarSpace } from '@/src/components/FloatingTabBar';
import { fonts, motion, radius, shadows, spacing, themedStyles } from '@/src/theme';

type Props = {
  image: number;
  title: string;
  message: string;
};

export function EmptyState({ image, title, message }: Props) {
  const styles = useStyles();
  // Keep the message centered in the space above the floating tab bar.
  const tabSpace = useTabBarSpace();
  return (
    <View style={[styles.wrap, { paddingBottom: tabSpace }]}>
      <Animated.View
        entering={FadeIn.duration(motion.normal)}
        style={styles.imageWrap}
      >
        <Image source={image} style={styles.image} contentFit="cover" />
      </Animated.View>
      <Animated.Text
        entering={FadeInUp.delay(40).duration(motion.normal)}
        style={styles.title}
      >
        {title}
      </Animated.Text>
      <Animated.Text
        entering={FadeIn.delay(80).duration(motion.normal)}
        style={styles.message}
      >
        {message}
      </Animated.Text>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  wrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
  },
  // The warm Canal illustration, kept as the warm touch of Still Water.
  imageWrap: {
    ...shadows.soft,
    borderRadius: radius.card,
    overflow: 'hidden',
    padding: 10,
    backgroundColor: colors.warmWash,
    borderWidth: 1,
    borderColor: colors.warmSoft,
  },
  image: {
    width: 220,
    height: 220,
    borderRadius: radius.lg,
  },
  title: {
    fontFamily: fonts.displayBold,
    fontSize: 24,
    letterSpacing: -0.4,
    color: colors.text,
    textAlign: 'center',
  },
  message: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 23,
    color: colors.muted,
    textAlign: 'center',
    maxWidth: 320,
  },
}));
