import { Ionicons } from '@expo/vector-icons';
import type { Tabs } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { fonts, radius, shadows, spacing, themedStyles, useTheme } from '@/src/theme';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];
type IconName = ComponentProps<typeof Ionicons>['name'];

export const TAB_ICONS: Record<string, { on: IconName; off: IconName; label: string }> = {
  index: { on: 'albums', off: 'albums-outline', label: 'Study' },
  progress: { on: 'stats-chart', off: 'stats-chart-outline', label: 'Progress' },
  add: { on: 'add-circle', off: 'add-circle-outline', label: 'Add' },
  cards: { on: 'list', off: 'list-outline', label: 'Cards' },
  settings: { on: 'settings', off: 'settings-outline', label: 'Settings' },
};

/** Height of the bar itself: 44dp items + 2 × 6dp padding + border. */
export const TAB_BAR_HEIGHT = 58;
/** Space between the bar and the system navigation bar / gesture area. */
export const TAB_BAR_GAP = 12;

/**
 * Bottom padding a tab's scrolling content needs so its last item can
 * scroll fully above the floating bar (bar + gap + safe area + a margin).
 */
export function useTabBarSpace(): number {
  const insets = useSafeAreaInsets();
  return insets.bottom + TAB_BAR_GAP + TAB_BAR_HEIGHT + 16;
}

/** Archive lives inside Cards: while it is open, Cards is the active tab. */
const TAB_FOR_ROUTE: Record<string, string> = { archive: 'cards' };

/**
 * A rounded bar floating above the system navigation bar (its real safe
 * area inset plus a gap), drawn over the screens so content scrolls
 * behind it and fades out under it. Only the active tab shows its label.
 * Hidden while the keyboard is open (edge-to-edge Android no longer
 * resizes the window) and when a screen sets tabBarStyle display: none.
 */
export function FloatingTabBar({ state, navigation, descriptors, insets }: TabBarProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [keyboard, setKeyboard] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const currentRoute = state.routes[state.index];
  const barStyle = StyleSheet.flatten(
    descriptors[currentRoute?.key ?? '']?.options.tabBarStyle as StyleProp<ViewStyle>
  );
  const hidden = barStyle?.display === 'none';
  if (keyboard || hidden) return null;

  const currentName = currentRoute?.name ?? '';
  const barBottom = insets.bottom + TAB_BAR_GAP;
  const activeTab = TAB_FOR_ROUTE[currentName] ?? currentName;

  return (
    <View style={styles.wrap} pointerEvents="box-none">
      {/* Soft fade so content scrolling behind the bar does not end in a hard line. */}
      <LinearGradient
        pointerEvents="none"
        colors={[colors.bgFade, colors.bg]}
        locations={[0, 0.55]}
        style={[styles.fade, { height: barBottom + TAB_BAR_HEIGHT + 28 }]}
      />
      <View style={[styles.bar, { marginBottom: barBottom }]}>
        {state.routes
          .filter((route) => TAB_ICONS[route.name])
          .map((route) => {
            const tab = TAB_ICONS[route.name];
            const focused = route.name === activeTab;
            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!event.defaultPrevented && (!focused || currentName !== route.name)) {
                navigation.navigate(route.name, route.params);
              }
            };
            return (
              <Pressable
                key={route.key}
                onPress={onPress}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={tab.label}
                style={styles.slot}
                hitSlop={4}
              >
                <Animated.View
                  layout={LinearTransition.duration(180)}
                  style={[styles.item, focused && styles.itemActive]}
                >
                  <Ionicons
                    name={focused ? tab.on : tab.off}
                    size={22}
                    color={focused ? colors.accentText : colors.faint}
                  />
                  {focused ? (
                    <Animated.View entering={FadeIn.duration(160)}>
                      <Text style={styles.label} numberOfLines={1}>
                        {tab.label}
                      </Text>
                    </Animated.View>
                  ) : null}
                </Animated.View>
              </Pressable>
            );
          })}
      </View>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.md,
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  bar: {
    height: TAB_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 6,
    paddingVertical: 6,
    ...shadows.lift,
  },
  slot: {
    flexGrow: 1,
    alignItems: 'center',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radius.md,
  },
  itemActive: {
    backgroundColor: colors.accentGlow,
    paddingHorizontal: 14,
  },
  label: {
    fontFamily: fonts.bodySemi,
    fontSize: 13,
    color: colors.accentText,
  },
}));
