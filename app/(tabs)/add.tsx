import { useRef, useState } from 'react';
import { Image, Text, TextInput, type TextInput as TextInputType } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { BrandHeader } from '@/src/components/BrandHeader';
import { DeckSwitcher } from '@/src/components/DeckSwitcher';
import { EmptyState } from '@/src/components/EmptyState';
import { ExampleTextInput } from '@/src/components/ExampleTextInput';
import { PressableScale } from '@/src/components/PressableScale';
import { useTabBarSpace } from '@/src/components/FloatingTabBar';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { Toast, useToast } from '@/src/components/Toast';
import { deckLabel } from '@/src/db/decks';
import { useActiveCards } from '@/src/hooks/useCards';
import { useDecks } from '@/src/hooks/useDecks';
import { directionalTextStyle, isRtlLanguage } from '@/src/i18n/rtl';
import { fonts, radius, spacing, themedStyles, useTheme } from '@/src/theme';

/** Space kept between the focused field and the top of the keyboard. */
const KEYBOARD_GAP = 24;

export default function AddScreen() {
  const styles = useStyles();
  const tabSpace = useTabBarSpace();
  const { colors } = useTheme();
  const { decks, activeDeck, select } = useDecks();
  const { create } = useActiveCards();
  const [sourceText, setSourceText] = useState('');
  const [destinationText, setDestinationText] = useState('');
  const [exampleText, setExampleText] = useState('');
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const setToast = toast.show;
  const sourceRef = useRef<TextInputType>(null);
  const destinationRef = useRef<TextInputType>(null);
  const exampleRef = useRef<TextInputType>(null);

  const onSave = async () => {
    if (!activeDeck) {
      setToast('Create a language pair in Settings first');
      return;
    }
    if (!sourceText.trim() || !destinationText.trim()) {
      setToast('Fill in both sides of the card');
      return;
    }
    setSaving(true);
    try {
      const word = sourceText.trim();
      await create({ sourceText, destinationText, exampleText });
      setSourceText('');
      setDestinationText('');
      setExampleText('');
      setToast(`Added “${word}”`);
      // Keep the keyboard up for rapid entry of the next card.
      requestAnimationFrame(() => {
        sourceRef.current?.focus();
      });
    } catch (err) {
      // Keep what was typed so nothing is lost; the user can retry.
      toast.showError('Couldn’t save the card. Please try again.', err);
    } finally {
      setSaving(false);
    }
  };

  if (!activeDeck) {
    return (
      <ScreenBackground>
        <BrandHeader subtitle="Add a card" />
        <EmptyState
          image={require('../../assets/images/add-screen-canal.png')}
          title="No language pair yet"
          message="Go to Settings and create a source → destination pair before adding cards."
        />
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground>
      <BrandHeader subtitle={deckLabel(activeDeck)} />
      <DeckSwitcher
        decks={decks}
        activeDeckId={activeDeck.id}
        onSelect={(id) => void select(id)}
      />
      {/*
        Edge-to-edge Android no longer resizes the window for the keyboard,
        so scroll the focused field above the keyboard ourselves. The
        illustration stays mounted: removing it when the keyboard opened
        shifted the form after the scroll position was computed.
      */}
      <KeyboardAwareScrollView
        style={styles.flex}
        contentContainerStyle={[styles.form, { paddingBottom: tabSpace }]}
        bottomOffset={KEYBOARD_GAP}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Image
          source={require('../../assets/images/add-screen-canal.png')}
          style={styles.illustration}
          resizeMode="cover"
        />
        <Text style={styles.label}>{activeDeck.sourceLanguage}</Text>
        <TextInput
          ref={sourceRef}
          value={sourceText}
          onChangeText={setSourceText}
          placeholder={`Word in ${activeDeck.sourceLanguage}`}
          placeholderTextColor={colors.faint}
          style={[
            styles.input,
            directionalTextStyle(sourceText, activeDeck.sourceLanguage),
          ]}
          autoCapitalize="sentences"
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => destinationRef.current?.focus()}
        />
        <Text style={styles.label}>{activeDeck.destinationLanguage}</Text>
        <TextInput
          ref={destinationRef}
          value={destinationText}
          onChangeText={setDestinationText}
          placeholder={`Word in ${activeDeck.destinationLanguage}`}
          placeholderTextColor={colors.faint}
          style={[
            styles.input,
            directionalTextStyle(
              destinationText,
              activeDeck.destinationLanguage
            ),
          ]}
          autoCapitalize="sentences"
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => exampleRef.current?.focus()}
        />
        <Text style={styles.label}>Example (optional)</Text>
        <Text style={styles.hint}>
          New lines can mix LTR and RTL. Select text and hold ~1s for bold,
          italic, color, or force direction.
        </Text>
        <ExampleTextInput
          ref={exampleRef}
          value={exampleText}
          onChangeText={setExampleText}
          placeholder="A sentence using the word"
          placeholderTextColor={colors.faint}
          style={[
            styles.input,
            styles.exampleInput,
            directionalTextStyle(
              exampleText,
              isRtlLanguage(activeDeck.destinationLanguage) ||
                isRtlLanguage(activeDeck.sourceLanguage)
                ? activeDeck.destinationLanguage
                : undefined
            ),
          ]}
          autoCapitalize="sentences"
          multiline
          blurOnSubmit={false}
        />
        <PressableScale
          onPress={() => void onSave()}
          disabled={saving}
          style={[styles.button, saving && styles.buttonDisabled]}
        >
          <Text style={styles.buttonText}>
            {saving ? 'Saving…' : 'Add card'}
          </Text>
        </PressableScale>
      </KeyboardAwareScrollView>
      <Toast {...toast.props} />
    </ScreenBackground>
  );
}

const useStyles = themedStyles((colors) => ({
  flex: {
    flex: 1,
  },
  form: {
    flexGrow: 1,
    gap: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  illustration: {
    width: '100%',
    height: 180,
    borderRadius: radius.lg,
    marginBottom: spacing.md,
  },
  label: {
    fontFamily: fonts.bodySemi,
    fontSize: 14,
    color: colors.textSoft,
    marginTop: spacing.sm,
  },
  hint: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
    color: colors.faint,
    marginBottom: 2,
  },
  input: {
    backgroundColor: colors.field,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontFamily: fonts.body,
    fontSize: 18,
    color: colors.text,
  },
  exampleInput: {
    minHeight: 88,
    textAlignVertical: 'top',
    fontSize: 16,
  },
  button: {
    marginTop: spacing.lg,
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: 15,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    fontFamily: fonts.bodySemi,
    fontSize: 17,
    color: colors.onAccent,
  },
}));
