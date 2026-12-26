import { useEffect, useState } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { DirectionalText } from '@/src/components/DirectionalText';
import { PressableScale } from '@/src/components/PressableScale';
import { TypedAnswerFace } from '@/src/components/TypedAnswer';
import type { StudyPrompt } from '@/src/hooks/useStudySession';
import type { AnswerComparison } from '@/src/study/compareAnswer';
import { fonts, motion, radius, shadows, spacing, themedStyles } from '@/src/theme';

type Props = {
  prompt: StudyPrompt;
  revealed: boolean;
  progressLabel: string;
  pickedOption?: string | null;
  onReveal: () => void;
  onChoose?: (option: string) => void;
  typedAnswer?: string | null;
  typedComparison?: AnswerComparison | null;
  onSubmitTyped?: (text: string) => void;
};

function sameText(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
}

function ExampleLine({
  text,
  language,
}: {
  text: string;
  language?: string | null;
}) {
  const styles = useStyles();
  if (!text) return null;
  return (
    <DirectionalText
      style={styles.example}
      language={language}
      align="center"
      rich
    >
      {text}
    </DirectionalText>
  );
}

export function FlashCardFace({
  prompt,
  revealed,
  progressLabel,
  pickedOption,
  onReveal,
  onChoose,
  typedAnswer = null,
  typedComparison = null,
  onSubmitTyped,
}: Props) {
  const styles = useStyles();
  const isChoice = prompt.format === 'choice' && !!prompt.options?.length;
  const isTyped = prompt.format === 'typed';
  const { height } = useWindowDimensions();

  // Flashcards turn over in 3D to show the answer (a plain switch when the
  // phone asks for less motion). The card is remounted for every draw.
  const reduceMotion = useReducedMotion();
  const [showBack, setShowBack] = useState(revealed);
  const flip = useSharedValue(0);
  useEffect(() => {
    if (revealed === showBack) return;
    if (!revealed || reduceMotion || isChoice || isTyped) {
      flip.value = 0;
      setShowBack(revealed);
      return;
    }
    const land = () => {
      setShowBack(true);
      flip.value = -90;
      flip.value = withTiming(0, { duration: 170, easing: Easing.out(Easing.cubic) });
    };
    flip.value = withTiming(90, { duration: 150, easing: Easing.in(Easing.cubic) }, (done) => {
      if (done) runOnJS(land)();
    });
  }, [revealed, showBack, reduceMotion, isChoice, isTyped, flip]);
  const flipStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1200 }, { rotateY: `${flip.value}deg` }],
  }));
  const flashMinHeight = Math.max(300, Math.round(height * 0.52));
  const choiceResolved = isChoice && revealed && !!pickedOption;
  const pickedCorrect =
    choiceResolved && pickedOption
      ? sameText(pickedOption, prompt.answer)
      : false;

  return (
    <PressableScale
      onPress={
        revealed || isChoice || isTyped ? undefined : onReveal
      }
      style={styles.pressable}
      accessibilityLabel={
        isChoice && !revealed
          ? 'Choose the correct answer'
          : isTyped && !revealed
            ? 'Type the answer'
            : revealed
            ? 'Answer revealed'
            : 'Tap to reveal the answer'
      }
    >
      <Animated.View
        style={[
          styles.card,
          isChoice || isTyped ? styles.cardChoice : { minHeight: flashMinHeight },
          flipStyle,
        ]}
      >
        <View style={styles.topRow}>
          <Text style={styles.mode}>
            {isChoice ? 'Choice · ' : isTyped ? 'Type · ' : ''}
            {prompt.promptLabel} → {prompt.answerLabel}
          </Text>
          <View style={styles.progressChip}>
            <Text style={styles.progress}>{progressLabel}</Text>
          </View>
        </View>

        {isTyped ? (
          <Animated.View key="typed" entering={FadeIn.duration(motion.snappy)}>
            <TypedAnswerFace
              prompt={prompt}
              revealed={revealed}
              typedAnswer={typedAnswer}
              comparison={typedComparison}
              onSubmit={(text) => onSubmitTyped?.(text)}
            />
          </Animated.View>
        ) : isChoice ? (
          <Animated.View
            key="choice"
            entering={FadeIn.duration(motion.snappy)}
            style={styles.face}
          >
            <DirectionalText
              style={styles.promptChoice}
              language={prompt.promptLabel}
              align="center"
            >
              {prompt.prompt}
            </DirectionalText>
            {choiceResolved ? (
              <Text
                style={[
                  styles.resultLabel,
                  pickedCorrect ? styles.resultCorrect : styles.resultWrong,
                ]}
              >
                {pickedCorrect ? 'Correct' : 'Incorrect'}
              </Text>
            ) : (
              <Text style={styles.hint}>Pick the matching word</Text>
            )}
            <View style={styles.options}>
              {prompt.options!.map((option) => {
                const isCorrectOption = sameText(option, prompt.answer);
                const isPicked =
                  !!pickedOption && sameText(option, pickedOption);
                const showFeedback = choiceResolved;
                const optionStyle = [
                  styles.option,
                  showFeedback && isCorrectOption && styles.optionCorrect,
                  showFeedback &&
                    isPicked &&
                    !isCorrectOption &&
                    styles.optionWrong,
                ];
                const textStyle = [
                  styles.optionText,
                  showFeedback && isCorrectOption && styles.optionTextCorrect,
                  showFeedback &&
                    isPicked &&
                    !isCorrectOption &&
                    styles.optionTextWrong,
                ];

                return (
                  <PressableScale
                    key={option}
                    onPress={
                      revealed ? undefined : () => onChoose?.(option)
                    }
                    style={optionStyle}
                    accessibilityLabel={`Answer ${option}`}
                  >
                    <DirectionalText
                      style={textStyle}
                      language={prompt.answerLabel}
                      align="center"
                    >
                      {option}
                    </DirectionalText>
                  </PressableScale>
                );
              })}
            </View>
            {choiceResolved ? (
              <ExampleLine
                text={prompt.example}
                language={prompt.answerLabel}
              />
            ) : null}
            {choiceResolved ? (
              <Text style={styles.hint}>Tap Continue for the next card</Text>
            ) : null}
          </Animated.View>
        ) : !showBack ? (
          <View key="front" style={styles.face}>
            <DirectionalText
              style={styles.prompt}
              language={prompt.promptLabel}
              align="center"
            >
              {prompt.prompt}
            </DirectionalText>
            <Text style={styles.hint}>Tap to reveal</Text>
          </View>
        ) : (
          <View key="back" style={styles.face}>
            <DirectionalText
              style={styles.promptSmall}
              language={prompt.promptLabel}
              align="center"
            >
              {prompt.prompt}
            </DirectionalText>
            <View style={styles.divider} />
            <DirectionalText
              style={styles.answer}
              language={prompt.answerLabel}
              align="center"
            >
              {prompt.answer}
            </DirectionalText>
            <ExampleLine
              text={prompt.example}
              language={prompt.answerLabel}
            />
            <Text style={styles.hint}>
              Swipe right if correct · left if wrong
            </Text>
          </View>
        )}
      </Animated.View>
    </PressableScale>
  );
}

const useStyles = themedStyles((colors) => ({
  pressable: {
    width: '100%',
    alignSelf: 'stretch',
  },
  card: {
    width: '100%',
    alignSelf: 'stretch',
    backgroundColor: colors.card,
    borderRadius: radius.card,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.soft,
    justifyContent: 'center',
  },
  // Multiple choice and typed answers: tighter, so all answers fit.
  cardChoice: {
    minHeight: 0,
    paddingBottom: spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.md,
    width: '100%',
  },
  mode: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.muted,
  },
  progressChip: {
    backgroundColor: colors.accentGlow,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  progress: {
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    color: colors.accentText,
  },
  face: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  prompt: {
    width: '100%',
    fontFamily: fonts.cardSemi,
    fontSize: 40,
    lineHeight: 52,
    letterSpacing: 0.2,
    color: colors.text,
  },
  promptChoice: {
    width: '100%',
    fontFamily: fonts.cardSemi,
    fontSize: 28,
    lineHeight: 36,
    letterSpacing: 0.1,
    color: colors.text,
  },
  promptSmall: {
    width: '100%',
    fontFamily: fonts.cardMedium,
    fontSize: 17,
    lineHeight: 24,
    color: colors.muted,
  },
  divider: {
    width: 36,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.accent,
  },
  answer: {
    width: '100%',
    fontFamily: fonts.cardSemi,
    fontSize: 34,
    lineHeight: 44,
    letterSpacing: 0.2,
    color: colors.text,
  },
  example: {
    width: '100%',
    fontFamily: fonts.card,
    fontSize: 16,
    lineHeight: 24,
    fontStyle: 'italic',
    color: colors.muted,
    paddingHorizontal: spacing.sm,
  },
  hint: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.muted,
    textAlign: 'center',
  },
  resultLabel: {
    fontFamily: fonts.bodySemi,
    fontSize: 15,
    textAlign: 'center',
  },
  resultCorrect: {
    color: colors.correct,
  },
  resultWrong: {
    color: colors.wrong,
  },
  options: {
    width: '100%',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  option: {
    width: '100%',
    backgroundColor: colors.bgSoft,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 12,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  optionCorrect: {
    backgroundColor: colors.correctSoft,
    borderColor: colors.correct,
  },
  optionWrong: {
    backgroundColor: colors.wrongSoft,
    borderColor: colors.wrong,
  },
  optionText: {
    width: '100%',
    fontFamily: fonts.cardMedium,
    fontSize: 17,
    lineHeight: 24,
    color: colors.text,
  },
  optionTextCorrect: {
    color: colors.correct,
    fontFamily: fonts.cardSemi,
  },
  optionTextWrong: {
    color: colors.wrong,
    fontFamily: fonts.cardSemi,
  },
}));
