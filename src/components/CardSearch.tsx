import { Platform, StyleSheet, Text, TextInput } from 'react-native';

import { colors, fonts, radius, shadows, spacing } from '@/src/theme';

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
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.tabInactive}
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
  return (
    <Text style={styles.emptySearch}>No cards match “{query.trim()}”.</Text>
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
});
