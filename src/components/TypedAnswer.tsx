import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { DirectionalText } from '@/src/components/DirectionalText';
import { PressableScale } from '@/src/components/PressableScale';
import type { StudyPrompt } from '@/src/hooks/useStudySession';
import { directionalTextStyle } from '@/src/i18n/rtl';
import type { AnswerComparison, DiffKind } from '@/src/study/compareAnswer';
import { colors, fonts, radius, spacing } from '@/src/theme';

type Props = {
  prompt: StudyPrompt;
  revealed: boolean;
  typedAnswer: string | null;
  comparison: AnswerComparison | null;
  onSubmit: (text: string) => void;
};

/**
 * Android ignores writingDirection on Text; a leading right-to-left mark
 * makes the line lay out RTL (same approach as DirectionalText).
 */
const RLM = '\u200F';

const segmentStyle: Record<DiffKind, object | null> = {
  match: null,
  wrong: { color: colors.wrong },
  missing: { color: colors.orangeDeep, backgroundColor: colors.orangeGlow },
  extra: { color: colors.wrong, textDecorationLine: 'line-through' },
};

/** Typed-answer prompt: type, check, then see a letter-by-letter comparison. */
export function TypedAnswerFace({ prompt, revealed, typedAnswer, comparison, onSubmit }: Props) {
  const [text, setText] = useState('');

  if (!revealed || !comparison) {
    const submit = () => onSubmit(text);
    return (
      <View style={styles.face}>
        <DirectionalText style={styles.prompt} language={prompt.promptLabel} align="center">
          {prompt.prompt}
        </DirectionalText>
        <Text style={styles.hint}>Type it in {prompt.answerLabel}</Text>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={`Answer in ${prompt.answerLabel}`}
          placeholderTextColor={colors.tabInactive}
          style={[styles.input, directionalTextStyle(text, prompt.answerLabel)]}
          // Keyboard autocorrect would silently fix the very typos we check.
          autoCorrect={false}
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="off"
          returnKeyType="done"
          submitBehavior="blurAndSubmit"
          onSubmitEditing={submit}
          autoFocus
          accessibilityLabel={`Type the answer in ${prompt.answerLabel}`}
        />
        <PressableScale onPress={submit} style={styles.check} accessibilityLabel="Check answer">
          <Text style={styles.checkText}>{text.trim() ? 'Check' : 'Show answer'}</Text>
        </PressableScale>
      </View>
    );
  }

  const blank = !(typedAnswer ?? '').trim();
  return (
    <View style={styles.face}>
      <DirectionalText style={styles.promptSmall} language={prompt.promptLabel} align="center">
        {prompt.prompt}
      </DirectionalText>
      <Text style={[styles.result, comparison.exact ? styles.resultCorrect : styles.resultWrong]}>
        {comparison.exact ? 'Correct' : blank ? 'No answer typed' : 'Not quite'}
      </Text>

      {!blank ? (
        <View style={styles.block}>
          <Text style={styles.caption}>Your answer</Text>
          <Text
            style={[styles.diff, prompt.answerRtl && styles.rtl]}
            accessibilityLabel={`Your answer: ${typedAnswer}`}
          >
            {prompt.answerRtl ? RLM : null}
            {comparison.segments.map((segment, index) => (
              <Text key={index} style={segmentStyle[segment.kind]}>
                {segment.text}
              </Text>
            ))}
          </Text>
        </View>
      ) : null}

      {!comparison.exact ? (
        <View style={styles.block}>
          <Text style={styles.caption}>Correct answer</Text>
          <DirectionalText style={styles.answer} language={prompt.answerLabel} align="center">
            {prompt.answer}
          </DirectionalText>
        </View>
      ) : null}

      {!comparison.exact && !blank ? (
        <View style={styles.legend}>
          <Text style={[styles.legendItem, segmentStyle.wrong]}>wrong letter</Text>
          <Text style={[styles.legendItem, segmentStyle.missing]}>missing</Text>
          <Text style={[styles.legendItem, segmentStyle.extra]}>extra</Text>
        </View>
      ) : null}

      {prompt.example ? (
        <DirectionalText style={styles.example} language={prompt.answerLabel} align="center" rich>
          {prompt.example}
        </DirectionalText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  face: {
    width: '100%',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  prompt: {
    width: '100%',
    fontFamily: fonts.cardSemi,
    fontSize: 32,
    lineHeight: 42,
    color: colors.ink,
    textAlign: 'center',
  },
  promptSmall: {
    width: '100%',
    fontFamily: fonts.cardMedium,
    fontSize: 17,
    lineHeight: 24,
    color: colors.slate,
    textAlign: 'center',
  },
  hint: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.slate,
    textAlign: 'center',
  },
  input: {
    width: '100%',
    backgroundColor: colors.white,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.paperEdge,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontFamily: fonts.body,
    fontSize: 20,
    color: colors.ink,
    textAlign: 'left',
  },
  rtl: {
    writingDirection: 'rtl',
  },
  check: {
    alignSelf: 'stretch',
    backgroundColor: colors.ink,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  checkText: {
    fontFamily: fonts.bodySemi,
    fontSize: 16,
    color: colors.white,
  },
  result: {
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
  block: {
    width: '100%',
    alignItems: 'center',
    gap: 2,
  },
  caption: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: colors.slate,
  },
  diff: {
    width: '100%',
    fontFamily: fonts.cardSemi,
    fontSize: 28,
    lineHeight: 38,
    // Letter spacing would pull joined Persian letters apart.
    letterSpacing: 0,
    color: colors.ink,
    textAlign: 'center',
  },
  answer: {
    width: '100%',
    fontFamily: fonts.cardSemi,
    fontSize: 28,
    lineHeight: 38,
    letterSpacing: 0,
    color: colors.correct,
    textAlign: 'center',
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  legendItem: {
    fontFamily: fonts.body,
    fontSize: 12,
    paddingHorizontal: 4,
    borderRadius: 4,
  },
  example: {
    width: '100%',
    fontFamily: fonts.card,
    fontSize: 16,
    lineHeight: 24,
    fontStyle: 'italic',
    color: colors.slate,
    textAlign: 'center',
    paddingHorizontal: spacing.sm,
  },
});
