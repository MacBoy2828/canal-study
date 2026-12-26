import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';

import { isRtlLanguage } from '@/src/i18n/rtl';
import { parseRichLines, parseRichText, resolveRichColor } from '@/src/text/parseRichText';
import { fonts, rtlFontFor, useTheme, type Palette } from '@/src/theme';

const RLM = '\u200F';
const LRM = '\u200E';

type Props = {
  children: string;
  style?: StyleProp<TextStyle>;
  language?: string | null;
  align?: 'start' | 'center';
  rich?: boolean;
  numberOfLines?: number;
};

/**
 * Direction, alignment and, for right-to-left lines, the Persian font
 * (Vazirmatn) in the same weight as the style's font.
 */
function alignFor(
  direction: 'ltr' | 'rtl',
  align: 'start' | 'center',
  style?: StyleProp<TextStyle>
): TextStyle {
  const font: TextStyle =
    direction === 'rtl'
      ? { fontFamily: rtlFontFor(StyleSheet.flatten(style)?.fontFamily) }
      : {};
  return {
    ...font,
    writingDirection: direction,
    textAlign: align === 'center' ? 'center' : direction === 'rtl' ? 'right' : 'left',
  };
}

function renderSpans(
  spans: ReturnType<typeof parseRichText>,
  lineDir: 'ltr' | 'rtl',
  palette: Palette
) {
  return spans.map((span, index) => {
    return (
      <Text
        key={`${index}-${span.text.slice(0, 8)}`}
        style={[
          span.bold ? { fontFamily: lineDir === 'rtl' ? fonts.rtlSemi : fonts.cardSemi } : null,
          span.italic ? { fontStyle: 'italic' } : null,
          span.color ? { color: resolveRichColor(span.color, palette) } : null,
          span.dir
            ? {
                writingDirection: span.dir,
              }
            : null,
        ]}
      >
        {span.dir && span.dir !== lineDir
          ? span.dir === 'rtl'
            ? RLM
            : LRM
          : null}
        {span.text}
      </Text>
    );
  });
}

export function DirectionalText({
  children,
  style,
  language,
  align = 'start',
  rich = false,
  numberOfLines,
}: Props) {
  const { colors } = useTheme();
  if (!rich) {
    const languageRtl = isRtlLanguage(language);
    const hasRtl =
      languageRtl ||
      /[\u0590-\u05FF\u0600-\u06FF\u0700-\u074F\u0750-\u077F\u08A0-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/.test(
        children
      );
    const direction = hasRtl ? 'rtl' : 'ltr';
    return (
      <Text
        style={[style, alignFor(direction, align, style)]}
        numberOfLines={numberOfLines}
      >
        {direction === 'rtl' ? RLM : null}
        {children}
      </Text>
    );
  }

  const languageRtl = isRtlLanguage(language);
  let lines = parseRichLines(children, languageRtl);
  if (numberOfLines != null && numberOfLines > 0) {
    lines = lines.slice(0, numberOfLines);
  }

  if (lines.length <= 1) {
    const line = lines[0] ?? { direction: 'ltr' as const, spans: [] };
    return (
      <Text style={[style, alignFor(line.direction, align, style)]}>
        {line.direction === 'rtl' ? RLM : null}
        {renderSpans(line.spans, line.direction, colors)}
      </Text>
    );
  }

  return (
    <View style={{ width: '100%', gap: 2 }}>
      {lines.map((line, index) => (
        <Text
          key={`line-${index}`}
          style={[style, alignFor(line.direction, align, style)]}
        >
          {line.direction === 'rtl' ? RLM : null}
          {renderSpans(line.spans, line.direction, colors)}
        </Text>
      ))}
    </View>
  );
}
