import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { fonts, radius, spacing, themedStyles } from '@/src/theme';

type Props = {
  current: 'cards' | 'archive';
};

/** "In Study | Archive" at the top of the Cards tab. */
export function CardsArchiveSwitch({ current }: Props) {
  const styles = useStyles();
  const items = [
    { key: 'cards', label: 'In Study', href: '/cards' },
    { key: 'archive', label: 'Archive', href: '/archive' },
  ] as const;
  return (
    <View style={styles.track} accessibilityRole="tablist">
      {items.map((item) => {
        const active = item.key === current;
        return (
          <Pressable
            key={item.key}
            onPress={() => {
              if (!active) router.navigate(item.href);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[styles.segment, active && styles.segmentActive]}
          >
            <Text style={[styles.label, active && styles.labelActive]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  track: {
    flexDirection: 'row',
    backgroundColor: colors.cardSunk,
    borderRadius: radius.md,
    padding: 4,
    marginBottom: spacing.md,
  },
  segment: {
    flex: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
  segmentActive: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  label: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.muted,
  },
  labelActive: {
    fontFamily: fonts.bodySemi,
    color: colors.text,
  },
}));
