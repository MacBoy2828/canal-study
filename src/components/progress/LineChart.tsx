import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { themedStyles, useTheme } from '@/src/theme';

import { useChartStyles } from './BarChart';

type Props = {
  /** 0–1 per point; null leaves a gap. */
  values: (number | null)[];
  height?: number;
  startLabel: string;
  endLabel: string;
  accessibilityLabel: string;
};

/** A 0–100% line with guides at 50% and 100%. */
export function LineChart({ values, height = 110, startLabel, endLabel, accessibilityLabel }: Props) {
  const styles = useStyles();
  const chartStyles = useChartStyles();
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const pad = 4;
  const x = (i: number) => (values.length <= 1 ? width / 2 : (i / (values.length - 1)) * (width - pad * 2) + pad);
  const y = (v: number) => pad + (1 - v) * (height - pad * 2);

  let path = '';
  let penDown = false;
  values.forEach((value, index) => {
    if (value === null) {
      penDown = false;
      return;
    }
    path += `${penDown ? 'L' : 'M'}${x(index).toFixed(1)},${y(value).toFixed(1)} `;
    penDown = true;
  });
  const lastIndex = values.reduce<number>((found, v, i) => (v !== null ? i : found), -1);

  return (
    <View accessible accessibilityLabel={accessibilityLabel}>
      <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Svg width={width} height={height}>
            {[1, 0.5, 0].map((g) => (
              <Line
                key={g}
                x1={0}
                x2={width}
                y1={y(g)}
                y2={y(g)}
                stroke={g === 0 ? colors.line : colors.border}
                strokeWidth={1}
                strokeDasharray={g === 0.5 ? '4 4' : undefined}
              />
            ))}
            {path ? (
              <Path
                d={path}
                stroke={colors.correct}
                strokeWidth={2.5}
                fill="none"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ) : null}
            {lastIndex >= 0 ? (
              <Circle cx={x(lastIndex)} cy={y(values[lastIndex] ?? 0)} r={4} fill={colors.correct} />
            ) : null}
          </Svg>
        ) : null}
        <Text style={[chartStyles.axis, styles.guide, { top: y(1) - 8 }]}>100%</Text>
        <Text style={[chartStyles.axis, styles.guide, { top: y(0.5) - 8 }]}>50%</Text>
      </View>
      <View style={styles.bottomRow}>
        <Text style={chartStyles.axis}>{startLabel}</Text>
        <Text style={chartStyles.axis}>{endLabel}</Text>
      </View>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  guide: {
    position: 'absolute',
    right: 0,
    fontSize: 11,
    backgroundColor: colors.card,
    paddingHorizontal: 2,
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
}));
