import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { PressableScale } from '@/src/components/PressableScale';
import type { Deck } from '@/src/db/types';
import {
  directionHint,
  directionLabel,
  QUESTION_DIRECTIONS,
  type QuestionDirection,
} from '@/src/study/questionDirection';
import { fonts, motion, radius, shadows, spacing, themedStyles, useTheme } from '@/src/theme';

type Props = {
  deck: Deck;
  onChange: (direction: QuestionDirection) => void;
};

/**
 * A small button on Study showing which side is asked ("Dutch → Persian",
 * "Persian → Dutch" or "Mix"); tapping it opens the three choices.
 */
export function DirectionSwitch({ deck, onChange }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const current = deck.questionDirection;

  const choose = (direction: QuestionDirection) => {
    setOpen(false);
    if (direction !== current) onChange(direction);
  };

  return (
    <>
      <PressableScale
        onPress={() => setOpen(true)}
        style={styles.pill}
        accessibilityLabel={`Question direction: ${directionLabel(deck, current)}. Tap to change.`}
      >
        <Ionicons name="swap-horizontal" size={15} color={colors.textSoft} />
        <Text style={styles.pillText} numberOfLines={1}>
          {directionLabel(deck, current)}
        </Text>
        <Ionicons name="chevron-down" size={13} color={colors.muted} />
      </PressableScale>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Close">
          <Animated.View entering={FadeInDown.duration(motion.normal)} style={styles.sheet}>
            {/* Taps inside the sheet should not close it. */}
            <Pressable>
              <Text style={styles.title}>Ask which side?</Text>
              <Text style={styles.subtitle}>Applies from the next card, for this pair.</Text>
              {QUESTION_DIRECTIONS.map((direction) => {
                const selected = direction === current;
                return (
                  <PressableScale
                    key={direction}
                    onPress={() => choose(direction)}
                    style={[styles.option, selected && styles.optionSelected]}
                    accessibilityLabel={`${directionLabel(deck, direction)}${selected ? ', selected' : ''}`}
                  >
                    <View style={styles.optionText}>
                      <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]}>
                        {directionLabel(deck, direction)}
                      </Text>
                      <Text style={[styles.optionHint, selected && styles.optionHintSelected]}>
                        {directionHint(deck, direction)}
                      </Text>
                    </View>
                    {selected ? (
                      <Ionicons name="checkmark" size={20} color={colors.onAccent} />
                    ) : null}
                  </PressableScale>
                );
              })}
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>
    </>
  );
}

const useStyles = themedStyles((colors) => ({
  pill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    maxWidth: '100%',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.md,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm,
  },
  pillText: {
    flexShrink: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.textSoft,
  },
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  sheet: {
    backgroundColor: colors.card,
    borderRadius: radius.sheet,
    padding: spacing.lg,
    ...shadows.float,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.text,
  },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.muted,
    marginTop: 2,
    marginBottom: spacing.md,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    // Same height for every row, two lines or one.
    minHeight: 64,
    marginTop: spacing.sm,
  },
  optionSelected: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  optionText: {
    flex: 1,
  },
  optionLabel: {
    fontFamily: fonts.bodySemi,
    fontSize: 16,
    color: colors.text,
  },
  optionLabelSelected: {
    color: colors.onAccent,
  },
  optionHint: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
    marginTop: 2,
  },
  optionHintSelected: {
    color: colors.onAccent, opacity: 0.85,
  },
}));
