import { ScrollView, Text, type StyleProp, type ViewStyle } from 'react-native';

import { PressableScale } from '@/src/components/PressableScale';
import { deckLabel } from '@/src/db/decks';
import type { Deck } from '@/src/db/types';
import { fonts, radius, shadows, spacing, themedStyles } from '@/src/theme';

type Props = {
  /** Extra style for the scroll area (for example to share a row). */
  style?: StyleProp<ViewStyle>;
  decks: Deck[];
  activeDeckId: string | null;
  onSelect: (id: string) => void;
};

export function DeckSwitcher({ decks, activeDeckId, onSelect, style }: Props) {
  const styles = useStyles();
  if (decks.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      style={[styles.scroll, style]}
    >
      {decks.map((deck) => {
        const active = deck.id === activeDeckId;
        return (
          <PressableScale
            key={deck.id}
            onPress={() => onSelect(deck.id)}
            style={[styles.chip, active && styles.chipActive]}
            accessibilityLabel={`Select ${deckLabel(deck)}`}
          >
            <Text style={[styles.chipText, active && styles.chipTextActive]}>
              {deckLabel(deck)}
            </Text>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

const useStyles = themedStyles((colors) => ({
  scroll: {
    marginBottom: spacing.md,
    flexGrow: 0,
    flexShrink: 0,
  },
  row: {
    gap: spacing.sm,
    paddingRight: spacing.md,
    alignItems: 'center',
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.soft,
  },
  chipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  chipText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSoft,
  },
  chipTextActive: {
    fontFamily: fonts.bodySemi,
    color: colors.onAccent,
  },
}));
