import { forwardRef, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle } from 'react-native';

import {
  RICH_COLOR_PRESETS,
  applyFormatToSelection,
  type RichFormatKind,
} from '@/src/text/parseRichText';
import { fonts, radius, shadows, spacing, themedStyles } from '@/src/theme';

const HOLD_MS = 900;

type Props = Omit<TextInputProps, 'value' | 'onChangeText' | 'style'> & {
  value: string;
  onChangeText: (next: string) => void;
  style?: StyleProp<TextStyle>;
};

type Selection = { start: number; end: number };

export const ExampleTextInput = forwardRef<TextInput, Props>(
  function ExampleTextInput({ value, onChangeText, style, ...rest }, ref) {
    const styles = useStyles();
    const [selection, setSelection] = useState<Selection>({
      start: 0,
      end: 0,
    });
    const [selectionOverride, setSelectionOverride] =
      useState<Selection | null>(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const selectionRef = useRef(selection);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
      selectionRef.current = selection;
    }, [selection]);

    useEffect(() => {
      return () => {
        if (timerRef.current) clearTimeout(timerRef.current);
      };
    }, []);

    const clearHoldTimer = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const scheduleStyleMenu = (next: Selection) => {
      clearHoldTimer();
      if (next.start === next.end) return;
      timerRef.current = setTimeout(() => {
        const current = selectionRef.current;
        if (current.start !== current.end) {
          setMenuOpen(true);
        }
      }, HOLD_MS);
    };

    const apply = (kind: RichFormatKind) => {
      const { start, end } = selectionRef.current;
      const { next, cursor } = applyFormatToSelection(value, start, end, kind);
      onChangeText(next);
      setSelection({ start: cursor, end: cursor });
      setSelectionOverride({ start: cursor, end: cursor });
      setMenuOpen(false);
      clearHoldTimer();
    };

    return (
      <>
        <TextInput
          ref={ref}
          {...rest}
          value={value}
          onChangeText={(text) => {
            clearHoldTimer();
            onChangeText(text);
          }}
          style={style}
          selection={selectionOverride ?? undefined}
          onSelectionChange={(event) => {
            const next = event.nativeEvent.selection;
            setSelection(next);
            selectionRef.current = next;
            if (selectionOverride) setSelectionOverride(null);
            scheduleStyleMenu(next);
            rest.onSelectionChange?.(event);
          }}
        />

        <Modal
          visible={menuOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setMenuOpen(false)}
        >
          <Pressable
            style={styles.backdrop}
            onPress={() => setMenuOpen(false)}
          >
            <Pressable
              style={styles.sheet}
              onPress={(e) => e.stopPropagation()}
            >
              <Text style={styles.title}>Text style</Text>
              <Text style={styles.subtitle}>
                Applied to the selected text
              </Text>
              <View style={styles.grid}>
                <MenuButton label="Bold" onPress={() => apply('bold')} />
                <MenuButton label="Italic" onPress={() => apply('italic')} />
                <MenuButton label="LTR line" onPress={() => apply('ltr')} />
                <MenuButton label="RTL line" onPress={() => apply('rtl')} />
              </View>
              <Text style={styles.section}>Color</Text>
              <View style={styles.grid}>
                {RICH_COLOR_PRESETS.map((preset) => (
                  <MenuButton
                    key={preset.key}
                    label={preset.label}
                    color={preset.value}
                    onPress={() => apply(`color:${preset.key}`)}
                  />
                ))}
              </View>
              <Pressable
                onPress={() => setMenuOpen(false)}
                style={styles.cancel}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </Modal>
      </>
    );
  }
);

function MenuButton({
  label,
  onPress,
  color,
}: {
  label: string;
  onPress: () => void;
  color?: string;
}) {
  const styles = useStyles();
  return (
    <Pressable onPress={onPress} style={styles.option}>
      {color ? (
        <View style={[styles.swatch, { backgroundColor: color }]} />
      ) : null}
      <Text style={styles.optionText}>{label}</Text>
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
    padding: spacing.md,
  },
  sheet: {
    backgroundColor: colors.card,
    borderRadius: radius.sheet,
    padding: spacing.lg,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.float,
  },
  title: {
    fontFamily: fonts.displayBold,
    fontSize: 22,
    color: colors.text,
  },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
    marginBottom: spacing.xs,
  },
  section: {
    fontFamily: fonts.bodySemi,
    fontSize: 13,
    color: colors.muted,
    marginTop: spacing.xs,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.md,
    backgroundColor: colors.cardSunk,
    borderWidth: 1,
    borderColor: colors.border,
  },
  optionText: {
    fontFamily: fonts.bodySemi,
    fontSize: 15,
    color: colors.textSoft,
  },
  swatch: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  cancel: {
    alignItems: 'center',
    paddingVertical: spacing.md,
    marginTop: spacing.xs,
  },
  cancelText: {
    fontFamily: fonts.bodySemi,
    fontSize: 16,
    color: colors.muted,
  },
}));
