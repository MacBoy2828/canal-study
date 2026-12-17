import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandHeader } from '@/src/components/BrandHeader';
import { DeckSwitcher } from '@/src/components/DeckSwitcher';
import { DirectionalText } from '@/src/components/DirectionalText';
import { EmptyState } from '@/src/components/EmptyState';
import { ExampleTextInput } from '@/src/components/ExampleTextInput';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { deckLabel } from '@/src/db/decks';
import type { Flashcard } from '@/src/db/types';
import { useActiveCards } from '@/src/hooks/useCards';
import { useDecks } from '@/src/hooks/useDecks';
import { directionalTextStyle, isRtlLanguage } from '@/src/i18n/rtl';
import { stripRichMarkup } from '@/src/text/parseRichText';
import { colors, fonts, motion, radius, shadows, spacing } from '@/src/theme';

function matchesQuery(card: Flashcard, query: string): boolean {
  const q = query.trim().toLocaleLowerCase();
  if (!q) return true;
  const examplePlain = stripRichMarkup(card.exampleText).toLocaleLowerCase();
  return (
    card.sourceText.toLocaleLowerCase().includes(q) ||
    card.destinationText.toLocaleLowerCase().includes(q) ||
    card.exampleText.toLocaleLowerCase().includes(q) ||
    examplePlain.includes(q)
  );
}

/** Space kept between the focused field and the top of the keyboard. */
const KEYBOARD_GAP = 24;

export default function CardsScreen() {
  const insets = useSafeAreaInsets();
  const { decks, activeDeck, select, displayLimit } = useDecks();
  const { cards, loading, update, remove } = useActiveCards();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Flashcard | null>(null);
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
    () => cards.filter((card) => matchesQuery(card, query)),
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
    await update(editing.id, { sourceText, destinationText, exampleText });
    setEditing(null);
  };

  const confirmDelete = (card: Flashcard) => {
    Alert.alert('Delete card?', `"${card.sourceText}" will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => void remove(card.id),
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
      <DeckSwitcher
        decks={decks}
        activeDeckId={activeDeck.id}
        onSelect={(id) => void select(id)}
      />
      {loading ? (
        <ActivityIndicator color={colors.orange} style={{ marginTop: 40 }} />
      ) : cards.length === 0 ? (
        <EmptyState
          image={require('../../assets/images/empty-pool.png')}
          title="No active cards"
          message={`Add ${activeDeck.sourceLanguage} ↔ ${activeDeck.destinationLanguage} cards from the Add tab.`}
        />
      ) : (
        <>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search cards…"
            placeholderTextColor={colors.tabInactive}
            style={styles.search}
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
            returnKeyType="search"
          />
          {filtered.length === 0 ? (
            <Text style={styles.emptySearch}>
              No cards match “{query.trim()}”.
            </Text>
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(item) => item.id}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.list}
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
                      Shown {item.timesShown} / {displayLimit} · Correct{' '}
                      {item.timesCorrect}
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
                  placeholderTextColor={colors.tabInactive}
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
                  placeholderTextColor={colors.tabInactive}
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
                  placeholderTextColor={colors.tabInactive}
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
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  search: {
    backgroundColor: colors.paper,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.paperEdge,
    paddingHorizontal: spacing.md,
    paddingVertical: Platform.OS === 'ios' ? 12 : 10,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
    marginBottom: spacing.sm,
    ...shadows.soft,
  },
  emptySearch: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.slate,
    textAlign: 'center',
    marginTop: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  list: {
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
  },
  row: {
    width: '100%',
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.paperEdge,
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
    color: colors.ink,
  },
  destination: {
    fontFamily: fonts.cardMedium,
    fontSize: 16,
    lineHeight: 22,
    color: colors.slate,
  },
  example: {
    fontFamily: fonts.card,
    fontSize: 14,
    lineHeight: 20,
    fontStyle: 'italic',
    color: colors.slate,
    marginTop: 2,
  },
  meta: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.tabInactive,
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
    backgroundColor: colors.paper,
    borderRadius: radius.sheet,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.paperEdge,
    ...shadows.float,
  },
  modalTitle: {
    fontFamily: fonts.displayBold,
    fontSize: 26,
    letterSpacing: -0.3,
    color: colors.ink,
    marginBottom: spacing.xs,
  },
  modalLabel: {
    fontFamily: fonts.bodySemi,
    fontSize: 14,
    color: colors.slate,
    marginTop: spacing.xs,
  },
  hint: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
    color: colors.tabInactive,
  },
  input: {
    backgroundColor: colors.white,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.paperEdge,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontFamily: fonts.body,
    fontSize: 17,
    color: colors.ink,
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
    color: colors.slate,
    fontSize: 16,
  },
  primary: {
    flex: 1,
    backgroundColor: colors.orange,
    borderRadius: radius.md,
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    ...shadows.soft,
  },
  primaryText: {
    fontFamily: fonts.bodySemi,
    color: colors.white,
    fontSize: 16,
  },
});
