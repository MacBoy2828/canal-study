import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeOutUp, SlideInUp, useReducedMotion } from 'react-native-reanimated';

import type { Milestone, MilestoneKind } from '@/src/study/milestones';
import { fonts, radius, shadows, spacing, themedStyles, useTheme } from '@/src/theme';

export const MILESTONE_ICONS: Record<MilestoneKind, keyof typeof Ionicons.glyphMap> = {
  answers: 'ribbon',
  streak: 'flame',
  archived: 'school',
  goal: 'flag',
};

const SHOW_MS = 4500;

type Props = {
  badges: Milestone[];
  onDone: () => void;
};

/** A new badge, sliding in at the top for a few seconds. Tap to close. */
export function BadgeBanner({ badges, onDone }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const badge = badges[badges.length - 1];

  useEffect(() => {
    const timer = setTimeout(onDone, SHOW_MS);
    return () => clearTimeout(timer);
  }, [badges, onDone]);

  if (!badge) return null;
  const more = badges.length - 1;

  return (
    <Animated.View
      style={styles.wrap}
      entering={reduceMotion ? undefined : SlideInUp.springify().damping(18)}
      exiting={reduceMotion ? undefined : FadeOutUp.duration(200)}
      pointerEvents="box-none"
    >
      <Pressable
        onPress={onDone}
        style={styles.banner}
        accessibilityRole="alert"
        accessibilityLabel={`New badge: ${badge.title}. ${badge.description}.`}
      >
        <View style={styles.icon}>
          <Ionicons name={MILESTONE_ICONS[badge.kind]} size={22} color={colors.onAccent} />
        </View>
        <View style={styles.text}>
          <Text style={styles.kicker}>New badge</Text>
          <Text style={styles.title}>{badge.title}</Text>
          <Text style={styles.description}>
            {badge.description}
            {more > 0 ? ` · +${more} more in Progress` : ''}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const useStyles = themedStyles((colors) => ({
  wrap: {
    position: 'absolute',
    top: spacing.sm,
    left: 0,
    right: 0,
    zIndex: 25,
    elevation: 25,
    alignItems: 'center',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    width: '100%',
    maxWidth: 440,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.accentSoft,
    padding: spacing.md,
    ...shadows.lift,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
  },
  kicker: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.accentText,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 18,
    color: colors.text,
  },
  description: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.muted,
  },
}));
