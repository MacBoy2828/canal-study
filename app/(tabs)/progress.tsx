import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';

import { MILESTONE_ICONS } from '@/src/components/BadgeBanner';
import { BrandHeader } from '@/src/components/BrandHeader';
import { DirectionalText } from '@/src/components/DirectionalText';
import { PressableScale } from '@/src/components/PressableScale';
import { BarChart } from '@/src/components/progress/BarChart';
import { LineChart } from '@/src/components/progress/LineChart';
import { StudyCalendar } from '@/src/components/progress/StudyCalendar';
import { useTabBarSpace } from '@/src/components/FloatingTabBar';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { Surface } from '@/src/components/Surface';
import { Toast, useToast } from '@/src/components/Toast';
import { getAchievedMilestones } from '@/src/db/milestones';
import { getDayTotals, getStudyDays } from '@/src/db/progress';
import {
  getHardestCards,
  getPairStats,
  MASTERED_MIN_ANSWERS,
  MASTERED_MIN_PERCENT,
  totalStats,
  type HardCard,
  type PairStats,
} from '@/src/db/stats';
import { useDecks } from '@/src/hooks/useDecks';
import { useStudyFocus } from '@/src/hooks/useStudyFocus';
import { addDays, dayKey, type DayKey } from '@/src/study/days';
import {
  dailySeries,
  emptyDay,
  formatDuration,
  percent,
  rollingAccuracy,
  type DayTotals,
} from '@/src/study/progress';
import { MILESTONES } from '@/src/study/milestones';
import { computeStreak, type Streak } from '@/src/study/streak';
import { fonts, radius, spacing, themedStyles, useTheme } from '@/src/theme';

const CHART_DAYS = 30;
/** Enough history for a full-width year calendar. */
const HISTORY_DAYS = 53 * 7;

type Loaded = {
  today: DayKey;
  rows: DayTotals[];
  streak: Streak;
  pairs: PairStats[];
  /** Badge id → when it was earned. */
  badges: Map<string, number>;
};

const pairName = (p: PairStats) => `${p.sourceLanguage} → ${p.destinationLanguage}`;

export default function ProgressScreen() {
  const styles = useStyles();
  const tabSpace = useTabBarSpace();
  const { colors } = useTheme();
  const db = useSQLiteContext();
  const { activeDeck, select } = useDecks();
  const focus = useStudyFocus();
  const toast = useToast();
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [hardest, setHardest] = useState<HardCard[]>([]);

  const pairs = data?.pairs ?? null;
  const selected =
    pairs?.find((p) => p.deckId === focusId) ??
    pairs?.find((p) => p.deckId === activeDeck?.id) ??
    pairs?.[0] ??
    null;
  const selectedId = selected?.deckId ?? null;

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      const today = dayKey(new Date());
      Promise.all([
        getDayTotals(db, addDays(today, -HISTORY_DAYS)),
        getStudyDays(db),
        getPairStats(db),
        getAchievedMilestones(db),
      ])
        .then(([rows, days, pairRows, badges]) => {
          if (!alive) return;
          setData({ today, rows, streak: computeStreak(days, today), pairs: pairRows, badges });
          setFailed(false);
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

  const series = useMemo(
    () => (data ? dailySeries(data.rows, data.today, CHART_DAYS) : []),
    [data]
  );
  const accuracy = useMemo(() => rollingAccuracy(series), [series]);

  const studyHardest = async () => {
    if (!selected || hardest.length === 0) return;
    try {
      if (selected.deckId !== activeDeck?.id) await select(selected.deckId);
      focus.start(selected.deckId, 'Hard words', hardest.map((card) => card.id));
      router.navigate('/');
    } catch (err) {
      toast.showError('Couldn’t start the review. Please try again.', err);
    }
  };

  if (failed) {
    return (
      <ScreenBackground>
        <BrandHeader subtitle="Progress" />
        <Text style={styles.note}>Couldn’t load your progress. Please try again.</Text>
      </ScreenBackground>
    );
  }

  if (!data || !pairs) {
    return (
      <ScreenBackground>
        <BrandHeader subtitle="Progress" />
        <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
      </ScreenBackground>
    );
  }

  const today = data.rows.find((row) => row.day === data.today) ?? emptyDay(data.today);
  const totals = totalStats(pairs);
  const { streak } = data;
  const lastMonth = series.reduce((sum, d) => sum + d.answered, 0);
  const latestAccuracy = [...accuracy].reverse().find((v) => v !== null) ?? null;

  return (
    <ScreenBackground>
      <BrandHeader subtitle="Progress" />
      <ScrollView contentContainerStyle={[styles.list, { paddingBottom: tabSpace }]} showsVerticalScrollIndicator={false}>
        <Surface delay={20}>
          <Text style={styles.cardTitle}>Today</Text>
          <View style={styles.tiles}>
            <Tile value={today.answered} label="cards" />
            <Tile value={percent(today.correct, today.answered) ?? '–'} label="correct" />
            <Tile value={today.answered ? formatDuration(today.durationMs) : '–'} label="studied" />
          </View>
        </Surface>

        <Surface delay={60}>
          <View style={styles.streakRow}>
            <View style={[styles.flame, streak.studiedToday && styles.flameLit]}>
              <Ionicons
                name="flame"
                size={28}
                color={streak.studiedToday ? '#FFFFFF' : colors.warm}
              />
            </View>
            <View style={styles.streakText}>
              <Text style={styles.streakNumber}>
                {streak.current} day{streak.current === 1 ? '' : 's'}
              </Text>
              <Text style={styles.small}>
                {streak.studiedToday
                  ? 'Studied today. Nice work.'
                  : streak.current > 0
                    ? 'Study today to keep your streak.'
                    : 'Answer one card to start a streak.'}
              </Text>
            </View>
            <View style={styles.best}>
              <Text style={styles.bestNumber}>{streak.best}</Text>
              <Text style={styles.small}>best</Text>
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.freezeRow}>
            <Ionicons name="snow-outline" size={16} color={colors.muted} />
            <Text style={[styles.small, styles.freezeText]}>
              {streak.freezesLeftThisWeek > 0
                ? 'Streak freeze ready: one missed day this week won’t break your streak.'
                : 'This week’s streak freeze is used. A new one comes on Monday.'}
            </Text>
          </View>
          <StudyCalendar
            rows={data.rows}
            today={data.today}
            frozenDays={streak.frozenDays}
            accessibilityLabel={`Study calendar. Current streak ${streak.current} days, best ${streak.best} days.`}
          />
        </Surface>

        <Surface delay={100}>
          <Text style={styles.cardTitle}>Cards per day</Text>
          <Text style={styles.small}>{lastMonth} answers in the last 30 days</Text>
          <View style={styles.chart}>
            <BarChart
              values={series.map((d) => d.answered)}
              startLabel="30 days ago"
              endLabel="Today"
              accessibilityLabel={`Cards per day for the last 30 days: ${lastMonth} in total, ${today.answered} today.`}
            />
          </View>
        </Surface>

        <Surface delay={140}>
          <Text style={styles.cardTitle}>Accuracy</Text>
          <Text style={styles.small}>
            {latestAccuracy === null
              ? 'No answers in the last 30 days yet.'
              : `${Math.round(latestAccuracy * 100)}% right over the last 7 days`}
          </Text>
          <View style={styles.chart}>
            <LineChart
              values={accuracy}
              startLabel="30 days ago"
              endLabel="Today"
              accessibilityLabel="Share of right answers, 7-day average, over the last 30 days."
            />
          </View>
        </Surface>

        <Text style={styles.sectionTitle}>Badges</Text>
        <Text style={styles.small}>
          {data.badges.size} of {MILESTONES.length} earned
        </Text>
        <View style={styles.badgeGrid}>
          {MILESTONES.map((m) => {
            const earned = data.badges.get(m.id);
            return (
              <View
                key={m.id}
                style={[styles.badge, !earned && styles.badgeLocked]}
                accessible
                accessibilityLabel={`${m.title}: ${earned ? 'earned' : 'not yet'}. ${m.description}.`}
              >
                <View style={[styles.badgeIcon, !earned && styles.badgeIconLocked]}>
                  <Ionicons
                    name={MILESTONE_ICONS[m.kind]}
                    size={20}
                    color={earned ? colors.onAccent : colors.faint}
                  />
                </View>
                <Text style={styles.badgeTitle} numberOfLines={2}>
                  {m.title}
                </Text>
                <Text style={styles.badgeDate} numberOfLines={1}>
                  {earned
                    ? new Date(earned).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
                    : 'Not yet'}
                </Text>
              </View>
            );
          })}
        </View>

        <Text style={styles.sectionTitle}>Your pairs</Text>
        <Text style={styles.small}>
          {totals.active + totals.archived} cards · {totals.archived} archived ·{' '}
          {totals.mastered} mastered. Mastered: answered {MASTERED_MIN_ANSWERS}+ times,{' '}
          {MASTERED_MIN_PERCENT}%+ right.
        </Text>
        {pairs.length === 0 ? (
          <Text style={styles.note}>No language pairs yet. Create one in Settings.</Text>
        ) : null}
        {pairs.map((p) => {
          const isSelected = p.deckId === selectedId;
          const pairAccuracy = percent(p.correct, p.answered);
          return (
            <PressableScale
              key={p.deckId}
              onPress={() => setFocusId(p.deckId)}
              style={[styles.pairRow, isSelected && styles.pairRowSelected]}
            >
              <Text style={styles.pairName}>{pairName(p)}</Text>
              <View style={styles.pairCounts}>
                <Count value={p.active} label="in Study" />
                <Count value={p.archived} label="archived" />
                <Count value={p.active + p.archived} label="total" />
                <Count value={p.mastered} label="mastered" />
              </View>
              <Text style={styles.small}>
                {pairAccuracy
                  ? `${pairAccuracy} right (${p.correct} of ${p.answered} answers)`
                  : 'No answers yet'}
              </Text>
            </PressableScale>
          );
        })}

        {selected ? (
          <>
            <Text style={styles.sectionTitle}>Hardest words</Text>
            <Text style={styles.small}>
              {pairName(selected)} · cards in Study you get wrong most often
              {pairs.length > 1 ? '. Tap a pair above to switch.' : '.'}
            </Text>
            {hardest.length === 0 ? (
              <Text style={styles.note}>
                Nothing here yet. Words show up after you answer them wrong at least once.
              </Text>
            ) : (
              <Surface style={styles.hardList}>
                {hardest.map((card, index) => (
                  <View key={card.id} style={[styles.hardRow, index > 0 && styles.hardRowBorder]}>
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
                      <Text style={styles.hardWrong}>
                        {card.timesShown - card.timesCorrect} wrong
                      </Text>
                      <Text style={styles.hardCounts}>
                        {card.timesCorrect}/{card.timesShown} right
                      </Text>
                    </View>
                  </View>
                ))}
                <PressableScale onPress={() => void studyHardest()} style={styles.studyButton}>
                  <Text style={styles.studyButtonText}>
                    Study these {hardest.length} now
                  </Text>
                </PressableScale>
              </Surface>
            )}
          </>
        ) : null}
      </ScrollView>
      <Toast {...toast.props} />
    </ScreenBackground>
  );
}

function Tile({ value, label }: { value: number | string; label: string }) {
  const styles = useStyles();
  return (
    <View style={styles.tile}>
      <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

function Count({ value, label }: { value: number; label: string }) {
  const styles = useStyles();
  return (
    <View style={styles.count}>
      <Text style={styles.countValue}>{value}</Text>
      <Text style={styles.countLabel}>{label}</Text>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  list: {
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  cardTitle: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.text,
  },
  tiles: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  tile: {
    flex: 1,
    backgroundColor: colors.bgSoft,
    borderRadius: radius.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
  },
  tileValue: {
    fontFamily: fonts.displayBold,
    fontSize: 24,
    color: colors.text,
  },
  tileLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  flame: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.warmSoft,
  },
  // The streak keeps the warm Canal amber.
  flameLit: {
    backgroundColor: colors.warm,
  },
  streakText: {
    flex: 1,
    gap: 2,
  },
  streakNumber: {
    fontFamily: fonts.displayBold,
    fontSize: 26,
    color: colors.text,
  },
  best: {
    alignItems: 'center',
  },
  bestNumber: {
    fontFamily: fonts.displayBold,
    fontSize: 20,
    color: colors.text,
  },
  freezeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  freezeText: {
    flex: 1,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.md,
  },
  chart: {
    marginTop: spacing.md,
  },
  sectionTitle: {
    fontFamily: fonts.display,
    fontSize: 22,
    letterSpacing: -0.2,
    color: colors.text,
    marginTop: spacing.sm,
  },
  badgeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  badge: {
    width: '31%',
    flexGrow: 1,
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  badgeLocked: {
    backgroundColor: colors.bgSoft,
  },
  badgeIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeIconLocked: {
    backgroundColor: colors.cardSunk,
  },
  badgeTitle: {
    fontFamily: fonts.bodySemi,
    fontSize: 13,
    color: colors.text,
    textAlign: 'center',
  },
  badgeDate: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  pairRow: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  pairRowSelected: {
    borderColor: colors.accent,
    borderWidth: 2,
  },
  pairName: {
    fontFamily: fonts.bodySemi,
    fontSize: 17,
    color: colors.text,
  },
  pairCounts: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  count: {
    flex: 1,
  },
  countValue: {
    fontFamily: fonts.bodySemi,
    fontSize: 18,
    color: colors.text,
  },
  countLabel: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  small: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  note: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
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
    borderTopColor: colors.border,
  },
  hardText: {
    flex: 1,
    gap: 2,
  },
  hardSource: {
    fontFamily: fonts.cardSemi,
    fontSize: 17,
    lineHeight: 24,
    color: colors.text,
  },
  hardDestination: {
    fontFamily: fonts.cardMedium,
    fontSize: 15,
    lineHeight: 21,
    color: colors.muted,
  },
  hardScore: {
    alignItems: 'flex-end',
  },
  hardWrong: {
    fontFamily: fonts.bodySemi,
    fontSize: 15,
    color: colors.wrong,
  },
  hardCounts: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  studyButton: {
    marginTop: spacing.sm,
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  studyButtonText: {
    fontFamily: fonts.bodySemi,
    fontSize: 16,
    color: colors.onAccent,
  },
}));
