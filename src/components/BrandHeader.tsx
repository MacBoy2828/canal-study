import { Text, View } from 'react-native';

import { fonts, shadows, spacing, themedStyles } from '@/src/theme';

type Props = {
  subtitle?: string;
};

export function BrandHeader({ subtitle }: Props) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      {/* The Canal mark: a card with the warm crescent. */}
      <View style={styles.markWrap} accessibilityElementsHidden importantForAccessibility="no">
        <View style={styles.crescent} />
        <View style={styles.crescentCut} />
      </View>
      <View style={styles.textCol}>
        <Text style={styles.brand}>Canal</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  markWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.soft,
  },
  crescent: {
    position: 'absolute',
    left: 11,
    top: 10,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.warm,
  },
  crescentCut: {
    position: 'absolute',
    left: 17,
    top: 8,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.card,
  },
  textCol: {
    flex: 1,
    gap: 2,
  },
  brand: {
    fontFamily: fonts.displayBold,
    fontSize: 26,
    letterSpacing: -0.6,
    color: colors.text,
  },
  subtitle: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.muted,
  },
}));
