import { Text, View, type StyleProp, type TextStyle } from 'react-native';

import { isRtlLanguage } from '@/src/i18n/rtl';
import { parseRichLines, parseRichText } from '@/src/text/parseRichText';
import { fonts } from '@/src/theme';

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

function alignFor(
  direction: 'ltr' | 'rtl',
  align: 'start' | 'center'
): TextStyle {
  if (align === 'center') {
    return {
      writingDirection: direction,
      textAlign: 'center',
    };
  }
  return {
    writingDirection: direction,
    textAlign: direction === 'rtl' ? 'right' : 'left',
  };
}

function renderSpans(
  spans: ReturnType<typeof parseRichText>,
  lineDir: 'ltr' | 'rtl'
) {
  return spans.map((span, index) => {
    const spanDir = span.dir ?? lineDir;
    return (
      <Text
        key={`${index}-${span.text.slice(0, 8)}`}
        style={[
          span.bold ? { fontFamily: fonts.cardSemi } : null,
          span.italic ? { fontStyle: 'italic' } : null,
          span.color ? { color: span.color } : null,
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
        style={[style, alignFor(direction, align)]}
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
      <Text style={[style, alignFor(line.direction, align)]}>
        {line.direction === 'rtl' ? RLM : null}
        {renderSpans(line.spans, line.direction)}
      </Text>
    );
  }

  return (
    <View style={{ width: '100%', gap: 2 }}>
      {lines.map((line, index) => (
        <Text
          key={`line-${index}`}
          style={[style, alignFor(line.direction, align)]}
        >
          {line.direction === 'rtl' ? RLM : null}
          {renderSpans(line.spans, line.direction)}
        </Text>
      ))}
    </View>
  );
}
