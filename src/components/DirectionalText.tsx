import { Text, type StyleProp, type TextStyle } from 'react-native';

import { isRtlContent, directionalTextStyle } from '@/src/i18n/rtl';
import { parseRichText } from '@/src/text/parseRichText';
import { fonts } from '@/src/theme';

/** Right-to-left mark — keeps Persian/Arabic paragraph direction when mixed with Latin. */
const RLM = '\u200F';

type Props = {
  children: string;
  style?: StyleProp<TextStyle>;
  language?: string | null;
  /** Study cards stay centered; lists align to the reading edge. */
  align?: 'start' | 'center';
  /** Parse **bold**, *italic*, and {color}…{/} markers. */
  rich?: boolean;
  numberOfLines?: number;
};

function displayText(text: string, language?: string | null): string {
  if (!text) return text;
  if (!isRtlContent(text, language)) return text;
  return text.startsWith(RLM) ? text : `${RLM}${text}`;
}

export function DirectionalText({
  children,
  style,
  language,
  align = 'start',
  rich = false,
  numberOfLines,
}: Props) {
  const direction = directionalTextStyle(children, language, align);
  const spans = rich ? parseRichText(children) : null;

  if (!spans) {
    return (
      <Text style={[style, direction]} numberOfLines={numberOfLines}>
        {displayText(children, language)}
      </Text>
    );
  }

  const rtl = isRtlContent(children, language);

  return (
    <Text style={[style, direction]} numberOfLines={numberOfLines}>
      {rtl ? RLM : null}
      {spans.map((span, index) => (
        <Text
          key={`${index}-${span.text.slice(0, 8)}`}
          style={[
            span.bold ? { fontFamily: fonts.cardSemi } : null,
            span.italic ? { fontStyle: 'italic' } : null,
            span.color ? { color: span.color } : null,
          ]}
        >
          {span.text}
        </Text>
      ))}
    </Text>
  );
}
