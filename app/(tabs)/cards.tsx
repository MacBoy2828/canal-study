import { useNavigation } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { filterCards } from '@/src/cards/search';
import { BrandHeader } from '@/src/components/BrandHeader';
import { CardsArchiveSwitch } from '@/src/components/CardsArchiveSwitch';
import { CardSearchBox, NoSearchMatches } from '@/src/components/CardSearch';
import { DeckSwitcher } from '@/src/components/DeckSwitcher';
import { DirectionalText } from '@/src/components/DirectionalText';
import { EmptyState } from '@/src/components/EmptyState';
import { ExampleTextInput } from '@/src/components/ExampleTextInput';
import { useTabBarSpace } from '@/src/components/FloatingTabBar';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { Toast, useToast } from '@/src/components/Toast';
import { deckLabel } from '@/src/db/decks';
import type { Flashcard } from '@/src/db/types';
import { useActiveCards } from '@/src/hooks/useCards';
import { useDecks } from '@/src/hooks/useDecks';
import { directionalTextStyle, isRtlLanguage } from '@/src/i18n/rtl';
import { fonts, motion, radius, shadows, spacing, themedStyles, useTheme } from '@/src/theme';

/** Space kept between the focused field and the top of the keyboard. */
const KEYBOARD_GAP = 24;

export default function CardsScreen() {
  const styles = useStyles();
  const tabSpace = useTabBarSpace();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { decks, activeDeck, select, archiveAfterCorrect } = useDecks();
  const { cards, loading, update, remove } = useActiveCards();
  const [query, setQuery] = useState('');
  const toast = useToast();
  const [editing, setEditing] = useState<Flashcard | null>(null);
  // The editor is drawn over this screen: hide the floating tab bar meanwhile.
  const navigation = useNavigation();
  useEffect(() => {
    navigation.setOptions({ tabBarStyle: editing ? { display: 'none' } : undefined });
  }, [editing, navigation]);
  const [sourceText, setSourceText] = useState('');
  const [destinationText, setDestinationText] = useState('');
  const [exampleText, setExampleText] = useState('');

  const closeEdit = useCallback(() => setEditing(null), []);

  // The editor is not a <Modal>, so handle the Android back button here.
  useEffect(() => {
    if (!editing) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeEdit();
      return true;
    });
    return () => sub.remove();
  }, [editing, closeEdit]);

  const filtered = useMemo(
    () => filterCards(cards, query),
    [cards, query]
  );

  const openEdit = (card: Flashcard) => {
    setEditing(card);
    setSourceText(card.sourceText);
    setDestinationText(card.destinationText);
    setExampleText(card.exampleText);
  };

  const saveEdit = async () => {
    if (!editing) return;
    if (!sourceText.trim() || !destinationText.trim()) {
      Alert.alert('Missing fields', 'Both sides of the card are required.');
      return;
    }
    try {
      await update(editing.id, { sourceText, destinationText, exampleText });
      setEditing(null);
    } catch (err) {
      // Keep the editor open with the text so nothing is lost.
      toast.showError('Couldn’t save your changes. Please try again.', err);
    }
  };

  const confirmDelete = (card: Flashcard) => {
    Alert.alert('Delete card?', `"${card.sourceText}" will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          remove(card.id).catch((err) =>
            toast.showError('Couldn’t delete the card. Please try again.', err)
          );
        },
      },
    ]);
  };

  if (!activeDeck) {
    return (
      <ScreenBackground>
        <BrandHeader subtitle="Active cards" />
        <EmptyState
          image={require('../../assets/images/empty-pool.png')}
          title="No language pair"
          message="Create a source → destination pair in Settings first."
        />
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground>
      <BrandHeader subtitle={deckLabel(activeDeck)} />
      <CardsArchiveSwitch current="cards" />
      <DeckSwitcher
        decks={decks}
        activeDeckId={activeDeck.id}
        onSelect={(id) => void select(id)}
      />
      {loading ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
      ) : cards.length === 0 ? (
        <EmptyState
          image={require('../../assets/images/empty-pool.png')}
          title="No active cards"
          message={`Add ${activeDeck.sourceLanguage} ↔ ${activeDeck.destinationLanguage} cards from the Add tab.`}
        />
      ) : (
        <>
          <CardSearchBox value={query} onChangeText={setQuery} />
          {filtered.length === 0 ? (
            <NoSearchMatches query={query} />
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(item) => item.id}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[styles.list, { paddingBottom: tabSpace }]}
              renderItem={({ item, index }) => (
                <Animated.View
                  entering={FadeInDown.duration(motion.normal)
                    .delay(Math.min(index, 8) * 40)
                    .springify()
                    .damping(18)}
                  style={styles.row}
                >
                  <Pressable style={styles.main} onPress={() => openEdit(item)}>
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
                      Correct {item.timesCorrect} / {archiveAfterCorrect} ·
                      Shown {item.timesShown}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => confirmDelete(item)}
                    style={styles.delete}
                  >
                    <Text style={styles.deleteText}>Delete</Text>
                  </Pressable>
                </Animated.View>
              )}
            />
          )}
        </>
      )}

      {editing ? (
        // Drawn inside the screen rather than in a <Modal>: on Android a
        // Modal is a separate window, and the keyboard-aware scroll view
        // below follows the keyboard of the main window.
        <Animated.View
          entering={FadeIn.duration(motion.snappy)}
          style={styles.modalRoot}
        >
          <View style={styles.modalBackdrop} />
          <KeyboardAwareScrollView
            style={styles.modalScrollRoot}
            contentContainerStyle={[
              styles.modalContent,
              { paddingBottom: Math.max(insets.bottom, spacing.md) },
            ]}
            bottomOffset={KEYBOARD_GAP}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Pressable
              style={styles.modalCenter}
              onPress={closeEdit}
              accessibilityLabel="Close editor"
            >
              <View
                style={styles.modalCard}
                // Keep taps inside the card from closing the editor.
                onStartShouldSetResponder={() => true}
              >
                <Text style={styles.modalTitle}>Edit card</Text>
                <Text style={styles.modalLabel}>{activeDeck.sourceLanguage}</Text>
                <TextInput
                  value={sourceText}
                  onChangeText={setSourceText}
                  style={[
                    styles.input,
                    directionalTextStyle(sourceText, activeDeck.sourceLanguage),
                  ]}
                  placeholder={activeDeck.sourceLanguage}
                  placeholderTextColor={colors.faint}
                  autoCapitalize="sentences"
                  autoFocus
                />
                <Text style={styles.modalLabel}>
                  {activeDeck.destinationLanguage}
                </Text>
                <TextInput
                  value={destinationText}
                  onChangeText={setDestinationText}
                  style={[
                    styles.input,
                    directionalTextStyle(
                      destinationText,
                      activeDeck.destinationLanguage
                    ),
                  ]}
                  placeholder={activeDeck.destinationLanguage}
                  placeholderTextColor={colors.faint}
                  autoCapitalize="sentences"
                />
                <Text style={styles.modalLabel}>Example (optional)</Text>
                <Text style={styles.hint}>
                  New lines can mix LTR and RTL. Select text and hold ~1s for
                  styles.
                </Text>
                <ExampleTextInput
                  value={exampleText}
                  onChangeText={setExampleText}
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
                  placeholder="A sentence using the word"
                  placeholderTextColor={colors.faint}
                  multiline
                />
                <View style={styles.modalActions}>
                  <Pressable
                    onPress={closeEdit}
                    style={styles.secondary}
                  >
                    <Text style={styles.secondaryText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void saveEdit()}
                    style={styles.primary}
                  >
                    <Text style={styles.primaryText}>Save</Text>
                  </Pressable>
                </View>
              </View>
            </Pressable>
          </KeyboardAwareScrollView>
        </Animated.View>
      ) : null}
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
    width: '100%',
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
  delete: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  deleteText: {
    fontFamily: fonts.bodySemi,
    color: colors.wrong,
    fontSize: 14,
  },
  modalRoot: {
    ...StyleSheet.absoluteFill,
    zIndex: 10,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
  },
  modalScrollRoot: {
    flex: 1,
  },
  modalContent: {
    flexGrow: 1,
  },
  modalCenter: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xl,
  },
  modalCard: {
    gap: spacing.sm,
    backgroundColor: colors.card,
    borderRadius: radius.sheet,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.float,
  },
  modalTitle: {
    fontFamily: fonts.displayBold,
    fontSize: 26,
    letterSpacing: -0.3,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  modalLabel: {
    fontFamily: fonts.bodySemi,
    fontSize: 14,
    color: colors.muted,
    marginTop: spacing.xs,
  },
  hint: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
    color: colors.faint,
  },
  input: {
    backgroundColor: colors.field,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontFamily: fonts.body,
    fontSize: 17,
    color: colors.text,
  },
  exampleInput: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  secondary: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  secondaryText: {
    fontFamily: fonts.bodySemi,
    color: colors.muted,
    fontSize: 16,
  },
  primary: {
    flex: 1,
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    ...shadows.soft,
  },
  primaryText: {
    fontFamily: fonts.bodySemi,
    color: colors.onAccent,
    fontSize: 16,
  },
}));
