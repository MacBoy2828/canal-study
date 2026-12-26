import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import type { DayKey } from '@/src/study/days';
import { heatmapWeeks, monthLabels, type DayTotals } from '@/src/study/progress';
import { themedStyles, useTheme, type Palette } from '@/src/theme';

import { useChartStyles } from './BarChart';

const CELL = 13;
const GAP = 3;
const LABEL_WIDTH = 18;
const MAX_WEEKS = 53;

/** Activity levels, from no answers to a lot; missed days a freeze covered are `freeze`. */
function heatColors(colors: Palette): readonly string[] {
  return [...colors.heat, colors.accent];
}

type Props = {
  rows: DayTotals[];
  today: DayKey;
  frozenDays?: readonly DayKey[];
  accessibilityLabel: string;
};

/** Study days as a calendar: one column per week, Monday at the top. */
export function StudyCalendar({ rows, today, frozenDays = [], accessibilityLabel }: Props) {
  const styles = useStyles();
  const chartStyles = useChartStyles();
  const { colors } = useTheme();
  const HEAT_COLORS = heatColors(colors);
  const FREEZE_COLOR = colors.freeze;
  const [width, setWidth] = useState(0);
  const frozen = useMemo(() => new Set(frozenDays), [frozenDays]);
  const weeks = Math.max(
    1,
    Math.min(MAX_WEEKS, Math.floor((width - LABEL_WIDTH + GAP) / (CELL + GAP)))
  );
  const cells = useMemo(() => heatmapWeeks(rows, today, weeks), [rows, today, weeks]);
  const months = useMemo(() => monthLabels(cells), [cells]);
  const gridHeight = 7 * CELL + 6 * GAP;

  return (
    <View
      accessible
      accessibilityLabel={accessibilityLabel}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {width > 0 ? (
        <>
          <View style={styles.months}>
            {months.map((label, w) =>
              label ? (
                <Text
                  key={w}
                  style={[chartStyles.axis, styles.month, { left: LABEL_WIDTH + w * (CELL + GAP) }]}
                >
                  {label}
                </Text>
              ) : null
            )}
          </View>
          <View style={styles.row}>
            <View style={[styles.weekdays, { height: gridHeight }]}>
              {['M', '', 'W', '', 'F', '', ''].map((d, i) => (
                <Text key={i} style={[chartStyles.axis, styles.weekday, { top: i * (CELL + GAP) - 1 }]}>
                  {d}
                </Text>
              ))}
            </View>
            <Svg width={weeks * (CELL + GAP) - GAP} height={gridHeight}>
              {cells.map((week, w) =>
                week.map((cell, d) =>
                  cell.future ? null : (
                    <Rect
                      key={cell.day}
                      x={w * (CELL + GAP)}
                      y={d * (CELL + GAP)}
                      width={CELL}
                      height={CELL}
                      rx={3}
                      fill={
                        cell.level === 0 && frozen.has(cell.day)
                          ? FREEZE_COLOR
                          : HEAT_COLORS[cell.level]
                      }
                      stroke={cell.day === today ? colors.text : undefined}
                      strokeWidth={cell.day === today ? 1.5 : 0}
                    />
                  )
                )
              )}
            </Svg>
          </View>
          <View style={styles.legend}>
            {frozen.size > 0 ? (
              <>
                <View style={[styles.legendCell, { backgroundColor: FREEZE_COLOR }]} />
                <Text style={[chartStyles.axis, styles.legendGap]}>freeze</Text>
              </>
            ) : null}
            <Text style={chartStyles.axis}>Less</Text>
            {HEAT_COLORS.map((c) => (
              <View key={c} style={[styles.legendCell, { backgroundColor: c }]} />
            ))}
            <Text style={chartStyles.axis}>More</Text>
          </View>
        </>
      ) : null}
    </View>
  );
}

const useStyles = themedStyles(() => ({
  months: {
    height: 18,
  },
  month: {
    position: 'absolute',
    top: 0,
  },
  row: {
    flexDirection: 'row',
  },
  weekdays: {
    width: LABEL_WIDTH,
  },
  weekday: {
    position: 'absolute',
    left: 0,
    fontSize: 10,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    marginTop: 8,
  },
  legendGap: {
    marginRight: 10,
  },
  legendCell: {
    width: 11,
    height: 11,
    borderRadius: 2,
  },
}));
