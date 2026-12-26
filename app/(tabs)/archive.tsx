import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { filterCards } from '@/src/cards/search';
import { BrandHeader } from '@/src/components/BrandHeader';
import { CardsArchiveSwitch } from '@/src/components/CardsArchiveSwitch';
import { CardSearchBox, NoSearchMatches } from '@/src/components/CardSearch';
import { DeckSwitcher } from '@/src/components/DeckSwitcher';
import { DirectionalText } from '@/src/components/DirectionalText';
import { EmptyState } from '@/src/components/EmptyState';
import { PressableScale } from '@/src/components/PressableScale';
import { useTabBarSpace } from '@/src/components/FloatingTabBar';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { Toast, useToast } from '@/src/components/Toast';
import { deckLabel } from '@/src/db/decks';
import { useArchivedCards } from '@/src/hooks/useCards';
import { useDecks } from '@/src/hooks/useDecks';
import { isRtlLanguage } from '@/src/i18n/rtl';
import { fonts, motion, radius, shadows, spacing, themedStyles, useTheme } from '@/src/theme';

export default function ArchiveScreen() {
  const styles = useStyles();
  const tabSpace = useTabBarSpace();
  const { colors } = useTheme();
  const { decks, activeDeck, select } = useDecks();
  const { cards, loading, restore } = useArchivedCards();
  const [query, setQuery] = useState('');
  const toast = useToast();
  const filtered = useMemo(() => filterCards(cards, query), [cards, query]);

  if (!activeDeck) {
    return (
      <ScreenBackground>
        <BrandHeader subtitle="Archive" />
        <EmptyState
          image={require('../../assets/images/empty-archive.png')}
          title="No language pair"
          message="Create a language pair in Settings to start archiving practiced cards."
        />
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground>
      <BrandHeader subtitle={deckLabel(activeDeck)} />
      <CardsArchiveSwitch current="archive" />
      <DeckSwitcher
        decks={decks}
        activeDeckId={activeDeck.id}
        onSelect={(id) => void select(id)}
      />
      {loading ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
      ) : cards.length === 0 ? (
        <EmptyState
          image={require('../../assets/images/empty-archive.png')}
          title="Archive is empty"
          message="Cards move here once you have answered them correctly enough times (see Settings). You can restore them anytime."
        />
      ) : (
        <>
          <CardSearchBox
            value={query}
            onChangeText={setQuery}
            placeholder="Search archive…"
          />
          {filtered.length === 0 ? (
            <NoSearchMatches query={query} />
          ) : (
            <FlatList
              data={filtered}
              keyboardShouldPersistTaps="handled"
              keyExtractor={(item) => item.id}
              contentContainerStyle={[styles.list, { paddingBottom: tabSpace }]}
              renderItem={({ item, index }) => (
                <Animated.View
                  entering={FadeInDown.duration(motion.normal)
                    .delay(Math.min(index, 8) * 40)
                    .springify()
                    .damping(18)}
                  style={styles.row}
                >
                  <View style={styles.main}>
                    <DirectionalText
                      style={styles.source}
                      language={activeDeck.sourceLanguage}
                    >
                      {item.sourceText}
                    </DirectionalText>
                    <DirectionalText
                      style={styles.destination}
                      language={activeDeck.destinationLanguage}
                    >
                      {item.destinationText}
                    </DirectionalText>
                    {item.exampleText ? (
                      <DirectionalText
                        style={styles.example}
                        language={
                          isRtlLanguage(activeDeck.destinationLanguage)
                            ? activeDeck.destinationLanguage
                            : activeDeck.sourceLanguage
                        }
                        rich
                        numberOfLines={2}
                      >
                        {item.exampleText}
                      </DirectionalText>
                    ) : null}
                    <Text style={styles.meta}>
                      {item.timesCorrect} correct · shown {item.timesShown}{' '}
                      times
                    </Text>
                  </View>
                  <PressableScale
                    onPress={() => {
                      restore(item.id).catch((err) =>
                        toast.showError('Couldn’t restore the card. Please try again.', err)
                      );
                    }}
                    style={styles.restore}
                  >
                    <Text style={styles.restoreText}>Restore</Text>
                  </PressableScale>
                </Animated.View>
              )}
            />
          )}
        </>
      )}
      <Toast {...toast.props} />
    </ScreenBackground>
  );
}

const useStyles = themedStyles((colors) => ({
  list: {
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
  },
  row: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.soft,
  },
  main: {
    flex: 1,
    gap: 4,
  },
  source: {
    fontFamily: fonts.cardSemi,
    fontSize: 20,
    lineHeight: 28,
    color: colors.text,
  },
  destination: {
    fontFamily: fonts.cardMedium,
    fontSize: 16,
    lineHeight: 22,
    color: colors.muted,
  },
  example: {
    fontFamily: fonts.card,
    fontSize: 14,
    lineHeight: 20,
    fontStyle: 'italic',
    color: colors.muted,
    marginTop: 2,
  },
  meta: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.faint,
    marginTop: 4,
  },
  restore: {
    backgroundColor: colors.bgSoft,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  restoreText: {
    fontFamily: fonts.bodySemi,
    color: colors.text,
    fontSize: 14,
  },
}));
