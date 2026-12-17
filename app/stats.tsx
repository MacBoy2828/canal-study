import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BrandHeader } from '@/src/components/BrandHeader';
import { DirectionalText } from '@/src/components/DirectionalText';
import { PressableScale } from '@/src/components/PressableScale';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { Surface } from '@/src/components/Surface';
import {
  accuracyLabel,
  getHardestCards,
  getPairStats,
  HARD_CARD_LIMIT,
  totalStats,
  type HardCard,
  type PairStats,
} from '@/src/db/stats';
import { useDecks } from '@/src/hooks/useDecks';
import { colors, fonts, radius, spacing } from '@/src/theme';

const pairName = (p: PairStats) => `${p.sourceLanguage} → ${p.destinationLanguage}`;

export default function StatsScreen() {
  const db = useSQLiteContext();
  const { activeDeck } = useDecks();
  const [pairs, setPairs] = useState<PairStats[] | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [hardest, setHardest] = useState<HardCard[]>([]);
  const [failed, setFailed] = useState(false);

  const selectedId =
    pairs?.find((p) => p.deckId === focusId)?.deckId ??
    pairs?.find((p) => p.deckId === activeDeck?.id)?.deckId ??
    pairs?.[0]?.deckId ??
    null;
  const selected = pairs?.find((p) => p.deckId === selectedId) ?? null;

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      getPairStats(db)
        .then((rows) => {
          if (alive) {
            setPairs(rows);
            setFailed(false);
          }
        })
        .catch(() => alive && setFailed(true));
      return () => {
        alive = false;
      };
    }, [db])
  );

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      if (!selectedId) {
        setHardest([]);
        return undefined;
      }
      getHardestCards(db, selectedId)
        .then((rows) => alive && setHardest(rows))
        .catch(() => alive && setHardest([]));
      return () => {
        alive = false;
      };
    }, [db, selectedId])
  );

  const totals = pairs ? totalStats(pairs) : null;

  return (
    <ScreenBackground>
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <BrandHeader subtitle="Statistics" />
        </View>
        <PressableScale onPress={() => router.back()} style={styles.back}>
          <Text style={styles.backText}>Done</Text>
        </PressableScale>
      </View>

      {failed ? (
        <Text style={styles.note}>Couldn’t load your statistics. Please try again.</Text>
      ) : !pairs || !totals ? (
        <ActivityIndicator color={colors.orange} style={{ marginTop: 40 }} />
      ) : pairs.length === 0 ? (
        <Text style={styles.note}>No language pairs yet. Create one in Settings.</Text>
      ) : (
        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          <Surface delay={40}>
            <Text style={styles.cardTitle}>All pairs</Text>
            <View style={styles.tiles}>
              <Tile value={totals.active + totals.archived} label="cards" />
              <Tile value={totals.active} label="in Study" />
              <Tile value={totals.archived} label="archived" />
              <Tile
                value={accuracyLabel(totals.correct, totals.answered) ?? '–'}
                label="correct"
              />
            </View>
            <Text style={styles.small}>
              {totals.answered === 0
                ? 'No answers yet.'
                : `${totals.correct} of ${totals.answered} answers were correct.`}
            </Text>
          </Surface>

          <Text style={styles.sectionTitle}>Per pair</Text>
          {pairs.map((p) => {
            const isSelected = p.deckId === selectedId;
            const accuracy = accuracyLabel(p.correct, p.answered);
            return (
              <PressableScale
                key={p.deckId}
                onPress={() => setFocusId(p.deckId)}
                style={[styles.pairRow, isSelected && styles.pairRowSelected]}
              >
                <Text style={styles.pairName}>{pairName(p)}</Text>
                <Text style={styles.small}>
                  {p.active + p.archived} cards · {p.active} in Study · {p.archived} archived
                </Text>
                <Text style={styles.small}>
                  {accuracy
                    ? `${accuracy} correct (${p.correct} of ${p.answered} answers)`
                    : 'No answers yet'}
                </Text>
              </PressableScale>
            );
          })}

          {selected ? (
            <>
              <Text style={styles.sectionTitle}>Hardest cards</Text>
              <Text style={styles.small}>
                {pairName(selected)} · cards in Study you most often get wrong
                {pairs.length > 1 ? '. Tap a pair above to switch.' : '.'}
              </Text>
              {hardest.length === 0 ? (
                <Text style={styles.note}>
                  Nothing here yet. Cards show up after you have answered them wrong at
                  least once.
                </Text>
              ) : (
                <Surface style={styles.hardList}>
                  {hardest.slice(0, HARD_CARD_LIMIT).map((card, index) => (
                    <View
                      key={card.id}
                      style={[styles.hardRow, index > 0 && styles.hardRowBorder]}
                    >
                      <View style={styles.hardText}>
                        <DirectionalText
                          style={styles.hardSource}
                          language={selected.sourceLanguage}
                          numberOfLines={1}
                        >
                          {card.sourceText}
                        </DirectionalText>
                        <DirectionalText
                          style={styles.hardDestination}
                          language={selected.destinationLanguage}
                          numberOfLines={1}
                        >
                          {card.destinationText}
                        </DirectionalText>
                      </View>
                      <View style={styles.hardScore}>
                        <Text style={styles.hardPercent}>
                          {accuracyLabel(card.timesCorrect, card.timesShown)}
                        </Text>
                        <Text style={styles.hardCounts}>
                          {card.timesCorrect}/{card.timesShown}
                        </Text>
                      </View>
                    </View>
                  ))}
                </Surface>
              )}
            </>
          ) : null}
        </ScrollView>
      )}
    </ScreenBackground>
  );
}

function Tile({ value, label }: { value: number | string; label: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileValue}>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  headerText: {
    flex: 1,
  },
  back: {
    backgroundColor: colors.paper,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.paperEdge,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.xs,
  },
  backText: {
    fontFamily: fonts.bodySemi,
    fontSize: 15,
    color: colors.ink,
  },
  list: {
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  cardTitle: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.ink,
  },
  tiles: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginVertical: spacing.sm,
  },
  tile: {
    flex: 1,
    backgroundColor: colors.mistSoft,
    borderRadius: radius.sm,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  tileValue: {
    fontFamily: fonts.displayBold,
    fontSize: 22,
    color: colors.ink,
  },
  tileLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.slate,
  },
  sectionTitle: {
    fontFamily: fonts.display,
    fontSize: 22,
    letterSpacing: -0.2,
    color: colors.ink,
    marginTop: spacing.sm,
  },
  pairRow: {
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.paperEdge,
    padding: spacing.md,
    gap: 2,
  },
  pairRowSelected: {
    borderColor: colors.orange,
    borderWidth: 2,
  },
  pairName: {
    fontFamily: fonts.bodySemi,
    fontSize: 17,
    color: colors.ink,
  },
  small: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.slate,
  },
  note: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.slate,
    marginTop: spacing.sm,
  },
  hardList: {
    paddingVertical: spacing.xs,
  },
  hardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  hardRowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.paperEdge,
  },
  hardText: {
    flex: 1,
    gap: 2,
  },
  hardSource: {
    fontFamily: fonts.cardSemi,
    fontSize: 17,
    lineHeight: 24,
    color: colors.ink,
  },
  hardDestination: {
    fontFamily: fonts.cardMedium,
    fontSize: 15,
    lineHeight: 21,
    color: colors.slate,
  },
  hardScore: {
    alignItems: 'flex-end',
  },
  hardPercent: {
    fontFamily: fonts.bodySemi,
    fontSize: 16,
    color: colors.wrong,
  },
  hardCounts: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.tabInactive,
  },
});
