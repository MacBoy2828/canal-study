import { ReactNode, useMemo } from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

type Props = {
  children: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityRole?: 'button' | 'link';
  accessibilityLabel?: string;
  /** Extra touch area around a small button. */
  hitSlop?: number;
};

export function PressableScale({
  children,
  onPress,
  disabled,
  style,
  accessibilityRole = 'button',
  accessibilityLabel,
  hitSlop,
}: Props) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  const contentLayout = useMemo(() => layoutOf(style), [style]);

  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      hitSlop={hitSlop}
      onPress={onPress}
      onPressIn={() => {
        scale.value = withSpring(0.96, { damping: 18, stiffness: 320 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, { damping: 14, stiffness: 220 });
      }}
      style={style}
    >
      <Animated.View testID="pressable-scale-content" style={[styles.fill, contentLayout, animatedStyle]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}

/**
 * How the children are laid out. The children sit in an inner view (the
 * one that scales on press), so a row layout given in `style` must apply
 * to that view too; otherwise the children stack in a column and a
 * `flex: 1` child measures to zero height (its text disappears).
 */
const LAYOUT_KEYS = [
  'flexDirection',
  'flexWrap',
  'alignItems',
  'justifyContent',
  'alignContent',
  'gap',
  'rowGap',
  'columnGap',
] as const;

export function layoutOf(style: StyleProp<ViewStyle>): ViewStyle {
  const flat = StyleSheet.flatten(style) ?? {};
  const layout: Record<string, unknown> = {};
  for (const key of LAYOUT_KEYS) {
    if (flat[key] !== undefined) layout[key] = flat[key];
  }
  return layout as ViewStyle;
}

const styles = StyleSheet.create({
  fill: {
    // Fill the pressable (both directions), without percentage sizing,
    // which can under-measure height inside horizontal ScrollViews (e.g.
    // deck chips). Content is centered unless `style` says otherwise.
    flexGrow: 1,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
