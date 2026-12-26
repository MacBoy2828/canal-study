import { Platform, Text, TextInput } from 'react-native';

import { fonts, radius, shadows, spacing, themedStyles, useTheme } from '@/src/theme';

type SearchBoxProps = {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
};

/** Search field shared by the Cards and Archive tabs. */
export function CardSearchBox({
  value,
  onChangeText,
  placeholder = 'Search cards…',
}: SearchBoxProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.faint}
      style={styles.search}
      autoCapitalize="none"
      autoCorrect={false}
      clearButtonMode="while-editing"
      returnKeyType="search"
    />
  );
}

/** Shown when a search matches no cards. */
export function NoSearchMatches({ query }: { query: string }) {
  const styles = useStyles();
  return (
    <Text style={styles.emptySearch}>No cards match “{query.trim()}”.</Text>
  );
}

const useStyles = themedStyles((colors) => ({
  search: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: Platform.OS === 'ios' ? 12 : 10,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.text,
    marginBottom: spacing.sm,
    ...shadows.soft,
  },
  emptySearch: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing.lg,
    paddingHorizontal: spacing.md,
  },
}));
