import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState, type ReactNode } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated, { FadeIn } from 'react-native-reanimated';

import { BrandHeader } from '@/src/components/BrandHeader';
import { DeckSwitcher } from '@/src/components/DeckSwitcher';
import { DirectionSwitch } from '@/src/components/DirectionSwitch';
import { EmptyState } from '@/src/components/EmptyState';
import { FlashCardFace } from '@/src/components/FlashCard';
import { GoalRing } from '@/src/components/GoalRing';
import { BadgeBanner } from '@/src/components/BadgeBanner';
import { GoalSummaryCard } from '@/src/components/GoalSummaryCard';
import { GradeButtons } from '@/src/components/GradeButtons';
import { PressableScale } from '@/src/components/PressableScale';
import { useTabBarSpace } from '@/src/components/FloatingTabBar';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { SwipeDeck } from '@/src/components/SwipeDeck';
import { deckLabel } from '@/src/db/decks';
import { getHardestCards } from '@/src/db/stats';
import { useDecks } from '@/src/hooks/useDecks';
import { useStudyFocus } from '@/src/hooks/useStudyFocus';
import { useStudySession } from '@/src/hooks/useStudySession';
import { fonts, motion, radius, spacing, themedStyles, useTheme } from '@/src/theme';

/** Room under a typed-answer field for its Check button. */
const TYPED_KEYBOARD_GAP = 90;

export default function StudyScreen() {
  const styles = useStyles();
  const tabSpace = useTabBarSpace();
  const { colors } = useTheme();
  const {
    current,
    revealed,
    loading,
    poolSize,
    counts,
    progressLabel,
    activeDeck,
    decks,
    select,
    reveal,
    grade,
    answerChoice,
    confirmChoice,
    pickedOption,
    submitTyped,
    typedAnswer,
    typedComparison,
    focusRun,
    endFocus,
    today,
    dailyGoal,
    goalSummary,
    dismissGoalSummary,
    newBadges,
    dismissBadges,
  } = useStudySession();

  const { setQuestionDirection } = useDecks();

  // Words of this pair you most often get wrong, for a short review.
  const db = useSQLiteContext();
  const focus = useStudyFocus();
  const [hardIds, setHardIds] = useState<string[]>([]);
  const activeDeckId = activeDeck?.id ?? null;
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      if (!activeDeckId) {
        setHardIds([]);
        return undefined;
      }
      getHardestCards(db, activeDeckId)
        .then((cards) => alive && setHardIds(cards.map((card) => card.id)))
        .catch(() => alive && setHardIds([]));
      return () => {
        alive = false;
      };
      // Reload after answers: today.answered changes with each one.
    }, [db, activeDeckId, today.answered])
  );
  const reviewHardWords = () => {
    if (activeDeckId && hardIds.length > 0) focus.start(activeDeckId, 'Hard words', hardIds);
  };

  // The goal summary first; a new badge waits until it is closed.
  const summaryOverlay = goalSummary ? (
    <GoalSummaryCard summary={goalSummary} onClose={dismissGoalSummary} />
  ) : newBadges.length > 0 ? (
    <BadgeBanner badges={newBadges} onDone={dismissBadges} />
  ) : null;

  const header = (subtitle: string) => (
    <View style={styles.header}>
      <View style={styles.headerText}>
        <BrandHeader subtitle={subtitle} />
      </View>
      <GoalRing answered={today.answered} goal={dailyGoal} />
    </View>
  );

  if (focusRun?.done) {
    const { correct, answered, title } = focusRun;
    return (
      <ScreenBackground>
        <BrandHeader subtitle={title} />
        <View style={styles.center}>
          <View style={styles.summary}>
            <Text style={styles.summaryTitle}>
              {answered === 0 ? 'Nothing left to review' : 'Review finished'}
            </Text>
            <Text style={styles.summaryText}>
              {answered === 0
                ? 'These cards are no longer in Study.'
                : `${correct} of ${answered} right`}
            </Text>
            <PressableScale onPress={endFocus} style={styles.summaryButton}>
              <Text style={styles.summaryButtonText}>Back to studying</Text>
            </PressableScale>
          </View>
        </View>
        {summaryOverlay}
      </ScreenBackground>
    );
  }

  if (loading) {
    return (
      <ScreenBackground>
        <BrandHeader subtitle="Flashcards" />
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
        {summaryOverlay}
      </ScreenBackground>
    );
  }

  if (!activeDeck) {
    return (
      <ScreenBackground>
        <BrandHeader subtitle="Flashcards" />
        <EmptyState
          image={require('../../assets/images/empty-pool.png')}
          title="Choose your languages"
          message="Create a language pair in Settings (for example Spanish → English), then add cards and study."
        />
        {summaryOverlay}
      </ScreenBackground>
    );
  }

  if (focusRun && !current) {
    // Waiting for the review's pair to load.
    return (
      <ScreenBackground>
        <BrandHeader subtitle={focusRun.title} />
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} size="large" />
          <PressableScale onPress={endFocus} style={styles.focusEnd}>
            <Text style={styles.focusEndText}>End review</Text>
          </PressableScale>
        </View>
        {summaryOverlay}
      </ScreenBackground>
    );
  }

  if (!current || poolSize === 0) {
    return (
      <ScreenBackground>
        <BrandHeader subtitle={deckLabel(activeDeck)} />
        <DeckSwitcher
          decks={decks}
          activeDeckId={activeDeck.id}
          onSelect={(id) => void select(id)}
        />
        <EmptyState
          image={require('../../assets/images/empty-pool.png')}
          title="No cards in this pair"
          message={`Add words for ${deckLabel(activeDeck)} from the Add tab, then come back to study.`}
        />
        {summaryOverlay}
      </ScreenBackground>
    );
  }

  const isChoice = current.format === 'choice';
  const isTyped = current.format === 'typed';
  const choiceCorrect =
    !!pickedOption &&
    pickedOption.trim().toLocaleLowerCase() ===
      current.answer.trim().toLocaleLowerCase();

  const subtitle = isChoice
    ? revealed
      ? choiceCorrect
        ? 'Correct · tap Continue'
        : 'Incorrect · tap Continue'
      : 'Choose the matching word'
    : isTyped
      ? revealed
        ? typedComparison?.exact
          ? 'Correct · tap Continue'
          : 'Compare your answer'
        : 'Type the answer'
      : 'Tap to reveal · swipe to grade';

  let actions: ReactNode = null;
  if (isChoice) {
    if (revealed) {
      actions = <GradeButtons visible onContinue={() => void confirmChoice()} />;
    }
  } else if (isTyped) {
    if (revealed && typedComparison) {
      actions = typedComparison.exact ? (
        <GradeButtons visible onContinue={() => void grade(true)} />
      ) : (
        <GradeButtons
          visible
          wrongLabel="Continue"
          correctLabel="I was right anyway"
          onWrong={() => void grade(false)}
          onCorrect={() => void grade(true)}
        />
      );
    }
  } else {
    actions = (
      <GradeButtons
        visible={revealed}
        onWrong={() => void grade(false)}
        onCorrect={() => void grade(true)}
      />
    );
  }

  return (
    <ScreenBackground>
      {header(subtitle)}
      {/* Pair chips (they scroll) or the review bar, with the direction pill
          always visible on the right. */}
      <View style={styles.topRow}>
        {focusRun ? (
          <View style={[styles.focusBar, styles.topRowMain]}>
            <Text style={styles.focusText} numberOfLines={1}>
              {focusRun.title} · {Math.min(focusRun.answered + 1, focusRun.total)} of{' '}
              {focusRun.total}
            </Text>
            <PressableScale onPress={endFocus} style={styles.focusEnd}>
              <Text style={styles.focusEndText}>End</Text>
            </PressableScale>
          </View>
        ) : (
          <DeckSwitcher
            decks={decks}
            activeDeckId={activeDeck.id}
            onSelect={(id) => void select(id)}
            style={styles.topRowMain}
          />
        )}
        <DirectionSwitch
          deck={activeDeck}
          onChange={(direction) => void setQuestionDirection(activeDeck.id, direction)}
        />
      </View>
      {/* Keyboard-aware so the typed-answer field and its button stay visible. */}
      <KeyboardAwareScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.stage, { paddingBottom: tabSpace }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        bottomOffset={TYPED_KEYBOARD_GAP}
      >
        <Animated.View
          key={current.drawId}
          entering={FadeIn.duration(motion.snappy)}
          style={styles.deckBlock}
        >
          <SwipeDeck enabled={current.format === 'flashcard' && revealed} onGrade={grade}>
            <FlashCardFace
              prompt={current}
              revealed={revealed}
              progressLabel={progressLabel}
              pickedOption={pickedOption}
              onReveal={reveal}
              onChoose={answerChoice}
              typedAnswer={typedAnswer}
              typedComparison={typedComparison}
              onSubmitTyped={submitTyped}
            />
          </SwipeDeck>
        </Animated.View>
        {actions}
        <View style={styles.footer}>
          <Text style={styles.poolHint}>
            {deckLabel(activeDeck)} · {poolSize} card
            {poolSize === 1 ? '' : 's'}
          </Text>
          {counts && !focusRun ? (
            <Text
              style={styles.queueCounts}
              accessibilityLabel={`${counts.learning} learning, ${counts.waiting} waiting, ${counts.learned} learned`}
            >
              {counts.learning} learning · {counts.waiting} waiting · {counts.learned} learned
              {counts.due > 0 ? ` (${counts.due} to review)` : ''}
            </Text>
          ) : null}
          {!focusRun && hardIds.length > 0 ? (
            <PressableScale
              onPress={reviewHardWords}
              style={styles.hardButton}
              accessibilityLabel={`Review your ${hardIds.length} hardest words`}
            >
              <Ionicons name="flash-outline" size={15} color={colors.accentText} />
              <Text style={styles.hardButtonText}>Review hard words ({hardIds.length})</Text>
            </PressableScale>
          ) : null}
        </View>
      </KeyboardAwareScrollView>
      {summaryOverlay}
    </ScreenBackground>
  );
}

const useStyles = themedStyles((colors) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  headerText: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  stage: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingBottom: spacing.lg,
    gap: spacing.md,
  },
  deckBlock: {
    width: '100%',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  // Explicit values: the chip scroller sets flexGrow/flexShrink to 0.
  topRowMain: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    marginBottom: 0,
  },
  focusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.accentGlow,
    borderRadius: radius.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    paddingVertical: spacing.xs,
    marginBottom: spacing.sm,
  },
  focusText: {
    flex: 1,
    fontFamily: fonts.bodySemi,
    fontSize: 15,
    color: colors.text,
  },
  focusEnd: {
    backgroundColor: colors.card,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  focusEndText: {
    fontFamily: fonts.bodySemi,
    fontSize: 14,
    color: colors.text,
  },
  summary: {
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.card,
    borderRadius: radius.card,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  summaryTitle: {
    fontFamily: fonts.display,
    fontSize: 24,
    color: colors.text,
  },
  summaryText: {
    fontFamily: fonts.body,
    fontSize: 17,
    color: colors.muted,
  },
  summaryButton: {
    marginTop: spacing.md,
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  summaryButtonText: {
    fontFamily: fonts.bodySemi,
    fontSize: 16,
    color: colors.onAccent,
  },
  footer: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  hardButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.accentGlow,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  hardButtonText: {
    fontFamily: fonts.bodySemi,
    fontSize: 14,
    color: colors.accentText,
  },
  queueCounts: {
    textAlign: 'center',
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  poolHint: {
    alignSelf: 'center',
    textAlign: 'center',
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.muted,
    backgroundColor: colors.glass,
    overflow: 'hidden',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
}));
