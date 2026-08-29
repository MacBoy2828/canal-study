import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  RICH_COLOR_PRESETS,
  wrapRichMarkup,
} from '@/src/text/parseRichText';
import { colors, fonts, radius, spacing } from '@/src/theme';

type Props = {
  value: string;
  onChange: (next: string) => void;
};

function appendWrapped(
  value: string,
  kind: 'bold' | 'italic' | `color:${string}`
): string {
  const insert = wrapRichMarkup('text', kind);
  if (!value.trim()) return insert;
  const needsSpace = !/\s$/.test(value);
  return `${value}${needsSpace ? ' ' : ''}${insert}`;
}

export function RichTextToolbar({ value, onChange }: Props) {
  return (
    <View style={styles.wrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        <Pressable
          onPress={() => onChange(appendWrapped(value, 'bold'))}
          style={styles.chip}
          accessibilityLabel="Insert bold"
        >
          <Text style={[styles.chipText, styles.bold]}>B</Text>
        </Pressable>
        <Pressable
          onPress={() => onChange(appendWrapped(value, 'italic'))}
          style={styles.chip}
          accessibilityLabel="Insert italic"
        >
          <Text style={[styles.chipText, styles.italic]}>I</Text>
        </Pressable>
        {RICH_COLOR_PRESETS.map((preset) => (
          <Pressable
            key={preset.key}
            onPress={() =>
              onChange(appendWrapped(value, `color:${preset.key}`))
            }
            style={styles.chip}
            accessibilityLabel={`Insert ${preset.label} text`}
          >
            <View
              style={[styles.swatch, { backgroundColor: preset.value }]}
            />
            <Text style={styles.chipText}>{preset.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Text style={styles.hint}>
        Tip: **bold**, *italic*, {'{orange}'}color{'{/}'}. Replace “text” with
        your words.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.xs,
  },
  row: {
    gap: spacing.xs,
    alignItems: 'center',
    paddingVertical: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.sm,
    backgroundColor: colors.paperWarm,
    borderWidth: 1,
    borderColor: colors.paperEdge,
  },
  chipText: {
    fontFamily: fonts.bodySemi,
    fontSize: 13,
    color: colors.inkSoft,
  },
  bold: {
    fontFamily: fonts.bodySemi,
    fontWeight: '700',
  },
  italic: {
    fontStyle: 'italic',
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  hint: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
    color: colors.tabInactive,
  },
});
