import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { deckLabel } from '@/src/db/decks';
import type { Deck, NewDeck } from '@/src/db/types';
import { directionalTextStyle } from '@/src/i18n/rtl';
import { fonts, radius, shadows, spacing, themedStyles } from '@/src/theme';

type Props = {
  deck: Deck;
  active: boolean;
  onSelect: () => void;
  onDelete: () => void;
  /**
   * Saves new names. Resolve with an error message to keep the editor open
   * (for example when another pair already has these names), or null.
   */
  onRename: (input: NewDeck) => Promise<string | null>;
};

/** One language pair in Settings: switch to it, rename it or delete it. */
export function PairRow({ deck, active, onSelect, onDelete, onRename }: Props) {
  const styles = useStyles();
  const [editing, setEditing] = useState(false);
  const [source, setSource] = useState(deck.sourceLanguage);
  const [destination, setDestination] = useState(deck.destinationLanguage);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const startEdit = () => {
    setSource(deck.sourceLanguage);
    setDestination(deck.destinationLanguage);
    setError(null);
    setEditing(true);
  };

  const save = async () => {
    if (!source.trim() || !destination.trim()) {
      setError('Enter both languages.');
      return;
    }
    setSaving(true);
    try {
      const problem = await onRename({ sourceLanguage: source, destinationLanguage: destination });
      if (problem) setError(problem);
      else setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  if (editing) {
    return (
      <View style={[styles.row, styles.rowEditing]}>
        <Text style={styles.editLabel}>Source language</Text>
        <TextInput
          value={source}
          onChangeText={setSource}
          style={[styles.input, directionalTextStyle(source)]}
          autoCapitalize="words"
          autoFocus
          accessibilityLabel="Source language"
        />
        <Text style={styles.editLabel}>Destination language</Text>
        <TextInput
          value={destination}
          onChangeText={setDestination}
          style={[styles.input, directionalTextStyle(destination)]}
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={() => void save()}
          accessibilityLabel="Destination language"
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={styles.editActions}>
          <Pressable onPress={() => setEditing(false)} style={styles.secondary}>
            <Text style={styles.secondaryText}>Cancel</Text>
          </Pressable>
          <Pressable
            onPress={() => void save()}
            disabled={saving}
            style={[styles.primary, saving && styles.disabled]}
          >
            <Text style={styles.primaryText}>{saving ? 'Saving…' : 'Save'}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.row, active && styles.rowActive]}>
      <Pressable style={styles.main} onPress={onSelect}>
        <Text style={styles.label}>{deckLabel(deck)}</Text>
        <Text style={styles.meta}>{active ? 'Active' : 'Tap to switch'}</Text>
      </Pressable>
      <Pressable onPress={startEdit} style={styles.action} accessibilityLabel={`Rename ${deckLabel(deck)}`}>
        <Text style={styles.renameText}>Rename</Text>
      </Pressable>
      <Pressable onPress={onDelete} style={styles.action} accessibilityLabel={`Delete ${deckLabel(deck)}`}>
        <Text style={styles.deleteText}>Delete</Text>
      </Pressable>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  row: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.soft,
  },
  rowActive: {
    borderColor: colors.accent,
    backgroundColor: colors.field,
  },
  rowEditing: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: spacing.xs,
    borderColor: colors.accent,
  },
  main: {
    flex: 1,
    gap: 2,
  },
  label: {
    fontFamily: fonts.bodySemi,
    fontSize: 17,
    color: colors.text,
  },
  meta: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.faint,
  },
  action: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  renameText: {
    fontFamily: fonts.bodySemi,
    color: colors.muted,
    fontSize: 14,
  },
  deleteText: {
    fontFamily: fonts.bodySemi,
    color: colors.wrong,
    fontSize: 14,
  },
  editLabel: {
    fontFamily: fonts.bodySemi,
    fontSize: 13,
    color: colors.muted,
    marginTop: spacing.xs,
  },
  input: {
    backgroundColor: colors.field,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.text,
  },
  error: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.wrong,
  },
  editActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  secondary: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
  secondaryText: {
    fontFamily: fonts.bodySemi,
    fontSize: 15,
    color: colors.muted,
  },
  primary: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
  },
  primaryText: {
    fontFamily: fonts.bodySemi,
    fontSize: 15,
    color: colors.onAccent,
  },
  disabled: {
    opacity: 0.6,
  },
}));
