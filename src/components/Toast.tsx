import { useCallback, useEffect, useMemo, useState } from 'react';
import { Text } from 'react-native';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import Animated, { FadeInDown, FadeOutUp } from 'react-native-reanimated';

import { fonts, motion, radius, shadows, spacing, themedStyles } from '@/src/theme';

export type ToastTone = 'info' | 'error';

type Props = {
  message: string;
  visible: boolean;
  onHide: () => void;
  durationMs?: number;
  /** Errors are red and stay up a little longer. */
  tone?: ToastTone;
};

export function Toast({
  message,
  visible,
  onHide,
  durationMs,
  tone = 'info',
}: Props) {
  const styles = useStyles();
  const duration = durationMs ?? (tone === 'error' ? 3500 : 1800);
  useEffect(() => {
    if (!visible || !message) return;
    const timer = setTimeout(onHide, duration);
    return () => clearTimeout(timer);
  }, [visible, message, duration, onHide]);

  if (!visible || !message) return null;

  return (
    // Moves up with the keyboard: on edge-to-edge Android the screen no
    // longer shrinks, so a bottom toast would otherwise sit behind it.
    <KeyboardStickyView style={styles.anchor} pointerEvents="box-none">
      <Animated.View
        entering={FadeInDown.duration(motion.snappy)}
        exiting={FadeOutUp.duration(motion.snappy)}
        style={[styles.toast, tone === 'error' && styles.toastError]}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
      >
        <Text style={styles.text}>{message}</Text>
      </Animated.View>
    </KeyboardStickyView>
  );
}

const useStyles = themedStyles((colors) => ({
  anchor: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.xl,
    // Above the Cards edit overlay (zIndex 10).
    zIndex: 20,
    elevation: 20,
  },
  toast: {
    backgroundColor: colors.text,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    ...shadows.lift,
  },
  toastError: {
    backgroundColor: colors.wrong,
  },
  text: {
    fontFamily: fonts.bodySemi,
    fontSize: 15,
    color: colors.onAccent,
    textAlign: 'center',
  },
}));

/**
 * Toast state for a screen: `show` for confirmations, `showError` when
 * something failed. Render `<Toast {...toast.props} />` once per screen.
 */
export function useToast() {
  const [state, setState] = useState<{ message: string; tone: ToastTone } | null>(null);
  const hide = useCallback(() => setState(null), []);
  const show = useCallback((message: string) => setState({ message, tone: 'info' }), []);
  const showError = useCallback((message: string, error?: unknown) => {
    if (error !== undefined && __DEV__) {
      console.warn(message, error);
    }
    setState({ message, tone: 'error' });
  }, []);
  const props = useMemo(
    () => ({
      message: state?.message ?? '',
      visible: !!state,
      tone: state?.tone ?? ('info' as ToastTone),
      onHide: hide,
    }),
    [state, hide]
  );
  return { show, showError, props };
}
