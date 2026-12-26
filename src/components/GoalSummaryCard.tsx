import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn, useReducedMotion } from 'react-native-reanimated';

import type { GoalSummary } from '@/src/hooks/useStudySession';
import { formatDuration, percent } from '@/src/study/progress';
import { fonts, radius, shadows, spacing, themedStyles, useTheme } from '@/src/theme';

import { PressableScale } from './PressableScale';

type Props = {
  summary: GoalSummary;
  onClose: () => void;
};

/** "Daily goal reached" with today's numbers and the streak. */
export function GoalSummaryCard({ summary, onClose }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const { today, goal, streak } = summary;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  return (
    <Animated.View
      style={styles.root}
      entering={reduceMotion ? undefined : FadeIn.duration(200)}
      exiting={reduceMotion ? undefined : FadeOut.duration(150)}
    >
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <Animated.View
        style={styles.card}
        entering={reduceMotion ? undefined : ZoomIn.springify().damping(16)}
        accessibilityViewIsModal
      >
        <View style={styles.badge}>
          <Ionicons name="checkmark" size={34} color={colors.onAccent} />
        </View>
        <Text style={styles.title}>Daily goal reached</Text>
        <Text style={styles.subtitle}>
          {today.answered} of {goal} cards today. Well done.
        </Text>
        <View style={styles.grid}>
          <Stat value={today.answered} label="cards" />
          <Stat value={percent(today.correct, today.answered) ?? '–'} label="right" />
          <Stat value={today.archived} label={today.archived === 1 ? 'word archived' : 'words archived'} />
          <Stat
            value={streak.current}
            label={streak.current === 1 ? 'day streak' : 'days streak'}
            warm
          />
        </View>
        {today.durationMs > 0 ? (
          <Text style={styles.note}>{formatDuration(today.durationMs)} studied today</Text>
        ) : null}
        <PressableScale onPress={onClose} style={styles.button}>
          <Text style={styles.buttonText}>Keep studying</Text>
        </PressableScale>
      </Animated.View>
    </Animated.View>
  );
}

function Stat({ value, label, warm }: { value: number | string; label: string; warm?: boolean }) {
  const styles = useStyles();
  return (
    <View style={[styles.stat, warm && styles.statWarm]}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  root: {
    ...StyleSheet.absoluteFill,
    zIndex: 30,
    elevation: 30,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.sheet,
    padding: spacing.lg,
    gap: spacing.sm,
    ...shadows.float,
  },
  badge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.correct,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  title: {
    fontFamily: fonts.displayBold,
    fontSize: 26,
    color: colors.text,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.muted,
    textAlign: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
    width: '100%',
  },
  stat: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: colors.bgSoft,
    borderRadius: radius.sm,
    padding: spacing.md,
    alignItems: 'center',
  },
  statWarm: {
    backgroundColor: colors.warmSoft,
  },
  statValue: {
    fontFamily: fonts.displayBold,
    fontSize: 24,
    color: colors.text,
  },
  statLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
    textAlign: 'center',
  },
  note: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.muted,
  },
  button: {
    alignSelf: 'stretch',
    marginTop: spacing.sm,
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  buttonText: {
    fontFamily: fonts.bodySemi,
    fontSize: 16,
    color: colors.onAccent,
  },
}));
