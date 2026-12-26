import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';

import { fonts, themedStyles, useTheme } from '@/src/theme';

type Props = {
  values: number[];
  height?: number;
  /** Under the first and last bar, e.g. "30 days ago" / "Today". */
  startLabel: string;
  endLabel: string;
  accessibilityLabel: string;
};

/** Simple bars, the last one (today) highlighted. */
export function BarChart({ values, height = 120, startLabel, endLabel, accessibilityLabel }: Props) {
  const styles = useStyles();
  const chartStyles = useChartStyles();
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const max = Math.max(1, ...values);
  const gap = values.length > 20 ? 2 : 4;
  const barWidth = width > 0 ? (width - gap * (values.length - 1)) / values.length : 0;

  return (
    <View accessible accessibilityLabel={accessibilityLabel}>
      <View style={styles.topRow}>
        <Text style={chartStyles.axis}>{max}</Text>
      </View>
      <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Svg width={width} height={height}>
            <Line x1={0} x2={width} y1={0.5} y2={0.5} stroke={colors.border} strokeWidth={1} />
            <Line
              x1={0}
              x2={width}
              y1={height - 0.5}
              y2={height - 0.5}
              stroke={colors.line}
              strokeWidth={1}
            />
            {values.map((value, index) => {
              const h = value > 0 ? Math.max(3, (value / max) * (height - 4)) : 0;
              const isLast = index === values.length - 1;
              return (
                <Rect
                  key={index}
                  x={index * (barWidth + gap)}
                  y={height - h}
                  width={Math.max(1, barWidth)}
                  height={h}
                  rx={Math.min(3, barWidth / 2)}
                  fill={isLast ? colors.accent : colors.accentSoft}
                />
              );
            })}
          </Svg>
        ) : null}
      </View>
      <View style={styles.bottomRow}>
        <Text style={chartStyles.axis}>{startLabel}</Text>
        <Text style={chartStyles.axis}>{endLabel}</Text>
      </View>
    </View>
  );
}

export const useChartStyles = themedStyles((colors) => ({
  axis: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
}));

const useStyles = themedStyles(() => ({
  topRow: {
    marginBottom: 4,
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
}));
